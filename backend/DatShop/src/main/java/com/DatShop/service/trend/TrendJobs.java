package com.DatShop.service.trend;

import com.DatShop.config.TrendIntelProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Scheduled trend jobs (zone Asia/Ho_Chi_Minh). The hourly tick runs the 48 h sync once per slot, catches up the
 * Monday report after a restart on the same Monday, and retries failed report e-mails. Duplicate runs are prevented
 * by unique keys in the database (run_key / report_key), so restarts and multiple instances are safe.
 */
@Component
public class TrendJobs {

    private static final Logger log = LoggerFactory.getLogger(TrendJobs.class);

    private final TrendSyncService syncService;
    private final TrendWeeklyReportService reportService;
    private final TrendIntelProperties properties;

    public TrendJobs(TrendSyncService syncService, TrendWeeklyReportService reportService, TrendIntelProperties properties) {
        this.syncService = syncService;
        this.reportService = reportService;
        this.properties = properties;
    }

    @Scheduled(cron = "0 5 * * * *", zone = "Asia/Ho_Chi_Minh")
    public void hourlyTick() {
        if (!properties.isSchedulerEnabled()) {
            return;
        }
        try {
            syncService.runScheduledIfDue();
        } catch (RuntimeException ex) {
            log.error("Scheduled trend sync failed: {}", TrendSyncService.safe(ex));
        }
        try {
            reportService.generateScheduled();
            reportService.retryFailed();
        } catch (RuntimeException ex) {
            log.error("Weekly trend report job failed: {}", TrendSyncService.safe(ex));
        }
    }

    @Scheduled(cron = "0 0 8 * * MON", zone = "Asia/Ho_Chi_Minh")
    public void mondayReport() {
        if (!properties.isSchedulerEnabled()) {
            return;
        }
        try {
            reportService.generateScheduled();
        } catch (RuntimeException ex) {
            log.error("Weekly trend report job failed: {}", TrendSyncService.safe(ex));
        }
    }
}
