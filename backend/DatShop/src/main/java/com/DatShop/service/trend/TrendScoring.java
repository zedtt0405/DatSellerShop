package com.DatShop.service.trend;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Collection;
import java.util.List;
import java.util.Objects;

/**
 * Transparent, rule-based trend scoring (statistics, not an AI model).
 *
 * <h3>Hashtag score (0–100) in one snapshot — first metric the source actually provided wins</h3>
 * <ol>
 *   <li><b>POPULARITY</b>: the source's popularity index, clamped to 0–100 (TikTok Creative Center uses 0–100).</li>
 *   <li><b>RANK</b>: {@code 100 × (N − rank + 1) / N}, N = number of ranked hashtags in the snapshot.</li>
 *   <li><b>VIEWS</b>: {@code 100 × ln(1 + views) / ln(1 + maxViewsInSnapshot)} (log scale, relative to the snapshot).</li>
 * </ol>
 * A hashtag with none of these metrics gets no score.
 *
 * <h3>Topic score</h3> Mean of the scores of the topic's hashtags present in the snapshot, rounded to 0.1.
 * Absent when none of its hashtags appear.
 *
 * <h3>Momentum</h3> {@code delta = latestScore − previousScore}, where previous is the most recent earlier snapshot
 * of the same source and region that contains the topic. {@code RISING} if delta ≥ +{@value #MOMENTUM_THRESHOLD},
 * {@code FALLING} if ≤ −{@value #MOMENTUM_THRESHOLD}, otherwise {@code STABLE}; {@code NEW} when there is no earlier
 * snapshot. Nothing is extrapolated: history is only what was imported.
 */
public final class TrendScoring {

    public static final double MOMENTUM_THRESHOLD = 5.0;

    public enum Basis { POPULARITY, RANK, VIEWS }

    public enum Momentum { RISING, STABLE, FALLING, NEW }

    public record Metric(String hashtag, Integer rank, Long views, Long posts, Integer popularity) {
    }

    /** Snapshot-wide values a hashtag score is relative to. */
    public record SnapshotContext(int rankedCount, long maxViews) {

        public static SnapshotContext of(Collection<Metric> metrics) {
            int ranked = (int) metrics.stream().filter(m -> m.rank() != null && m.rank() > 0).count();
            long max = metrics.stream().map(Metric::views).filter(Objects::nonNull).mapToLong(Long::longValue).max().orElse(0L);
            return new SnapshotContext(ranked, max);
        }
    }

    public record HashtagScore(double score, Basis basis) {
    }

    private TrendScoring() {
    }

    public static HashtagScore hashtagScore(Metric metric, SnapshotContext context) {
        if (metric.popularity() != null) {
            return new HashtagScore(clamp(metric.popularity()), Basis.POPULARITY);
        }
        if (metric.rank() != null && metric.rank() > 0 && context.rankedCount() > 0) {
            int n = context.rankedCount();
            double value = 100.0 * (n - Math.min(metric.rank(), n) + 1) / n;
            return new HashtagScore(clamp(value), Basis.RANK);
        }
        if (metric.views() != null && metric.views() >= 0 && context.maxViews() > 0) {
            double value = 100.0 * Math.log1p(metric.views()) / Math.log1p(context.maxViews());
            return new HashtagScore(clamp(value), Basis.VIEWS);
        }
        return null;
    }

    /** Mean hashtag score, rounded to one decimal; null when no listed metric applies. */
    public static Double topicScore(List<Metric> topicMetrics, SnapshotContext context) {
        double sum = 0;
        int count = 0;
        for (Metric metric : topicMetrics) {
            HashtagScore score = hashtagScore(metric, context);
            if (score != null) {
                sum += score.score();
                count++;
            }
        }
        return count == 0 ? null : round1(sum / count);
    }

    public static Momentum momentum(Double latest, Double previous) {
        if (latest == null) {
            throw new IllegalArgumentException("latest score is required");
        }
        if (previous == null) {
            return Momentum.NEW;
        }
        double delta = latest - previous;
        if (delta >= MOMENTUM_THRESHOLD) {
            return Momentum.RISING;
        }
        if (delta <= -MOMENTUM_THRESHOLD) {
            return Momentum.FALLING;
        }
        return Momentum.STABLE;
    }

    /** Sum of a metric across hashtags, or null when the source supplied it for none of them. */
    public static Long sumOrNull(List<Long> values) {
        long total = 0;
        boolean any = false;
        for (Long value : values) {
            if (value != null) {
                total += value;
                any = true;
            }
        }
        return any ? total : null;
    }

    public static double round1(double value) {
        return BigDecimal.valueOf(value).setScale(1, RoundingMode.HALF_UP).doubleValue();
    }

    private static double clamp(double value) {
        return Math.max(0, Math.min(100, value));
    }
}
