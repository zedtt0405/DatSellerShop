package com.DatShop.service.trend;

import com.DatShop.config.TrendIntelProperties;
import com.DatShop.dto.trend.TrendIntelDtos.DataInfo;
import com.DatShop.dto.trend.TrendIntelDtos.ReportDetail;
import com.DatShop.dto.trend.TrendIntelDtos.ReportSummary;
import com.DatShop.exception.BusinessRuleException;
import com.DatShop.exception.ResourceNotFoundException;
import com.DatShop.model.RoleName;
import com.DatShop.model.TrendWeeklyReport;
import com.DatShop.model.UserStatus;
import com.DatShop.repository.TrendDataRepository;
import com.DatShop.repository.TrendWeeklyReportRepository;
import com.DatShop.service.TrendIntelService;
import com.DatShop.service.TrendIntelService.Mode;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

/**
 * Weekly report (Monday 08:00 Asia/Ho_Chi_Minh). The report is stored first, then e-mailed; a failed e-mail is
 * recorded (FAILED + error) and can be retried, the report itself is never lost. The scheduled report uses REAL data
 * only; a DEMO report (manual, for testing) is labelled DEMO and is never e-mailed.
 */
@Service
public class TrendWeeklyReportService {

    private static final Logger log = LoggerFactory.getLogger(TrendWeeklyReportService.class);
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.([A-Za-z]{2,})$");
    /** Reserved / non-deliverable TLDs (RFC 2606 / 6761). */
    private static final Set<String> RESERVED_TLDS = Set.of("test", "example", "invalid", "localhost", "local");

