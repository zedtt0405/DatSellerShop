package com.DatShop.service.trend;

import com.DatShop.config.TrendIntelProperties;
import com.DatShop.dto.trend.TrendIntelDtos.HashtagTrend;
import com.DatShop.dto.trend.TrendIntelDtos.SyncRunResponse;
import com.DatShop.exception.ConflictException;
import com.DatShop.model.TrendImportBatch;
import com.DatShop.model.TrendSyncRun;
import com.DatShop.repository.TrendHashtagMetricRepository;
import com.DatShop.repository.TrendImportBatchRepository;
import com.DatShop.repository.TrendSyncRunRepository;
import com.DatShop.service.TrendIntelService;
import com.DatShop.service.TrendIntelService.Analysis;
import com.DatShop.service.TrendIntelService.Mode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.locks.ReentrantLock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

/**
 * The 48 h trend sync. Not transactional on purpose: the run row is committed first (its unique run_key is the
 * cluster-wide lock for a scheduled slot), then the work runs, then the row is finished.
 *
 * <p>What a run does: pull from every configured provider (none today — TikTok gives no approved trend API to this
 * shop), then look for a snapshot newer than the last processed one (e.g. a Creative Center CSV the ADMIN imported).
 * New data → analysis, "fast decline" notifications, SUCCESS. No new data → NEEDS_DATA + "Cần cập nhật dữ liệu";
 * it never pretends to have synced.
 */
@Service
public class TrendSyncService {

    public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    static final long RUNNING_TIMEOUT_MINUTES = 15;
    private static final Logger log = LoggerFactory.getLogger(TrendSyncService.class);

    private final TrendSyncRunRepository runRepository;
    private final TrendImportBatchRepository batchRepository;
    private final TrendHashtagMetricRepository metricRepository;
    private final TrendImportService importService;
    private final List<TrendDataProvider> providers;
    private final TrendIntelService intel;
    private final TrendNotificationService notifications;
    private final TrendIntelProperties properties;
    private final Clock clock;
    private final ReentrantLock lock = new ReentrantLock();

    public TrendSyncService(
            TrendSyncRunRepository runRepository,
            TrendImportBatchRepository batchRepository,
            TrendHashtagMetricRepository metricRepository,
            TrendImportService importService,
            List<TrendDataProvider> providers,
            TrendIntelService intel,
            TrendNotificationService notifications,
            TrendIntelProperties properties,
            Clock clock) {
        this.runRepository = runRepository;
        this.batchRepository = batchRepository;
        this.metricRepository = metricRepository;
        this.importService = importService;
        this.providers = providers;
        this.intel = intel;
        this.notifications = notifications;
        this.properties = properties;
        this.clock = clock;
    }

    /** Index of the current 48 h slot (epoch-aligned). */
    public long currentSlot() {
        return clock.instant().getEpochSecond() / properties.getSyncInterval().toSeconds();
    }

    public static String slotKey(long slot) {
        return "AUTO-" + slot;
    }

    /** Start of the next slot in Vietnam time (the hourly tick picks it up within the hour). */
    public LocalDateTime nextScheduledSync() {
        long seconds = (currentSlot() + 1) * properties.getSyncInterval().toSeconds();
        return LocalDateTime.ofInstant(Instant.ofEpochSecond(seconds), ZONE);
    }

    public boolean apiConfigured() {
        return providers.stream().anyMatch(TrendDataProvider::isConfigured);
    }

    /** Scheduler entry: runs once per slot; a restart or a second instance finds the slot key taken and skips. */
    public SyncRunResponse runScheduledIfDue() {
        String key = slotKey(currentSlot());
        if (runRepository.existsByRunKey(key) || !lock.tryLock()) {
            return null;
        }
        try {
            return execute(key, "SCHEDULED", null, false);
        } finally {
            lock.unlock();
        }
    }

    /** "Đồng bộ ngay" (ADMIN). demo=true processes DEMO snapshots only and labels everything [DEMO]. */
    public SyncRunResponse runManual(Long userId, boolean demo) {
        if (!lock.tryLock()) {
            throw new ConflictException("A trend sync is already running");
        }
        try {
            LocalDateTime cutoff = now().minusMinutes(RUNNING_TIMEOUT_MINUTES);
            if (runRepository.existsByStatusAndStartedAtAfter("RUNNING", cutoff)) {
                throw new ConflictException("A trend sync is already running");
            }
            return execute("MANUAL-" + UUID.randomUUID(), "MANUAL", userId, demo);
        } finally {
            lock.unlock();
        }
    }

