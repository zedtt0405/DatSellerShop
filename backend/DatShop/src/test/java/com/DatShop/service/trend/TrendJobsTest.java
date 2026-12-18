package com.DatShop.service.trend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.startsWith;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.DatShop.config.TrendIntelProperties;
import com.DatShop.dto.trend.TrendIntelDtos.DataInfo;
import com.DatShop.dto.trend.TrendIntelDtos.HashtagTrend;
import com.DatShop.dto.trend.TrendIntelDtos.ReportSummary;
import com.DatShop.dto.trend.TrendIntelDtos.SyncRunResponse;
import com.DatShop.exception.BusinessRuleException;
import com.DatShop.model.RoleName;
import com.DatShop.model.TrendHashtagMetric;
import com.DatShop.model.TrendImportBatch;
import com.DatShop.model.TrendNotification;
import com.DatShop.model.TrendSource;
import com.DatShop.model.TrendSyncRun;
import com.DatShop.model.TrendWeeklyReport;
import com.DatShop.model.UserStatus;
import com.DatShop.repository.TrendDataRepository;
import com.DatShop.repository.TrendHashtagMetricRepository;
import com.DatShop.repository.TrendImportBatchRepository;
import com.DatShop.repository.TrendNotificationReadRepository;
import com.DatShop.repository.TrendNotificationRepository;
import com.DatShop.repository.TrendSyncRunRepository;
import com.DatShop.repository.TrendWeeklyReportRepository;
import com.DatShop.service.TrendIntelService;
import com.DatShop.service.TrendIntelService.Analysis;
import com.DatShop.service.TrendIntelService.Mode;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Properties;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;
import tools.jackson.databind.json.JsonMapper;

/** Scheduler re-runs, notification de-duplication and the weekly report e-mail (mocks, no database, no SMTP). */
class TrendJobsTest {

    // 2026-12-07 09:00 Asia/Ho_Chi_Minh (a Monday, after 08:00)
    private final Clock clock = Clock.fixed(Instant.parse("2026-12-07T02:00:00Z"), ZoneId.of("UTC"));
    private final TrendIntelProperties properties = new TrendIntelProperties();
    private final FashionHashtagCatalog catalog = FashionHashtagCatalog.load();

    // ---------- 48 h sync ----------

    private final TrendSyncRunRepository runs = mock(TrendSyncRunRepository.class);
    private final TrendImportBatchRepository batches = mock(TrendImportBatchRepository.class);
    private final TrendHashtagMetricRepository metrics = mock(TrendHashtagMetricRepository.class);
    private final TrendIntelService intel = mock(TrendIntelService.class);
    private final TrendNotificationService notifications = mock(TrendNotificationService.class);
    private final TrendDataProvider provider = mock(TrendDataProvider.class);