    private final TrendWeeklyReportRepository repository;
    private final TrendDataRepository dataRepository;
    private final TrendIntelService intel;
    private final TrendNotificationService notifications;
    private final TrendReportMailer mailer;
    private final TrendIntelProperties properties;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public TrendWeeklyReportService(
            TrendWeeklyReportRepository repository,
            TrendDataRepository dataRepository,
            TrendIntelService intel,
            TrendNotificationService notifications,
            TrendReportMailer mailer,
            TrendIntelProperties properties,
            ObjectMapper objectMapper,
            Clock clock) {
        this.repository = repository;
        this.dataRepository = dataRepository;
        this.intel = intel;
        this.notifications = notifications;
        this.mailer = mailer;
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    public static LocalDate weekStart(LocalDate day) {
        return day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }

    public static String weekKey(LocalDate monday) {
        return "WEEK:" + monday;
    }

    /** Monday-08:00 job (also the same-day catch-up after a restart). Idempotent per week. */
    public ReportSummary generateScheduled() {
        LocalDateTime now = LocalDateTime.now(clock.withZone(TrendSyncService.ZONE));
        LocalDate monday = weekStart(now.toLocalDate());
        // Only on the Monday itself (08:00 job, or a restart later that Monday); never back-fills old weeks.
        if (!now.toLocalDate().equals(monday) || now.isBefore(monday.atTime(8, 0))
                || repository.existsByReportKey(weekKey(monday))) {
            return null;
        }
        return generate(weekKey(monday), monday, false);
    }

    /** Manual generation from the dashboard; demo=true builds from DEMO data and is never e-mailed. */
    public ReportSummary generateManual(boolean demo) {
        LocalDate today = LocalDateTime.now(clock.withZone(TrendSyncService.ZONE)).toLocalDate();
        return generate("MANUAL-" + UUID.randomUUID(), weekStart(today), demo);
    }

    ReportSummary generate(String key, LocalDate monday, boolean demo) {
        Map<String, Object> content = intel.weeklyContent(null, demo ? Mode.DEMO : Mode.REAL);
        DataInfo data = (DataInfo) content.get("data");
        TrendWeeklyReport report = new TrendWeeklyReport();
        report.setReportKey(key);
        report.setWeekStart(monday);
        report.setDemo(demo);
        report.setDataStatus(data.status());
        report.setContentJson(objectMapper.writeValueAsString(content));
        report.setEmailStatus(demo ? "SKIPPED_DEMO" : "PENDING");
        try {
            report = repository.saveAndFlush(report);
        } catch (DataIntegrityViolationException ex) {
            return null; // this week's report already exists (other instance / restart)
        }
        notifications.notifyOnce("REPORT:" + key, "WEEKLY_REPORT", "INFO",
                "Báo cáo xu hướng tuần " + monday + (demo ? "" : " — dữ liệu " + data.status()),
                "Báo cáo đã lưu trên dashboard." + (demo ? " Báo cáo DEMO không gửi email." : ""),
                "/admin/trend-alerts?tab=reports", demo);
        if (!demo) {
            report = email(report, content);
        }
        return toSummary(report);
    }

    /** Manual retry (ADMIN). DEMO reports are refused. */
    public ReportSummary retryEmail(Long id) {
        TrendWeeklyReport report = repository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Report not found"));
        if (Boolean.TRUE.equals(report.getDemo())) {
            throw new BusinessRuleException("DEMO reports are never e-mailed");
        }
        if ("SENT".equals(report.getEmailStatus())) {
            throw new BusinessRuleException("This report was already e-mailed");
        }
        return toSummary(email(report, readContent(report)));
    }

    /** Automatic retries of FAILED e-mails (hourly tick), up to maxEmailAttempts. */
    public void retryFailed() {
        for (TrendWeeklyReport report : repository.findAllByOrderByCreatedAtDescIdDesc(PageRequest.of(0, 20))) {
            if ("FAILED".equals(report.getEmailStatus()) && !Boolean.TRUE.equals(report.getDemo())
                    && report.getEmailAttempts() < properties.getMaxEmailAttempts()) {
                email(report, readContent(report));
            }
        }
    }

    TrendWeeklyReport email(TrendWeeklyReport report, Map<String, Object> content) {
        List<String> recipients = recipients();
        report.setEmailRecipients(recipients.size());
        if (!mailer.enabled()) {
            report.setEmailStatus("SKIPPED_DISABLED");
            report.setEmailError("Email báo cáo đang tắt (app.trends.intel.report-mail-mode=DISABLED).");
            return repository.saveAndFlush(report);
        }
        if (recipients.isEmpty()) {
            report.setEmailStatus("SKIPPED_NO_RECIPIENT");
            report.setEmailError("Không có tài khoản ADMIN đang hoạt động với email hợp lệ.");
            return repository.saveAndFlush(report);
        }
        report.setEmailAttempts(report.getEmailAttempts() + 1);
        try {
            mailer.send(recipients, subject(report), plain(report, content), html(report, content));
            report.setEmailStatus("SENT");
            report.setEmailError(null);
            report.setEmailedAt(LocalDateTime.now(clock.withZone(ZoneId.systemDefault())));
            log.info("Weekly trend report {} e-mailed to {} admin(s)", report.getId(), recipients.size());
        } catch (Exception ex) {
            report.setEmailStatus("FAILED");
            report.setEmailError(TrendSyncService.safe(ex));
            log.warn("Weekly trend report {} e-mail failed: {}", report.getId(), TrendSyncService.safe(ex));
            notifications.notifyOnce("REPORT_EMAIL_FAILED:" + report.getId() + ":" + report.getEmailAttempts(),
                    "SYNC_FAILED", "WARNING", "Gửi email báo cáo tuần thất bại",
                    "Báo cáo vẫn được lưu. Lỗi: " + report.getEmailError() + ". Có thể gửi lại từ dashboard.",
                    "/admin/trend-alerts?tab=reports", false);
        }
        return repository.saveAndFlush(report);
    }

    List<String> recipients() {
        return dataRepository.emailsByRole(RoleName.ADMIN, UserStatus.ACTIVE).stream()
                .filter(TrendWeeklyReportService::isDeliverable)
                .distinct()
                .toList();
    }

    static boolean isDeliverable(String email) {
        if (email == null) {
            return false;
        }
        var m = EMAIL.matcher(email.trim());
        return m.matches() && !RESERVED_TLDS.contains(m.group(1).toLowerCase(Locale.ROOT));
    }

    public List<ReportSummary> list(int limit) {
        return repository.findAllByOrderByCreatedAtDescIdDesc(PageRequest.of(0, Math.max(1, Math.min(limit, 100))))
                .stream().map(TrendWeeklyReportService::toSummary).toList();
    }

    public ReportDetail detail(Long id) {
        TrendWeeklyReport report = repository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Report not found"));
        return new ReportDetail(toSummary(report), readContent(report));
    }

    private Map<String, Object> readContent(TrendWeeklyReport report) {
        return objectMapper.readValue(report.getContentJson(), new TypeReference<Map<String, Object>>() {
        });
    }

    static ReportSummary toSummary(TrendWeeklyReport r) {
        return new ReportSummary(r.getId(), r.getReportKey(), r.getWeekStart(), Boolean.TRUE.equals(r.getDemo()),
                r.getDataStatus(), r.getEmailStatus(), r.getEmailAttempts() == null ? 0 : r.getEmailAttempts(),
                r.getEmailRecipients() == null ? 0 : r.getEmailRecipients(), r.getEmailError(), r.getEmailedAt(),
                r.getCreatedAt());
    }

    // ---------- e-mail body ----------

    private static String subject(TrendWeeklyReport r) {
        return "DatSellerShop - Báo cáo xu hướng tuần " + r.getWeekStart();
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> rows(Map<String, Object> content, String key) {
        Object value = content.get(key);
        return value instanceof List<?> list ? (List<Map<String, Object>>) list : List.of();
    }

    private static String dataStatus(Map<String, Object> content) {
        Object data = content.get("data");
        if (data instanceof DataInfo info) {
            return info.status();
        }
        return data instanceof Map<?, ?> map ? String.valueOf(map.get("status")) : "?";
    }

    String plain(TrendWeeklyReport r, Map<String, Object> content) {
        StringBuilder sb = new StringBuilder("Báo cáo xu hướng thời trang tuần " + r.getWeekStart()
                + " (dữ liệu: " + dataStatus(content) + ")\n\n");
        sb.append("Top tăng:\n");
        rows(content, "topRising").forEach(h -> sb.append(" - #").append(h.get("hashtag")).append(" ")
                .append(h.get("changePercent")).append("%\n"));
        sb.append("Top giảm:\n");
        rows(content, "topFalling").forEach(h -> sb.append(" - #").append(h.get("hashtag")).append(" ")
                .append(h.get("changePercent")).append("% (").append(h.get("status")).append(")\n"));
        sb.append("Sản phẩm tồn kho rủi ro cao: ").append(rows(content, "highRisk").size()).append("\n");
        rows(content, "highRisk").forEach(p -> sb.append(" - ").append(p.get("productName")).append(": tồn ")
                .append(p.get("stock")).append(", bán 30 ngày ").append(p.get("sold30")).append("\n"));
        sb.append("\nChi tiết: ").append(properties.getFrontendBaseUrl()).append("/admin/trend-alerts?tab=reports\n");
        sb.append("Phân tích thống kê theo luật, không phải AI; cảnh báo không phải kết luận chắc chắn.\n");
        return sb.toString();
    }

    String html(TrendWeeklyReport r, Map<String, Object> content) {
        StringBuilder sb = new StringBuilder("<div style=\"font-family:Arial,sans-serif;color:#111\">");
        sb.append("<h2>Báo cáo xu hướng thời trang tuần ").append(r.getWeekStart()).append("</h2>");
        sb.append("<p>Trạng thái dữ liệu: <b>").append(esc(dataStatus(content))).append("</b></p>");
        section(sb, "Top 10 xu hướng tăng", rows(content, "topRising"), h -> "#" + h.get("hashtag") + " — " + h.get("changePercent") + "%");
        section(sb, "Top 10 xu hướng giảm", rows(content, "topFalling"),
                h -> "#" + h.get("hashtag") + " — " + h.get("changePercent") + "% (" + h.get("status") + ", tin cậy " + h.get("confidence") + ")");
        section(sb, "Sản phẩm tồn kho rủi ro cao", rows(content, "highRisk"),
                p -> p.get("productName") + " — tồn " + p.get("stock") + ", bán 30 ngày " + p.get("sold30") + " — " + p.get("advice"));
        section(sb, "Sản phẩm bán tốt theo xu hướng", rows(content, "trendSellers"),
                p -> p.get("productName") + " (#" + p.get("hashtag") + ") — bán 7 ngày " + p.get("sold7"));
        section(sb, "Nhóm cần xem xét trước khi nhập", rows(content, "reviewGroups"),
                g -> g.get("group") + " — " + g.get("products") + " sản phẩm, tồn " + g.get("stock"));
        sb.append("<p><a href=\"").append(esc(properties.getFrontendBaseUrl()))
                .append("/admin/trend-alerts?tab=reports\">Mở dashboard</a></p>");
        sb.append("<p style=\"color:#666;font-size:12px\">Phân tích thống kê theo luật, không phải AI. Cảnh báo không "
                + "phải kết luận chắc chắn; hệ thống không tự thay đổi tồn kho, giá hay đơn hàng.</p></div>");
        return sb.toString();
    }

    private static void section(StringBuilder sb, String title, List<Map<String, Object>> rows,
            java.util.function.Function<Map<String, Object>, String> line) {
        sb.append("<h3>").append(esc(title)).append("</h3>");
        if (rows.isEmpty()) {
            sb.append("<p>Không có / chưa đủ dữ liệu.</p>");
            return;
        }
        sb.append("<ul>");
        rows.forEach(row -> sb.append("<li>").append(esc(line.apply(row))).append("</li>"));
        sb.append("</ul>");
    }

    private static String esc(String value) {
        return HtmlUtils.htmlEscape(value == null ? "" : value);
    }
}
