package com.DatShop.service.trend;

import static org.assertj.core.api.Assertions.assertThat;

import com.DatShop.service.trend.FashionHashtagCatalog.Classification;
import com.DatShop.service.trend.HashtagProductMatcher.Match;
import com.DatShop.service.trend.HashtagProductMatcher.Product;
import com.DatShop.service.trend.HashtagProductMatcher.Strength;
import com.DatShop.service.trend.InventoryRisk.Level;
import com.DatShop.service.trend.TrendSignals.Confidence;
import com.DatShop.service.trend.TrendSignals.Point;
import com.DatShop.service.trend.TrendSignals.Signal;
import com.DatShop.service.trend.TrendSignals.Status;
import com.DatShop.service.trend.TrendSignals.Thresholds;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

/** Pure tests of the trend intelligence rules (no Spring, no database). */
class TrendIntelligenceTest {

    private static final FashionHashtagCatalog CATALOG = FashionHashtagCatalog.load();
    private static final LocalDateTime T0 = LocalDateTime.of(2026, 11, 27, 7, 0);

    /** Builds a series of snapshots 48 h apart from views/posts arrays (null views = absent). */
    private static List<Point> series(Long[] views, Long[] posts) {
        List<Point> points = new ArrayList<>();
        for (int i = 0; i < views.length; i++) {
            boolean present = views[i] != null || (posts != null && posts[i] != null);
            points.add(new Point(i + 1, T0.plusHours(48L * i), present, present ? i + 1 : null, views[i],
                    posts == null ? null : posts[i], null));
        }
        return points;
    }

    // ---------- catalog ----------

    @Test
    void catalogHasFiftyFashionHashtagsAndExcludesCommercialTags() {
        assertThat(CATALOG.size()).isEqualTo(50);
        assertThat(CATALOG.classify("streetwear")).isEqualTo(Classification.FASHION);
        assertThat(CATALOG.classify("saleluongve")).isEqualTo(Classification.EXCLUDED_COMMERCIAL);
        assertThat(CATALOG.classify("flashsale1212")).isEqualTo(Classification.EXCLUDED_COMMERCIAL);
        assertThat(CATALOG.classify("voucherxtra")).isEqualTo(Classification.EXCLUDED_COMMERCIAL);
        assertThat(CATALOG.classify("19_11")).isEqualTo(Classification.EXCLUDED_COMMERCIAL);
        assertThat(CATALOG.classify("luoicamhoa")).isEqualTo(Classification.NOT_IN_CATALOG);
        assertThat(CATALOG.get("ootd").matchesProducts()).isFalse(); // generic: no guessing
    }

    // ---------- trend status over 3–5 snapshots 48 h apart ----------

    @Test
    void fastDeclineNeedsConsecutiveDrops() {
        Signal s = TrendSignals.evaluate(series(new Long[] {100L, 102L, 84L, 63L, 39L},
                new Long[] {1000L, 1010L, 850L, 640L, 400L}), Thresholds.defaults());
        assertThat(s.status()).isEqualTo(Status.FAST_DECLINING);
        assertThat(s.declineStreak()).isEqualTo(3);
        assertThat(s.confidence()).isEqualTo(Confidence.HIGH);
        assertThat(s.changePercent()).isEqualTo(-38.1);
    }

    @Test
    void singleSharpDropIsOnlyDecliningWithLowConfidence() {
        Signal s = TrendSignals.evaluate(series(new Long[] {100L, 104L, 107L, 70L}, new Long[] {10L, 11L, 12L, 8L}),
                Thresholds.defaults());
        assertThat(s.status()).isEqualTo(Status.DECLINING);
        assertThat(s.confidence()).isEqualTo(Confidence.LOW);
        assertThat(s.notes()).anyMatch(n -> n.contains("chưa xác nhận"));
    }

    @Test
    void thresholdsAreConfigurable() {
        List<Point> points = series(new Long[] {100L, 80L, 65L}, new Long[] {10L, 8L, 6L});
        assertThat(TrendSignals.evaluate(points, Thresholds.defaults()).status()).isEqualTo(Status.DECLINING);
        assertThat(TrendSignals.evaluate(points, new Thresholds(10, 10, 15, 5, 2)).status())
                .isEqualTo(Status.FAST_DECLINING);
    }

