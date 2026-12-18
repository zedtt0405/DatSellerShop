package com.DatShop.service.trend;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Rule-based trend status of one hashtag inside ONE series (same source, region and statistics period — the caller
 * never mixes 7-day and 30-day windows). Statistics, not AI.
 *
 * <ul>
 *   <li>Evidence metric: views of the period; posts when views are missing on either side. A normalized score
 *       (popularity, rank) alone is never treated as evidence of falling demand → INSUFFICIENT_DATA.</li>
 *   <li>change = (latest − previous) / previous of that metric between the two most recent snapshots.</li>
 *   <li>RISING ≥ +rise%, FAST_DECLINING ≤ −fast%, DECLINING ≤ −decline%, otherwise STABLE.</li>
 *   <li>Declines are confirmed by a streak of consecutive down steps (each ≤ −stepDown%); a shorter streak keeps the
 *       label but drops confidence to LOW. A fast drop without a streak is shown as DECLINING.</li>
 *   <li>If views and posts move in opposite directions the signals conflict → confidence LOW, both are reported.</li>
 *   <li>Present in the previous snapshot but not in the latest → NOT_OBSERVED ("no longer in the observed list"),
 *       never "out of fashion".</li>
 * </ul>
 */
public final class TrendSignals {

    public enum Status { RISING, STABLE, DECLINING, FAST_DECLINING, INSUFFICIENT_DATA, NOT_OBSERVED }

    public enum Confidence { HIGH, MEDIUM, LOW }

    public record Thresholds(double risePercent, double declinePercent, double fastDeclinePercent,
            double stepDownPercent, int minConsecutiveDeclines) {

        public static Thresholds defaults() {
            return new Thresholds(10, 15, 30, 5, 2);
        }
    }

    /** One snapshot of the series; metrics null when the hashtag was absent or the source omitted the metric. */
    public record Point(long batchId, LocalDateTime collectedAt, boolean present, Integer rank, Long views, Long posts,
            Integer popularity) {
    }

    public record Signal(Status status, Confidence confidence, String metric, Double changePercent,
            Double postsChangePercent, int declineStreak, Long latestValue, Long previousValue,
            LocalDateTime previousAt, LocalDateTime latestAt, List<String> notes) {
    }

    private TrendSignals() {
    }