    public List<SyncRunResponse> history(int limit) {
        return runRepository.findAllByOrderByStartedAtDescIdDesc(PageRequest.of(0, Math.max(1, Math.min(limit, 200))))
                .stream().map(TrendSyncService::toResponse).toList();
    }

    SyncRunResponse execute(String key, String trigger, Long userId, boolean demo) {
        TrendSyncRun run = new TrendSyncRun();
        run.setRunKey(key);
        run.setTriggerType(trigger);
        run.setStatus("RUNNING");
        run.setStartedAt(now());
        run.setTriggeredBy(userId);
        try {
            run = runRepository.saveAndFlush(run);
        } catch (DataIntegrityViolationException ex) {
            return null; // this slot already ran (other instance or before a restart)
        }
        String region = intel.normalizeRegion(null);
        List<String> providerErrors = new ArrayList<>();
        try {
            if (!demo) {
                for (TrendDataProvider provider : providers) {
                    if (!provider.isConfigured()) {
                        continue;
                    }
                    try {
                        importService.importBatch(provider.fetch(region));
                    } catch (RuntimeException ex) {
                        providerErrors.add(provider.source() + ": " + safe(ex));
                    }
                }
            }
            TrendImportBatch candidate = null;
            for (TrendImportBatch b : batchRepository.findByRegionOrderByCollectedAtAscIdAsc(region)) {
                if (Boolean.TRUE.equals(b.getDemo()) == demo) {
                    candidate = b;
                }
            }
            if (candidate == null || runRepository.existsByBatchId(candidate.getId())) {
                needsData(run, region, demo, candidate, providerErrors);
            } else {
                process(run, candidate, region, demo, providerErrors);
            }
        } catch (RuntimeException ex) {
            log.error("Trend sync {} failed: {}", key, safe(ex));
            run.setStatus("FAILED");
            run.setMessage(NotificationText.cut("Lỗi đồng bộ: " + safe(ex), 1000));
            notifications.notifyOnce("SYNC_FAILED:" + key, "SYNC_FAILED", "CRITICAL", "Đồng bộ xu hướng thất bại",
                    run.getMessage(), "/admin/trend-alerts?tab=sync", demo);
        }
        run.setFinishedAt(now());
        run = runRepository.saveAndFlush(run);
        log.info("Trend sync {} finished: {} ({} hashtags, {} fast declines)", key, run.getStatus(),
                run.getHashtagsUpdated(), run.getFastDeclines());
        return toResponse(run);
    }

    private void needsData(TrendSyncRun run, String region, boolean demo, TrendImportBatch latest, List<String> errors) {
        run.setStatus("NEEDS_DATA");
        StringBuilder body = new StringBuilder();
        if (!apiConfigured()) {
            body.append("Chưa có API TikTok được cấp quyền cho dữ liệu xu hướng. ");
        }
        body.append(latest == null ? "Chưa có snapshot " + (demo ? "DEMO" : "thật") + " nào."
                : "Không có snapshot mới kể từ lần xử lý trước (snapshot gần nhất quan sát lúc " + latest.getCollectedAt()
                        + (demo ? ", DEMO" : intel.isStale(latest) ? ", đã cũ — STALE" : "") + ").");
        body.append(" Hãy tải CSV/JSON từ TikTok Creative Center và import tại trang quản trị Xu hướng.");
        errors.forEach(e -> body.append(" Lỗi nguồn: ").append(e));
        run.setMessage(NotificationText.cut(body.toString(), 1000));
        String day = now().toLocalDate().toString();
        notifications.notifyOnce("NEEDS_DATA:" + (demo ? "DEMO:" : "") + (latest == null ? "none" : latest.getId()) + ":" + day,
                "NEEDS_DATA", "WARNING", "Cần cập nhật dữ liệu xu hướng", run.getMessage(), "/admin/trends", demo);
    }