    private TrendSyncService sync() {
        when(intel.normalizeRegion(any())).thenReturn("VN");
        when(intel.catalog()).thenReturn(catalog);
        when(runs.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
        when(provider.isConfigured()).thenReturn(false);
        return new TrendSyncService(runs, batches, metrics, mock(TrendImportService.class), List.of(provider), intel,
                notifications, properties, clock);
    }

    private static TrendImportBatch batch(long id, boolean demo, LocalDateTime at) {
        TrendImportBatch b = new TrendImportBatch();
        b.setId(id);
        b.setDemo(demo);
        b.setSource(demo ? TrendSource.DEMO : TrendSource.TIKTOK_CREATIVE_CENTER);
        b.setRegion("VN");
        b.setPeriodDays(7);
        b.setCollectedAt(at);
        return b;
    }

    @Test
    void scheduledSlotRunsOnceAfterRestartOrOnAnotherInstance() {
        TrendSyncService service = sync();
        String key = TrendSyncService.slotKey(service.currentSlot());
        when(runs.existsByRunKey(key)).thenReturn(true); // already ran before the restart
        assertThat(service.runScheduledIfDue()).isNull();
        verify(runs, never()).saveAndFlush(any());

        when(runs.existsByRunKey(key)).thenReturn(false); // race: another instance inserts the same key first
        when(runs.saveAndFlush(any())).thenThrow(new DataIntegrityViolationException("uk_trend_sync_runs_key"));
        assertThat(service.runScheduledIfDue()).isNull();
        verify(notifications, never()).notifyOnce(anyString(), anyString(), anyString(), anyString(), any(), any(), anyBoolean());
    }

    @Test
    void noNewDataNeedsDataAndNeverClaimsSuccess() {
        TrendSyncService service = sync();
        TrendImportBatch old = batch(4, false, LocalDateTime.of(2026, 11, 26, 0, 19));
        when(batches.findByRegionOrderByCollectedAtAscIdAsc("VN")).thenReturn(List.of(old));
        when(runs.existsByBatchId(4L)).thenReturn(true); // already processed
        when(intel.isStale(old)).thenReturn(true);

        SyncRunResponse first = service.runManual(1L, false);
        SyncRunResponse second = service.runManual(1L, false);
        assertThat(first.status()).isEqualTo("NEEDS_DATA");
        assertThat(first.message()).contains("Chưa có API TikTok").contains("STALE");
        ArgumentCaptor<String> keys = ArgumentCaptor.forClass(String.class);
        verify(notifications, times(2)).notifyOnce(keys.capture(), eq("NEEDS_DATA"), anyString(),
                eq("Cần cập nhật dữ liệu xu hướng"), anyString(), anyString(), eq(false));
        assertThat(keys.getAllValues().get(0)).isEqualTo(keys.getAllValues().get(1)); // same event → same dedup key
        assertThat(second.status()).isEqualTo("NEEDS_DATA");
    }

    @Test
    void newSnapshotNotifiesFastDeclinesOnce() {
        TrendSyncService service = sync();
        TrendImportBatch prev = batch(10, true, LocalDateTime.of(2026, 12, 3, 7, 0));
        TrendImportBatch latest = batch(11, true, LocalDateTime.of(2026, 12, 5, 7, 0));
        when(batches.findByRegionOrderByCollectedAtAscIdAsc("VN")).thenReturn(List.of(prev, latest));
        when(runs.existsByBatchId(11L)).thenReturn(false);
        TrendHashtagMetric m = new TrendHashtagMetric();
        m.setHashtag("hoodie");
        when(metrics.findByBatch_IdIn(List.of(11L))).thenReturn(List.of(m));
        HashtagTrend hoodie = new HashtagTrend("hoodie", "hoodie", "Hoodie", "GARMENT", "FAST_DECLINING", "HIGH",
                "views", -38.0, -37.5, 3, 4, 1_000L, 10L, latest.getCollectedAt(), prev.getCollectedAt(), List.of(), true,
                List.of());
        when(intel.analyze("VN", Mode.DEMO)).thenReturn(new Analysis(null, List.of(prev, latest), Map.of(),
                List.of(hoodie), null));
        when(notifications.exists("FAST_DECLINE:hoodie:10")).thenReturn(false);

        SyncRunResponse run = service.runManual(1L, true);
        assertThat(run.status()).isEqualTo("SUCCESS");
        assertThat(run.hashtagsUpdated()).isEqualTo(1);
        assertThat(run.fastDeclines()).isEqualTo(1);
        verify(notifications).notifyOnce(eq("FAST_DECLINE:hoodie:11"), eq("FAST_DECLINE"), eq("CRITICAL"),
                startsWith("Mới giảm nhanh"), anyString(), anyString(), eq(true));
        verify(notifications).notifyOnce(eq("SYNC_OK:11"), eq("SYNC_SUCCESS"), anyString(), anyString(), anyString(),
                anyString(), eq(true));
    }

    @Test
    void notificationIsCreatedOncePerEvent() {
        TrendNotificationRepository repo = mock(TrendNotificationRepository.class);
        TrendNotificationService service = new TrendNotificationService(repo, mock(TrendNotificationReadRepository.class));
        when(repo.existsByDedupKey("FAST_DECLINE:hoodie:11")).thenReturn(false, true);
        assertThat(service.notifyOnce("FAST_DECLINE:hoodie:11", "FAST_DECLINE", "CRITICAL", "t", "b", "/x", false)).isTrue();
        assertThat(service.notifyOnce("FAST_DECLINE:hoodie:11", "FAST_DECLINE", "CRITICAL", "t", "b", "/x", false)).isFalse();
        verify(repo, times(1)).saveAndFlush(any(TrendNotification.class));
        // concurrent insert of the same key → no second notification, no error
        when(repo.existsByDedupKey("K")).thenReturn(false);
        when(repo.saveAndFlush(any())).thenThrow(new DataIntegrityViolationException("dup"));
        assertThat(service.notifyOnce("K", "T", "INFO", "t", "b", null, false)).isFalse();
    }

    // ---------- weekly report ----------

    private final TrendWeeklyReportRepository reportRepo = mock(TrendWeeklyReportRepository.class);
    private final TrendDataRepository data = mock(TrendDataRepository.class);
    private final JavaMailSender sender = mock(JavaMailSender.class);

    @SuppressWarnings("unchecked")
    private TrendWeeklyReportService reports(boolean smtp) {
        properties.setReportMailMode(smtp ? "SMTP" : "DISABLED");
        ObjectProvider<JavaMailSender> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(sender);
        when(provider.getObject()).thenReturn(sender);
        when(sender.createMimeMessage()).thenAnswer(inv -> new MimeMessage(Session.getInstance(new Properties())));
        when(reportRepo.saveAndFlush(any())).thenAnswer(inv -> {
            TrendWeeklyReport r = inv.getArgument(0);
            if (r.getId() == null) {
                r.setId(99L);
            }
            return r;
        });
        when(data.emailsByRole(RoleName.ADMIN, UserStatus.ACTIVE))
                .thenReturn(List.of("owner@gmail.com", "it19c3_admin@example.test", "broken"));
        return new TrendWeeklyReportService(reportRepo, data, intel, notifications,
                new TrendReportMailer(properties, provider), properties, JsonMapper.builder().build(), clock);
    }

    private void content(String status) {
        DataInfo info = new DataInfo(status, "DEMO".equals(status) ? TrendSource.DEMO : TrendSource.TIKTOK_CREATIVE_CENTER,
                "DEMO".equals(status), "VN", 7, null, null, null, null, null, 5, null, "MISSING", null, "m");
        Map<String, Object> c = new LinkedHashMap<>();
        c.put("data", info);
        c.put("topRising", List.of(Map.of("hashtag", "oldmoney", "changePercent", 18.0)));
        c.put("topFalling", List.of());
        c.put("highRisk", List.of());
        when(intel.weeklyContent(any(), any())).thenReturn(c);
    }

    @Test
    void demoReportIsStoredButNeverEmailed() {
        TrendWeeklyReportService service = reports(true);
        content("DEMO");
        ReportSummary s = service.generateManual(true);
        assertThat(s.demo()).isTrue();
        assertThat(s.emailStatus()).isEqualTo("SKIPPED_DEMO");
        verify(sender, never()).send(any(MimeMessage.class));
        assertThatThrownBy(() -> {
            TrendWeeklyReport stored = new TrendWeeklyReport();
            stored.setDemo(true);
            when(reportRepo.findById(99L)).thenReturn(Optional.of(stored));
            service.retryEmail(99L);
        }).isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void mondayReportEmailsValidAdminsAndFailureIsKeptForRetry() {
        TrendWeeklyReportService service = reports(true);
        content("REAL");
        doThrow(new MailSendException("SMTP down")).when(sender).send(any(MimeMessage.class));
        ReportSummary failed = service.generateScheduled();
        assertThat(failed.reportKey()).isEqualTo("WEEK:2026-12-07");
        assertThat(failed.emailStatus()).isEqualTo("FAILED");
        assertThat(failed.emailError()).contains("SMTP down");
        assertThat(failed.emailRecipients()).isEqualTo(1); // .test and malformed addresses are skipped

        // retry succeeds; the stored report is the same row
        TrendWeeklyReport stored = new TrendWeeklyReport();
        stored.setId(99L);
        stored.setDemo(false);
        stored.setEmailStatus("FAILED");
        stored.setEmailAttempts(1);
        stored.setContentJson("{\"data\":{\"status\":\"REAL\"},\"topRising\":[]}");
        stored.setWeekStart(failed.weekStart());
        when(reportRepo.findById(99L)).thenReturn(Optional.of(stored));
        org.mockito.Mockito.reset(sender);
        when(sender.createMimeMessage()).thenAnswer(inv -> new MimeMessage(Session.getInstance(new Properties())));
        ReportSummary sent = service.retryEmail(99L);
        assertThat(sent.emailStatus()).isEqualTo("SENT");
        assertThat(sent.emailAttempts()).isEqualTo(2);
        verify(sender, times(1)).send(any(MimeMessage.class));

        // same week again (restart / second instance) → no duplicate
        when(reportRepo.existsByReportKey("WEEK:2026-12-07")).thenReturn(true);
        assertThat(service.generateScheduled()).isNull();
    }

    @Test
    void mailDisabledSkipsWithoutLosingTheReport() {
        TrendWeeklyReportService service = reports(false);
        content("REAL");
        ReportSummary s = service.generateScheduled();
        assertThat(s.emailStatus()).isEqualTo("SKIPPED_DISABLED");
        verify(reportRepo, times(2)).saveAndFlush(any());
        verify(sender, never()).send(any(MimeMessage.class));
        assertThat(TrendWeeklyReportService.isDeliverable("a@b.test")).isFalse();
        assertThat(TrendWeeklyReportService.isDeliverable("admin@shop.vn")).isTrue();
    }
}
