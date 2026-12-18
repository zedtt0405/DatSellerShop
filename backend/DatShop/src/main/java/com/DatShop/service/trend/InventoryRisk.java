package com.DatShop.service.trend;

import com.DatShop.service.trend.TrendSignals.Confidence;
import com.DatShop.service.trend.TrendSignals.Status;
import java.util.ArrayList;
import java.util.List;

/**
 * Inventory early-warning rule for one product related to a declining hashtag (statistics + rules, not AI).
 * It never changes stock, prices, orders or purchasing — it only produces a level, a confidence and the reasons.
 *
 * <pre>
 * trendPoints = (FAST_DECLINING 2 | DECLINING 1) × confidence (HIGH 1, MEDIUM 0.75, LOW 0.5) × match (strong 1, weak 0.5)
 * velocity    = units sold in valid orders over 30 days / 30
 * DOI         = stock / velocity (days of inventory); no sale in 30 days with stock = stock is not moving
 * stockPoints = not moving 2 | DOI &gt; verySlow 2 | DOI &gt; slow 1 | else 0
 * slowdown    = +1 when the 7-day pace is below 60 % of the 30-day pace (with enough units)
 * score       = trendPoints + stockPoints + slowdown → HIGH ≥ 3.5, MEDIUM ≥ 2, else LOW
 * </pre>
 * A warning above LOW needs BOTH a trend signal and a stock signal. Products younger than minHistoryDays get
 * "chưa đủ dữ liệu" and LOW. Few units sold → LOW confidence.
 */
public final class InventoryRisk {

    public enum Level { LOW, MEDIUM, HIGH }

    public record Settings(int slowDaysOfInventory, int verySlowDaysOfInventory, int minHistoryDays,
            int minUnitsForConfidence) {

        public static Settings defaults() {
            return new Settings(60, 120, 14, 5);
        }
    }

    public record Input(Status trendStatus, Confidence trendConfidence, Double trendChangePercent,
            HashtagProductMatcher.Strength matchStrength, int stock, int sold7, int sold14, int sold30,
            int productAgeDays) {
    }

    public record Result(Level level, Confidence confidence, double score, boolean insufficientData,
            Double velocityPerDay, Integer daysOfInventory, List<String> reasons, String advice) {
    }

    private InventoryRisk() {
    }

    public static Result assess(Input in, Settings s) {
        List<String> reasons = new ArrayList<>();
        double velocity = in.sold30() / 30.0;
        Integer doi = velocity > 0 ? (int) Math.round(in.stock() / velocity) : null;
        Double velocityOut = Math.round(velocity * 100.0) / 100.0;

        if (in.productAgeDays() < s.minHistoryDays()) {
            reasons.add("Sản phẩm mới " + in.productAgeDays() + " ngày (< " + s.minHistoryDays()
                    + " ngày) — chưa đủ lịch sử bán để đánh giá.");
            return new Result(Level.LOW, Confidence.LOW, 0, true, velocityOut, doi, reasons, advice(Level.LOW, true));
        }

        double trendPoints = switch (in.trendStatus()) {
            case FAST_DECLINING -> 2;
            case DECLINING -> 1;
            default -> 0;
        };
        trendPoints *= switch (in.trendConfidence()) {
            case HIGH -> 1.0;
            case MEDIUM -> 0.75;
            case LOW -> 0.5;
        };
        if (in.matchStrength() == HashtagProductMatcher.Strength.WEAK) {
            trendPoints *= 0.5;
        }
        if (trendPoints > 0) {
            reasons.add("Xu hướng liên quan " + (in.trendStatus() == Status.FAST_DECLINING ? "giảm nhanh" : "đang giảm")
                    + (in.trendChangePercent() == null ? "" : " (" + in.trendChangePercent() + "%)")
                    + ", độ tin cậy " + in.trendConfidence() + ".");
        }

        boolean notMoving = in.sold30() == 0 && in.stock() > 0;
        double stockPoints;
        if (notMoving) {
            stockPoints = 2;
            reasons.add("Còn " + in.stock() + " sản phẩm nhưng không bán được đơn hợp lệ nào trong 30 ngày.");
        } else if (doi != null && doi > s.verySlowDaysOfInventory()) {
            stockPoints = 2;
            reasons.add("Tồn kho đủ bán ~" + doi + " ngày theo tốc độ hiện tại (> " + s.verySlowDaysOfInventory() + ").");
        } else if (doi != null && doi > s.slowDaysOfInventory()) {
            stockPoints = 1;
            reasons.add("Tồn kho đủ bán ~" + doi + " ngày theo tốc độ hiện tại (> " + s.slowDaysOfInventory() + ").");
        } else {
            stockPoints = 0;
            if (doi != null) {
                reasons.add("Tồn kho đủ bán ~" + doi + " ngày — vòng quay ổn.");
            }
        }

        double slowdown = 0;
        if (in.sold30() >= s.minUnitsForConfidence() && in.sold7() / 7.0 < 0.6 * (in.sold30() / 30.0)) {
            slowdown = 1;
            reasons.add("Tốc độ bán 7 ngày gần nhất (" + in.sold7() + ") chậm hơn rõ so với trung bình 30 ngày ("
                    + in.sold30() + ").");
        }

        double score = Math.round((trendPoints + stockPoints + slowdown) * 100.0) / 100.0;
        Level level = score >= 3.5 ? Level.HIGH : score >= 2 ? Level.MEDIUM : Level.LOW;
        if (trendPoints == 0 || stockPoints + slowdown == 0) {
            level = Level.LOW; // never warn on one signal alone
        } else if (trendPoints < 0.75 && level == Level.HIGH) {
            level = Level.MEDIUM;
        }

        Confidence confidence = in.trendConfidence();
        boolean weakSales = in.sold30() < s.minUnitsForConfidence() && !(notMoving && in.productAgeDays() >= 30);
        if (weakSales) {
            confidence = Confidence.LOW;
            reasons.add("Chỉ " + in.sold30() + " sản phẩm bán ra trong 30 ngày — bằng chứng bán hàng yếu, độ tin cậy thấp.");
        }
        return new Result(level, confidence, score, false, velocityOut, doi, reasons, advice(level, false));
    }

    static String advice(Level level, boolean insufficient) {
        if (insufficient) {
            return "Theo dõi — chưa đủ dữ liệu để đưa ra khuyến nghị nhập hàng.";
        }
        return switch (level) {
            case HIGH -> "Nên kiểm tra trước khi nhập thêm (không phải kết luận chắc chắn sẽ không bán được).";
            case MEDIUM -> "Cần xem xét lượng nhập kỳ tới.";
            case LOW -> "Theo dõi.";
        };
    }
}