    private void process(TrendSyncRun run, TrendImportBatch batch, String region, boolean demo, List<String> errors) {
        run.setBatchId(batch.getId());
        long fashion = metricRepository.findByBatch_IdIn(List.of(batch.getId())).stream()
                .filter(m -> intel.catalog().get(m.getHashtag()) != null)
                .count();
        if (fashion == 0) {
            run.setStatus("NEEDS_DATA");
            run.setMessage("Snapshot mới (#" + batch.getId() + ", quan sát " + batch.getCollectedAt()
                    + ") không chứa hashtag thời trang nào trong danh mục theo dõi — không công bố.");
            notifications.notifyOnce("NEEDS_DATA:" + (demo ? "DEMO:" : "") + batch.getId() + ":nofashion", "NEEDS_DATA",
                    "WARNING", "Cần cập nhật dữ liệu xu hướng", run.getMessage(), "/admin/trends", demo);
            return;
        }
        Analysis analysis = intel.analyze(region, demo ? Mode.DEMO : Mode.REAL);
        List<TrendImportBatch> batches = analysis.batches();
        Long previousId = batches.size() >= 2 ? batches.get(batches.size() - 2).getId() : null;
        int fast = 0;
        List<String> fastTags = new ArrayList<>();
        for (HashtagTrend h : analysis.hashtags()) {
            if (!"FAST_DECLINING".equals(h.status())) {
                continue;
            }
            fast++;
            fastTags.add("#" + h.hashtag());
            boolean isNew = previousId == null || !notifications.exists("FAST_DECLINE:" + h.hashtag() + ":" + previousId);
            notifications.notifyOnce("FAST_DECLINE:" + h.hashtag() + ":" + batch.getId(), "FAST_DECLINE", "CRITICAL",
                    (isNew ? "Mới giảm nhanh: #" : "Tiếp tục giảm nhanh: #") + h.hashtag(),
                    "#" + h.hashtag() + " (" + h.groupLabel() + ") " + h.changePercent() + "% " + metricLabel(h.metric())
                            + " từ " + h.previousAt() + " đến " + h.observedAt() + ", giảm " + h.declineStreak()
                            + " kỳ liên tiếp, độ tin cậy " + h.confidence() + ". Xem sản phẩm liên quan và rủi ro tồn kho.",
                    "/admin/trend-alerts?tab=risk", demo);
        }
        run.setStatus("SUCCESS");
        run.setHashtagsUpdated((int) fashion);
        run.setFastDeclines(fast);
        String message = "Đã xử lý snapshot #" + batch.getId() + " (" + batch.getSource() + ", quan sát "
                + batch.getCollectedAt() + "): " + fashion + " hashtag thời trang, " + fast + " giảm nhanh"
                + (fastTags.isEmpty() ? "." : ": " + String.join(", ", fastTags) + ".");
        if (!errors.isEmpty()) {
            message += " Lỗi nguồn: " + String.join("; ", errors);
        }
        run.setMessage(NotificationText.cut(message, 1000));
        notifications.notifyOnce("SYNC_OK:" + batch.getId(), "SYNC_SUCCESS", fast > 0 ? "WARNING" : "INFO",
                "Cập nhật xu hướng: " + fashion + " hashtag" + (fast > 0 ? ", " + fast + " giảm nhanh" : ""),
                run.getMessage(), "/admin/trend-alerts", demo);
    }

    private static String metricLabel(String metric) {
        return "posts".equals(metric) ? "số bài đăng" : "lượt xem";
    }

    static SyncRunResponse toResponse(TrendSyncRun run) {
        return new SyncRunResponse(run.getId(), run.getRunKey(), run.getTriggerType(), run.getStatus(), run.getStartedAt(),
                run.getFinishedAt(), run.getBatchId(), run.getHashtagsUpdated() == null ? 0 : run.getHashtagsUpdated(),
                run.getFastDeclines() == null ? 0 : run.getFastDeclines(), run.getMessage());
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock.withZone(ZoneId.systemDefault()));
    }

    /** Exception text without anything that could be a secret (class + first line, capped). */
    static String safe(Throwable ex) {
        String message = ex.getMessage() == null ? "" : ex.getMessage().lines().findFirst().orElse("");
        return NotificationText.cut(ex.getClass().getSimpleName() + (message.isEmpty() ? "" : ": " + message), 300);
    }

    /** Small text helper shared by the trend services. */
    static final class NotificationText {

        private NotificationText() {
        }

        static String cut(String value, int max) {
            return TrendNotificationService.truncate(value, max);
        }
    }
}
