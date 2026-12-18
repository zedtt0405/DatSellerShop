package com.DatShop.controller.admin;

import com.DatShop.config.TrendIntelProperties;
import com.DatShop.dto.trend.TrendIntelDtos.MappingRequest;
import com.DatShop.dto.trend.TrendIntelDtos.MappingResponse;
import com.DatShop.dto.trend.TrendIntelDtos.MappingRow;
import com.DatShop.dto.trend.TrendIntelDtos.NotificationListResponse;
import com.DatShop.dto.trend.TrendIntelDtos.OverviewResponse;
import com.DatShop.dto.trend.TrendIntelDtos.ReportDetail;
import com.DatShop.dto.trend.TrendIntelDtos.ReportSummary;
import com.DatShop.dto.trend.TrendIntelDtos.RiskResponse;
import com.DatShop.dto.trend.TrendIntelDtos.SyncRunResponse;
import com.DatShop.service.CurrentUserService;
import com.DatShop.service.TrendIntelService;
import com.DatShop.service.trend.TrendMappingService;
import com.DatShop.service.trend.TrendNotificationService;
import com.DatShop.service.trend.TrendSyncService;
import com.DatShop.service.trend.TrendWeeklyReportService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Trend early warning for ADMIN only (STAFF/CUSTOMER get 403). Nothing here changes stock, prices or orders. */
@Tag(name = "Admin Trend Intelligence")
@RestController
@RequestMapping("/api/admin/trend-intel")
@PreAuthorize("hasRole('ADMIN')")
public class AdminTrendIntelController {

    private final TrendIntelService intel;
    private final TrendSyncService syncService;
    private final TrendNotificationService notifications;
    private final TrendWeeklyReportService reports;
    private final TrendMappingService mappings;
    private final CurrentUserService currentUserService;
    private final TrendIntelProperties properties;

    public AdminTrendIntelController(TrendIntelService intel, TrendSyncService syncService,
            TrendNotificationService notifications, TrendWeeklyReportService reports, TrendMappingService mappings,
            CurrentUserService currentUserService, TrendIntelProperties properties) {
        this.intel = intel;
        this.syncService = syncService;
        this.notifications = notifications;
        this.reports = reports;
        this.mappings = mappings;
        this.currentUserService = currentUserService;
        this.properties = properties;
    }

    private Long userId(Authentication authentication) {
        return currentUserService.requireUser(authentication).getId();
    }

    @Operation(summary = "Overview: data status, declines, excluded hashtags, last/next sync")
    @GetMapping("/overview")
    public OverviewResponse overview(@RequestParam(required = false) String region,
            @RequestParam(required = false) String source) {
        TrendIntelService.Analysis analysis = intel.analyze(region, TrendIntelService.parseMode(source));
        Map<String, Long> counts = new TreeMap<>();
        analysis.hashtags().forEach(h -> counts.merge(h.status(), 1L, Long::sum));
        var declining = analysis.hashtags().stream()
                .filter(h -> "DECLINING".equals(h.status()) || "FAST_DECLINING".equals(h.status()))
                .sorted(java.util.Comparator.comparing(h -> h.changePercent() == null ? 0 : h.changePercent()))
                .toList();
        List<SyncRunResponse> last = syncService.history(1);
        Map<String, Object> thresholds = new LinkedHashMap<>();
        thresholds.put("risePercent", properties.getRisePercent());
        thresholds.put("declinePercent", properties.getDeclinePercent());
        thresholds.put("fastDeclinePercent", properties.getFastDeclinePercent());
        thresholds.put("minConsecutiveDeclines", properties.getMinConsecutiveDeclines());
        thresholds.put("syncIntervalHours", properties.getSyncInterval().toHours());
        thresholds.put("staleAfterHours", properties.getStaleAfter().toHours());
        return new OverviewResponse(analysis.data(), counts, declining, intel.excludedInLatestReal(region),
                intel.catalog().size(), analysis.hashtags().size(), last.isEmpty() ? null : last.get(0),
                syncService.nextScheduledSync(), syncService.apiConfigured(),
                "TikTok không cung cấp API chính thức cho dữ liệu hashtag thịnh hành dành cho shop (Creative Center "
                        + "không có API công khai; Research API chỉ cho nghiên cứu phi thương mại). Dữ liệu thật: "
                        + "export CSV/JSON từ Creative Center rồi import.",
                thresholds);
    }

    @Operation(summary = "Inventory risk of products related to declining hashtags (with 7/14-day forecast)")
    @GetMapping("/risks")
    public RiskResponse risks(@RequestParam(required = false) String region,
            @RequestParam(required = false) String source) {
        return intel.risks(region, source);
    }

    @Operation(summary = "Hashtag-product candidates and ADMIN decisions")
    @GetMapping("/mappings")
    public MappingResponse mappings(@RequestParam String hashtag) {
        return intel.mappings(hashtag);
    }

    @Operation(summary = "Confirm or reject a hashtag-product relation")
    @PutMapping("/mappings")
    public MappingRow upsertMapping(@Valid @RequestBody MappingRequest request, Authentication authentication) {
        return mappings.upsert(request, userId(authentication));
    }

    @Operation(summary = "Remove an ADMIN decision (back to automatic matching)")
    @DeleteMapping("/mappings/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteMapping(@PathVariable Long id) {
        mappings.delete(id);
    }

    @Operation(summary = "48 h sync history")
    @GetMapping("/sync-runs")
    public List<SyncRunResponse> syncRuns(@RequestParam(defaultValue = "30") int limit) {
        return syncService.history(limit);
    }

    @Operation(summary = "Đồng bộ ngay", description = "409 while another sync runs. demo=true processes DEMO snapshots "
            + "only (notifications labelled [DEMO]).")
    @PostMapping("/sync")
    public SyncRunResponse syncNow(@RequestParam(defaultValue = "false") boolean demo, Authentication authentication) {
        return syncService.runManual(userId(authentication), demo);
    }

    @GetMapping("/notifications")
    public NotificationListResponse notifications(Authentication authentication) {
        return notifications.list(userId(authentication));
    }

    @GetMapping("/notifications/unread-count")
    public Map<String, Long> unread(Authentication authentication) {
        return Map.of("unread", notifications.unread(userId(authentication)));
    }

    @PostMapping("/notifications/{id}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void read(@PathVariable Long id, Authentication authentication) {
        notifications.markRead(userId(authentication), id);
    }

    @PostMapping("/notifications/read-all")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void readAll(Authentication authentication) {
        notifications.markAllRead(userId(authentication));
    }

    @GetMapping("/reports")
    public List<ReportSummary> reports(@RequestParam(defaultValue = "20") int limit) {
        return reports.list(limit);
    }

    @GetMapping("/reports/{id}")
    public ReportDetail report(@PathVariable Long id) {
        return reports.detail(id);
    }

    @Operation(summary = "Generate a report now", description = "demo=true builds from DEMO data and is never e-mailed.")
    @PostMapping("/reports")
    @ResponseStatus(HttpStatus.CREATED)
    public ReportSummary generate(@RequestParam(defaultValue = "false") boolean demo) {
        return reports.generateManual(demo);
    }

    @Operation(summary = "Retry the report e-mail", description = "400 for DEMO reports or already sent.")
    @PostMapping("/reports/{id}/email")
    public ReportSummary retryEmail(@PathVariable Long id) {
        return reports.retryEmail(id);
    }
}