    @Test
    void risingAndStable() {
        assertThat(TrendSignals.evaluate(series(new Long[] {100L, 110L, 125L}, null), Thresholds.defaults()).status())
                .isEqualTo(Status.RISING);
        assertThat(TrendSignals.evaluate(series(new Long[] {100L, 101L, 97L}, null), Thresholds.defaults()).status())
                .isEqualTo(Status.STABLE);
    }

    @Test
    void disappearedHashtagIsNotObservedNotOutOfFashion() {
        Signal s = TrendSignals.evaluate(series(new Long[] {100L, 90L, null}, null), Thresholds.defaults());
        assertThat(s.status()).isEqualTo(Status.NOT_OBSERVED);
        assertThat(String.join(" ", s.notes())).contains("không còn trong danh sách quan sát").doesNotContain("lỗi mốt");
    }

    @Test
    void normalizedScoreAloneIsInsufficient() {
        List<Point> points = List.of(
                new Point(1, T0, true, 3, null, null, 70),
                new Point(2, T0.plusHours(48), true, 9, null, null, 40));
        Signal s = TrendSignals.evaluate(points, Thresholds.defaults());
        assertThat(s.status()).isEqualTo(Status.INSUFFICIENT_DATA);
        assertThat(TrendSignals.evaluate(series(new Long[] {100L}, null), Thresholds.defaults()).status())
                .isEqualTo(Status.INSUFFICIENT_DATA);
    }

    @Test
    void conflictingViewsAndPostsLowerConfidence() {
        Signal s = TrendSignals.evaluate(series(new Long[] {200L, 204L, 162L}, new Long[] {220L, 224L, 251L}),
                Thresholds.defaults());
        assertThat(s.status()).isEqualTo(Status.DECLINING);
        assertThat(s.confidence()).isEqualTo(Confidence.LOW);
        assertThat(s.notes()).anyMatch(n -> n.contains("mâu thuẫn"));
    }

    // ---------- content-based matching ----------

    private static final Product HOODIE = new Product(1L, "Áo hoodie nỉ bông", "Áo khoác", null, "Local");
    private static final Product CARGO = new Product(2L, "Quần cargo túi hộp", "Quần", null, "Local");
    private static final Product DRESS = new Product(3L, "Đầm hoa nhí", "Váy đầm", null, "Local");
    private static final Product DARK_TEE = new Product(4L, "Áo thun xanh đậm cổ tròn", "Áo thun", null, "Local");
    private static final Product BAGGY = new Product(5L, "Quần jean baggy ống rộng", "Quần jeans", null, "Local");
    private static final Product SLIM_JEAN = new Product(6L, "Quần jean slim", "Quần jeans", null, "Local");
    private static final Product SNEAKER = new Product(7L, "Giày sneaker trắng", "Giày", null, "Local");
    private static final List<Product> ALL = List.of(HOODIE, CARGO, DRESS, DARK_TEE, BAGGY, SLIM_JEAN, SNEAKER);

    private static List<Long> ids(List<Match> matches) {
        return matches.stream().map(Match::productId).toList();
    }

    @Test
    void streetwearMatchesHoodieAndCargoOnly() {
        List<Match> m = HashtagProductMatcher.rank(CATALOG.get("streetwear"), ALL, Set.of(), Set.of(), 10);
        assertThat(ids(m)).containsExactlyInAnyOrder(1L, 2L);
        assertThat(m.get(0).reason()).contains("tên sản phẩm");
    }

    @Test
    void baggyJeansRanksBaggyFirstAndSneakersMatchSneakers() {
        List<Match> m = HashtagProductMatcher.rank(CATALOG.get("baggyjeans"), ALL, Set.of(), Set.of(), 10);
        assertThat(ids(m)).containsExactly(5L, 6L);
        assertThat(ids(HashtagProductMatcher.rank(CATALOG.get("sneakers"), ALL, Set.of(), Set.of(), 10)))
                .containsExactly(7L);
    }