    /** points: the whole series oldest → newest (the latest snapshot is the last element). */
    public static Signal evaluate(List<Point> points, Thresholds t) {
        List<String> notes = new ArrayList<>();
        if (points.isEmpty()) {
            return insufficient(null, null, notes, "Chưa có snapshot.");
        }
        Point latest = points.get(points.size() - 1);
        Point previous = points.size() >= 2 ? points.get(points.size() - 2) : null;
        if (!latest.present()) {
            if (previous != null && previous.present()) {
                notes.add("Hashtag có trong snapshot trước nhưng không còn trong danh sách quan sát của nguồn ở snapshot mới nhất.");
                return new Signal(Status.NOT_OBSERVED, Confidence.MEDIUM, null, null, null, 0, null, null,
                        previous.collectedAt(), latest.collectedAt(), notes);
            }
            return insufficient(null, latest.collectedAt(), notes, "Không có trong snapshot mới nhất.");
        }
        if (previous == null || !previous.present()) {
            return insufficient(previous == null ? null : previous.collectedAt(), latest.collectedAt(), notes,
                    previous == null ? "Mới có 1 snapshot trong chuỗi này, chưa so sánh được."
                            : "Snapshot trước không có hashtag này, chưa so sánh được.");
        }
        String metric = metricFor(latest, previous);
        if (metric == null) {
            notes.add("Nguồn chỉ cung cấp thứ hạng/điểm chuẩn hóa — không đủ làm bằng chứng nhu cầu giảm.");
            return insufficient(previous.collectedAt(), latest.collectedAt(), notes, null);
        }
        long latestValue = value(latest, metric);
        long previousValue = value(previous, metric);
        if (previousValue <= 0) {
            return insufficient(previous.collectedAt(), latest.collectedAt(), notes, "Giá trị kỳ trước bằng 0.");
        }
        double change = pct(latestValue, previousValue);
        Double postsChange = "views".equals(metric) && latest.posts() != null && previous.posts() != null
                && previous.posts() > 0 ? round1(pct(latest.posts(), previous.posts())) : null;
        int streak = declineStreak(points, metric, t.stepDownPercent());

        Status status;
        if (change >= t.risePercent()) {
            status = Status.RISING;
        } else if (change <= -t.fastDeclinePercent() && streak >= t.minConsecutiveDeclines()) {
            status = Status.FAST_DECLINING;
        } else if (change <= -t.declinePercent()) {
            status = Status.DECLINING;
            if (change <= -t.fastDeclinePercent()) {
                notes.add("Giảm mạnh nhưng mới " + streak + " kỳ liên tiếp (cần " + t.minConsecutiveDeclines()
                        + ") — chưa xác nhận giảm nhanh.");
            }
        } else {
            status = Status.STABLE;
        }

        Confidence confidence = Confidence.MEDIUM;
        boolean declining = status == Status.DECLINING || status == Status.FAST_DECLINING;
        if (declining) {
            confidence = streak >= t.minConsecutiveDeclines() ? Confidence.HIGH : Confidence.LOW;
            if (streak < t.minConsecutiveDeclines() && status == Status.DECLINING && change > -t.fastDeclinePercent()) {
                notes.add("Mới giảm " + streak + " kỳ — theo dõi thêm trước khi kết luận.");
            }
        } else if (status == Status.RISING) {
            confidence = Confidence.MEDIUM;
        }
        if (postsChange != null) {
            boolean conflict = (change <= -t.stepDownPercent() && postsChange >= t.stepDownPercent())
                    || (change >= t.stepDownPercent() && postsChange <= -t.stepDownPercent());
            if (conflict) {
                confidence = Confidence.LOW;
                notes.add("Tín hiệu mâu thuẫn: lượt xem " + signed(change) + " nhưng số bài đăng " + signed(postsChange) + ".");
            } else if (declining && confidence == Confidence.HIGH && postsChange > -t.stepDownPercent()) {
                confidence = Confidence.MEDIUM;
                notes.add("Số bài đăng chưa giảm tương ứng (" + signed(postsChange) + ").");
            }
        } else if ("views".equals(metric)) {
            if (confidence == Confidence.HIGH) {
                confidence = Confidence.MEDIUM;
            }
            notes.add("Nguồn không có số bài đăng để đối chiếu.");
        } else {
            notes.add("Dùng số bài đăng vì thiếu lượt xem.");
            if (confidence == Confidence.HIGH) {
                confidence = Confidence.MEDIUM;
            }
        }
        return new Signal(status, confidence, metric, round1(change), postsChange, streak, latestValue, previousValue,
                previous.collectedAt(), latest.collectedAt(), notes);
    }

    private static String metricFor(Point latest, Point previous) {
        if (latest.views() != null && previous.views() != null) {
            return "views";
        }
        if (latest.posts() != null && previous.posts() != null) {
            return "posts";
        }
        return null;
    }

    private static long value(Point point, String metric) {
        return "views".equals(metric) ? point.views() : point.posts();
    }

    /** Consecutive down steps ending at the latest snapshot. */
    static int declineStreak(List<Point> points, String metric, double stepDownPercent) {
        int streak = 0;
        for (int i = points.size() - 1; i >= 1; i--) {
            Point cur = points.get(i);
            Point prev = points.get(i - 1);
            if (!cur.present() || !prev.present()) {
                break;
            }
            Long a = "views".equals(metric) ? cur.views() : cur.posts();
            Long b = "views".equals(metric) ? prev.views() : prev.posts();
            if (a == null || b == null || b <= 0 || pct(a, b) > -stepDownPercent) {
                break;
            }
            streak++;
        }
        return streak;
    }

    private static Signal insufficient(LocalDateTime previousAt, LocalDateTime latestAt, List<String> notes, String note) {
        if (note != null) {
            notes.add(note);
        }
        return new Signal(Status.INSUFFICIENT_DATA, Confidence.LOW, null, null, null, 0, null, null, previousAt,
                latestAt, notes);
    }

    static double pct(long latest, long previous) {
        return (latest - previous) * 100.0 / previous;
    }

    static double round1(double value) {
        return Math.round(value * 10.0) / 10.0;
    }

    private static String signed(double value) {
        return (value > 0 ? "+" : "") + round1(value) + "%";
    }
}
