package com.DatShop.service.trend;

import com.DatShop.service.trend.TrendSignals.Confidence;
import java.util.ArrayList;
import java.util.List;

/**
 * 7/14-day sales forecast from the product's own valid-order history (moving average — statistics, not AI/ML).
 * TikTok percentages are never applied to sales.
 *
 * <pre>
 * rate      = units in the last W days / W
 * point(h)  = rate × h
 * interval  = point ± 1.645 × max(√point, √(dailyVariance × h))   (≈90 %, floored at 0)
 * backtest  = same method fitted on the W days before the last 14, compared with the actual last 14 days:
 *             error ≤ 25 % HIGH, ≤ 50 % MEDIUM, otherwise LOW; no backtest possible → LOW
 * </pre>
 * No forecast when the product is younger than W days, sold fewer than minUnits, or sold on fewer than minSaleDays.
 */
public final class SalesForecast {

    public static final String METHOD = "Trung bình động theo ngày từ đơn hợp lệ của chính sản phẩm (thống kê, không "
            + "phải AI/ML). Khoảng ~90% theo phân phối Poisson/độ phân tán thực tế. Không áp % xu hướng TikTok vào số bán.";

    public record Settings(int windowDays, int minUnits, int minSaleDays) {

        public static Settings defaults() {
            return new Settings(28, 8, 4);
        }
    }

    public record Range(double expected, int low, int high) {
    }

    public record Result(boolean available, String reason, Double ratePerDay, Range next7, Range next14,
            Confidence confidence, Double backtestErrorPercent, List<String> notes) {
    }

    private SalesForecast() {
    }

    /** daily: units per day oldest → newest; the last element is yesterday (complete days only). */
    public static Result forecast(int[] daily, int productAgeDays, Settings s) {
        int w = s.windowDays();
        if (productAgeDays < w || daily.length < w) {
            return unavailable("Chưa đủ dữ liệu dự báo: sản phẩm có dưới " + w + " ngày lịch sử.");
        }
        int[] window = slice(daily, daily.length - w, daily.length);
        int units = sum(window);
        int saleDays = (int) java.util.Arrays.stream(window).filter(v -> v > 0).count();
        if (units < s.minUnits() || saleDays < s.minSaleDays()) {
            return unavailable("Chưa đủ dữ liệu dự báo: " + units + " sản phẩm trong " + saleDays + " ngày có bán / "
                    + w + " ngày (cần ≥ " + s.minUnits() + " sản phẩm và ≥ " + s.minSaleDays() + " ngày có bán).");
        }
        double rate = units / (double) w;
        double variance = variance(window, rate);
        List<String> notes = new ArrayList<>();
        Double error = null;
        Confidence confidence = Confidence.LOW;
        if (daily.length >= w + 14 && productAgeDays >= w + 14) {
            int[] train = slice(daily, daily.length - w - 14, daily.length - 14);
            int actual = sum(slice(daily, daily.length - 14, daily.length));
            double predicted = sum(train) / (double) w * 14;
            error = Math.round(Math.abs(predicted - actual) / Math.max(actual, 1) * 1000.0) / 10.0;
            confidence = error <= 25 ? Confidence.HIGH : error <= 50 ? Confidence.MEDIUM : Confidence.LOW;
            notes.add("Backtest 14 ngày gần nhất: dự báo " + Math.round(predicted) + ", thực tế " + actual
                    + " (sai số " + error + "%).");
        } else {
            notes.add("Chưa đủ " + (w + 14) + " ngày lịch sử để kiểm chứng (backtest) — độ tin cậy thấp.");
        }
        return new Result(true, null, Math.round(rate * 100.0) / 100.0, range(rate, variance, 7),
                range(rate, variance, 14), confidence, error, notes);
    }

    static Range range(double rate, double variance, int horizon) {
        double point = rate * horizon;
        double sd = Math.max(Math.sqrt(point), Math.sqrt(variance * horizon));
        int low = (int) Math.max(0, Math.floor(point - 1.645 * sd));
        int high = (int) Math.ceil(point + 1.645 * sd);
        return new Range(Math.round(point * 10.0) / 10.0, low, high);
    }

    private static Result unavailable(String reason) {
        return new Result(false, reason, null, null, null, Confidence.LOW, null, List.of());
    }

    private static int[] slice(int[] values, int from, int to) {
        return java.util.Arrays.copyOfRange(values, from, to);
    }

    private static int sum(int[] values) {
        int total = 0;
        for (int v : values) {
            total += v;
        }
        return total;
    }

    private static double variance(int[] values, double mean) {
        if (values.length < 2) {
            return 0;
        }
        double acc = 0;
        for (int v : values) {
            acc += (v - mean) * (v - mean);
        }
        return acc / (values.length - 1);
    }
}