    @Test
    void accentSensitiveTermsAndAdminDecisions() {
        // "đậm" (dark) must not match "đầm" (dress); "cổ tròn" is not "trơn".
        assertThat(ids(HashtagProductMatcher.rank(CATALOG.get("damxinh"), ALL, Set.of(), Set.of(), 10)))
                .containsExactly(3L);
        assertThat(ids(HashtagProductMatcher.rank(CATALOG.get("minimalist"), ALL, Set.of(), Set.of(), 10))).isEmpty();
        // rejected never matches; confirmed matches with a reason even without terms.
        assertThat(ids(HashtagProductMatcher.rank(CATALOG.get("streetwear"), ALL, Set.of(), Set.of(1L), 10)))
                .containsExactly(2L);
        List<Match> confirmed = HashtagProductMatcher.rank(CATALOG.get("ootd"), ALL, Set.of(7L), Set.of(), 10);
        assertThat(ids(confirmed)).containsExactly(7L);
        assertThat(confirmed.get(0).strength()).isEqualTo(Strength.CONFIRMED);
        assertThat(HashtagProductMatcher.rank(CATALOG.get("ootd"), ALL, Set.of(), Set.of(), 10)).isEmpty();
    }

    // ---------- inventory risk ----------

    @Test
    void highRiskNeedsTrendAndStockSignals() {
        InventoryRisk.Result r = InventoryRisk.assess(new InventoryRisk.Input(Status.FAST_DECLINING, Confidence.HIGH,
                -38.0, Strength.STRONG, 300, 0, 2, 6, 90), InventoryRisk.Settings.defaults());
        assertThat(r.level()).isEqualTo(Level.HIGH);
        assertThat(r.daysOfInventory()).isEqualTo(1500);
        assertThat(r.advice()).contains("kiểm tra trước khi nhập").contains("không phải kết luận chắc chắn");
    }

    @Test
    void oneSignalAloneStaysLowAndNewProductIsInsufficient() {
        // trend falls but stock turns fast → LOW
        InventoryRisk.Result fastSeller = InventoryRisk.assess(new InventoryRisk.Input(Status.FAST_DECLINING,
                Confidence.HIGH, -40.0, Strength.STRONG, 20, 10, 20, 45, 120), InventoryRisk.Settings.defaults());
        assertThat(fastSeller.level()).isEqualTo(Level.LOW);
        // product 5 days old → insufficient data, LOW confidence
        InventoryRisk.Result young = InventoryRisk.assess(new InventoryRisk.Input(Status.FAST_DECLINING,
                Confidence.HIGH, -40.0, Strength.STRONG, 199, 1, 1, 1, 5), InventoryRisk.Settings.defaults());
        assertThat(young.insufficientData()).isTrue();
        assertThat(young.level()).isEqualTo(Level.LOW);
        assertThat(young.confidence()).isEqualTo(Confidence.LOW);
        // weak sales evidence → LOW confidence
        InventoryRisk.Result weak = InventoryRisk.assess(new InventoryRisk.Input(Status.DECLINING, Confidence.HIGH,
                -20.0, Strength.STRONG, 100, 0, 1, 2, 60), InventoryRisk.Settings.defaults());
        assertThat(weak.confidence()).isEqualTo(Confidence.LOW);
    }

    // ---------- forecast ----------

    @Test
    void forecastRequiresEnoughHistory() {
        assertThat(SalesForecast.forecast(new int[42], 10, SalesForecast.Settings.defaults()).available()).isFalse();
        int[] sparse = new int[42];
        sparse[40] = 3;
        SalesForecast.Result r = SalesForecast.forecast(sparse, 90, SalesForecast.Settings.defaults());
        assertThat(r.available()).isFalse();
        assertThat(r.reason()).startsWith("Chưa đủ dữ liệu dự báo");
    }

    @Test
    void forecastGivesRangeAndBacktestConfidence() {
        int[] daily = new int[42];
        for (int i = 0; i < daily.length; i++) {
            daily[i] = i % 2 == 0 ? 2 : 1; // steady ~1.5/day
        }
        SalesForecast.Result r = SalesForecast.forecast(daily, 120, SalesForecast.Settings.defaults());
        assertThat(r.available()).isTrue();
        assertThat(r.ratePerDay()).isEqualTo(1.5);
        assertThat(r.next7().expected()).isEqualTo(10.5);
        assertThat(r.next7().low()).isLessThanOrEqualTo(10).isGreaterThanOrEqualTo(0);
        assertThat(r.next7().high()).isGreaterThanOrEqualTo(11);
        assertThat(r.next14().expected()).isEqualTo(21.0);
        assertThat(r.backtestErrorPercent()).isEqualTo(0.0);
        assertThat(r.confidence()).isEqualTo(Confidence.HIGH);
        // younger than 42 days: forecast but no backtest → LOW
        assertThat(SalesForecast.forecast(daily, 30, SalesForecast.Settings.defaults()).confidence())
                .isEqualTo(Confidence.LOW);
    }
}
