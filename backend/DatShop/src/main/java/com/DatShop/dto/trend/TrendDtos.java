package com.DatShop.dto.trend;

import com.DatShop.dto.catalog.ProductCardResponse;
import com.DatShop.model.TrendGarmentType;
import com.DatShop.model.TrendSource;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;
import java.util.List;

/** Request/response shapes for the trend API. */
public final class TrendDtos {

    private TrendDtos() {
    }

    // ---------- import ----------

    public record HashtagInput(
            @NotBlank @Size(max = 101) String hashtag,
            @Min(1) Integer rank,
            @PositiveOrZero Long views,
            @PositiveOrZero Long posts,
            @Min(0) @Max(100) Integer popularity) {
    }

    public record ImportRequest(
            @NotNull TrendSource source,
            @Size(max = 500) String sourceUrl,
            @NotBlank @Pattern(regexp = "^[A-Za-z]{2}$") String region,
            @NotNull LocalDateTime collectedAt,
            @Min(1) @Max(366) Integer periodDays,
            @NotNull Boolean demo,
            @Size(max = 500) String note,
            @NotEmpty @Size(max = 1000) List<@Valid @NotNull HashtagInput> hashtags) {
    }

    public record TopicRequest(
            @NotBlank @Pattern(regexp = "^[a-z0-9]+(-[a-z0-9]+)*$") @Size(max = 80) String slug,
            @NotBlank @Size(max = 120) String name,
            @NotNull TrendGarmentType garmentType,
            @Size(max = 500) String description,
            @NotEmpty @Size(max = 40) List<@NotBlank String> hashtags,
            @NotEmpty @Size(max = 40) List<@NotBlank String> keywords,
            Boolean active) {
    }

    public record BatchResponse(
            Long id,
            TrendSource source,
            String sourceUrl,
            String region,
            LocalDateTime collectedAt,
            Integer periodDays,
            boolean demo,
            int recordCount,
            String note,
            LocalDateTime importedAt) {
    }

    public record TopicResponse(
            Long id,
            String slug,
            String name,
            TrendGarmentType garmentType,
            String description,
            List<String> hashtags,
            List<String> keywords,
            boolean active) {
    }

    // ---------- public read ----------

    /** Provenance of the snapshot the numbers come from. demo=true means it is NOT TikTok data. */
    public record SourceInfo(
            TrendSource source,
            boolean demo,
            String region,
            LocalDateTime collectedAt,
            LocalDateTime importedAt,
            String sourceUrl,
            Integer periodDays,
            String note,
            int snapshotCount) {
    }

    public record TrendSummary(
            String slug,
            String name,
            TrendGarmentType garmentType,
            String description,
            double score,
            Double previousScore,
            Double delta,
            String momentum,
            List<String> hashtags,
            int hashtagsWithData,
            Long views,
            Long posts) {
    }

    public record ListResponse(
            SourceInfo source,
            List<String> regions,
            List<TrendSummary> items,
            String method) {
    }

    public record HashtagRow(
            String hashtag,
            Integer rank,
            Long views,
            Long posts,
            Integer popularity,
            Double score,
            String scoreBasis) {
    }

    public record HistoryPoint(LocalDateTime collectedAt, double score, Long views, Long posts) {
    }

    public record ProductSuggestion(ProductCardResponse product, int matchScore, List<String> matchedKeywords) {
    }

    public record DetailResponse(
            TrendSummary trend,
            SourceInfo source,
            List<HashtagRow> hashtags,
            List<HistoryPoint> history,
            List<ProductSuggestion> products,
            List<String> keywords,
            String method) {
    }
}
