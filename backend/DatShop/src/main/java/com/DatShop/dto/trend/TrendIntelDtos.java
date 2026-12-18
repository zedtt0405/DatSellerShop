package com.DatShop.dto.trend;

import com.DatShop.dto.catalog.ProductCardResponse;
import com.DatShop.model.TrendSource;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/** Shapes of the fashion trend intelligence API (public hashtag trends + ADMIN early warning). */
public final class TrendIntelDtos {

    private TrendIntelDtos() {
    }

    /**
     * Provenance and freshness of the data shown. status: REAL (fresh real source) | STALE (real but old) |
     * DEMO (fixture, not TikTok) | MISSING (no fashion data). observedAt = when the source observed the numbers;
     * importedAt = when the system stored them; lastSyncAt = last 48 h sync run. Never "real-time".
     */
    public record DataInfo(
            String status,
            TrendSource source,
            boolean demo,
            String region,
            Integer periodDays,
            String sourceUrl,
            LocalDateTime observedAt,
            LocalDateTime importedAt,
            LocalDateTime lastSyncAt,
            String lastSyncStatus,
            int snapshotCount,
            String note,
            String realStatus,
            LocalDateTime realObservedAt,
            String message) {
    }

    public record GroupInfo(String key, String label, String kind) {
    }

    public record HistoryPoint(LocalDateTime collectedAt, boolean present, Integer rank, Long views, Long posts) {
    }

    public record HashtagTrend(
            String hashtag,
            String group,
            String groupLabel,
            String kind,
            String status,
            String confidence,
            String metric,
            Double changePercent,
            Double postsChangePercent,
            int declineStreak,
            Integer rank,
            Long views,
            Long posts,
            LocalDateTime observedAt,
            LocalDateTime previousAt,
            List<String> notes,
            boolean matchesProducts,
            List<HistoryPoint> history) {
    }

    public record HashtagListResponse(DataInfo data, List<GroupInfo> groups, List<HashtagTrend> items, String method) {
    }

    public record ProductMatch(ProductCardResponse product, int score, String strength, String reason) {
    }

    public record HashtagDetailResponse(DataInfo data, HashtagTrend trend, List<ProductMatch> products, String method) {
    }

    public record FeaturedTrend(String hashtag, String groupLabel, String status, Double changePercent,
            List<ProductMatch> products) {
    }

    public record FeaturedResponse(DataInfo data, List<FeaturedTrend> items) {
    }

    // ---------- ADMIN ----------

    public record Forecast(boolean available, String reason, Double ratePerDay, Double expected7, Integer low7,
            Integer high7, Double expected14, Integer low14, Integer high14, String confidence,
            Double backtestErrorPercent, List<String> notes, String method) {
    }

    public record RiskRow(
            Long productId,
            String productName,
            String productSlug,
            String imageUrl,
            String hashtag,
            String groupLabel,
            String trendStatus,
            String trendConfidence,
            Double trendChangePercent,
            LocalDateTime changedAt,
            LocalDateTime previousAt,
            List<String> otherHashtags,
            String matchStrength,
            String matchReason,
            int stock,
            int sold7,
            int sold14,
            int sold30,
            Double velocityPerDay,
            Integer daysOfInventory,
            String level,
            String confidence,
            boolean insufficientData,
            double score,
            List<String> reasons,
            String advice,
            Forecast forecast) {
    }

    public record RiskResponse(DataInfo data, List<RiskRow> items, String method) {
    }

    public record UnclassifiedHashtag(String hashtag, String classification, Long views, Integer rank) {
    }

    public record SyncRunResponse(Long id, String runKey, String trigger, String status, LocalDateTime startedAt,
            LocalDateTime finishedAt, Long batchId, int hashtagsUpdated, int fastDeclines, String message) {
    }

    public record OverviewResponse(
            DataInfo data,
            Map<String, Long> statusCounts,
            List<HashtagTrend> declining,
            List<UnclassifiedHashtag> excluded,
            int catalogSize,
            int catalogWithData,
            SyncRunResponse lastRun,
            LocalDateTime nextScheduledSync,
            boolean apiConfigured,
            String apiNote,
            Map<String, Object> thresholds) {
    }

    public record NotificationResponse(Long id, String type, String severity, String title, String body, String link,
            boolean demo, boolean read, LocalDateTime createdAt) {
    }

    public record NotificationListResponse(long unread, List<NotificationResponse> items) {
    }

    public record MappingRequest(
            @NotBlank @Size(max = 101) String hashtag,
            @NotNull Long productId,
            @NotBlank @Pattern(regexp = "^(CONFIRMED|REJECTED)$") String status,
            @Size(max = 300) String note) {
    }

    public record MappingRow(Long id, String hashtag, Long productId, String productName, String productStatus,
            String status, String note, LocalDateTime updatedAt) {
    }

    public record MappingCandidate(Long productId, String productName, String productStatus, int stock, Integer score,
            String strength, String reason, String decision, Long mappingId) {
    }

    public record MappingResponse(String hashtag, String groupLabel, boolean matchesProducts,
            List<MappingCandidate> candidates, List<MappingRow> decisions) {
    }

    public record ReportSummary(Long id, String reportKey, LocalDate weekStart, boolean demo, String dataStatus,
            String emailStatus, int emailAttempts, int emailRecipients, String emailError, LocalDateTime emailedAt,
            LocalDateTime createdAt) {
    }

    public record ReportDetail(ReportSummary summary, Map<String, Object> content) {
    }
}
