package com.DatShop.service;

import com.DatShop.config.TrendIntelProperties;
import com.DatShop.dto.trend.TrendIntelDtos.DataInfo;
import com.DatShop.dto.trend.TrendIntelDtos.FeaturedResponse;
import com.DatShop.dto.trend.TrendIntelDtos.FeaturedTrend;
import com.DatShop.dto.trend.TrendIntelDtos.Forecast;
import com.DatShop.dto.trend.TrendIntelDtos.GroupInfo;
import com.DatShop.dto.trend.TrendIntelDtos.HashtagDetailResponse;
import com.DatShop.dto.trend.TrendIntelDtos.HashtagListResponse;
import com.DatShop.dto.trend.TrendIntelDtos.HashtagTrend;
import com.DatShop.dto.trend.TrendIntelDtos.HistoryPoint;
import com.DatShop.dto.trend.TrendIntelDtos.MappingCandidate;
import com.DatShop.dto.trend.TrendIntelDtos.MappingResponse;
import com.DatShop.dto.trend.TrendIntelDtos.MappingRow;
import com.DatShop.dto.trend.TrendIntelDtos.ProductMatch;
import com.DatShop.dto.trend.TrendIntelDtos.RiskResponse;
import com.DatShop.dto.trend.TrendIntelDtos.RiskRow;
import com.DatShop.dto.trend.TrendIntelDtos.UnclassifiedHashtag;
import com.DatShop.exception.BusinessRuleException;
import com.DatShop.exception.ResourceNotFoundException;
import com.DatShop.mapper.CatalogMapper;
import com.DatShop.model.OrderStatus;
import com.DatShop.model.Product;
import com.DatShop.model.ProductStatus;
import com.DatShop.model.TrendHashtagMetric;
import com.DatShop.model.TrendImportBatch;
import com.DatShop.model.TrendProductMapping;
import com.DatShop.model.TrendSource;
import com.DatShop.model.TrendSyncRun;
import com.DatShop.repository.ProductImageRepository;
import com.DatShop.repository.ProductRepository;
import com.DatShop.repository.TrendDataRepository;
import com.DatShop.repository.TrendHashtagMetricRepository;
import com.DatShop.repository.TrendImportBatchRepository;
import com.DatShop.repository.TrendProductMappingRepository;
import com.DatShop.repository.TrendSyncRunRepository;
import com.DatShop.service.trend.FashionHashtagCatalog;
import com.DatShop.service.trend.HashtagProductMatcher;
import com.DatShop.service.trend.InventoryRisk;
import com.DatShop.service.trend.SalesForecast;
import com.DatShop.service.trend.TrendSignals;
import com.DatShop.service.trend.TrendSignals.Point;
import com.DatShop.service.trend.TrendSignals.Signal;
import com.DatShop.service.trend.TrendSignals.Status;
import com.DatShop.service.trend.TrendText;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeMap;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Read side of fashion trend intelligence: hashtag status per series (same source + region + period), product
 * relations, inventory risk and sales forecasts. Read-only: it never changes products, stock, prices or orders.
 */
@Service
@Transactional(readOnly = true)
public class TrendIntelService {

    public static final String METHOD = "Thống kê + luật (không phải AI): so sánh lượt xem (hoặc số bài đăng) của "
            + "2 snapshot gần nhất cùng nguồn, khu vực và kỳ thống kê. Tăng ≥ +%s%%, Đang giảm ≤ −%s%%, Giảm nhanh ≤ "
            + "−%s%% và giảm liên tiếp ≥ %s kỳ. Thứ hạng/điểm chuẩn hóa không được dùng làm bằng chứng giảm nhu cầu.";
    static final Set<OrderStatus> VALID_ORDER_STATUSES =
            EnumSet.of(OrderStatus.CONFIRMED, OrderStatus.PROCESSING, OrderStatus.SHIPPING, OrderStatus.DELIVERED);
    static final int MAX_PRODUCTS = 2000;
    static final int SALES_DAYS = 42;
    static final int SUGGESTIONS = 8;

    public enum Mode { AUTO, REAL, DEMO }

    private final TrendImportBatchRepository batchRepository;
    private final TrendHashtagMetricRepository metricRepository;
    private final TrendProductMappingRepository mappingRepository;
    private final TrendSyncRunRepository runRepository;
    private final TrendDataRepository dataRepository;
    private final ProductRepository productRepository;
    private final ProductImageRepository productImageRepository;
    private final TrendIntelProperties properties;
    private final FashionHashtagCatalog catalog;
    private final Clock clock;

    public TrendIntelService(
            TrendImportBatchRepository batchRepository,
            TrendHashtagMetricRepository metricRepository,
            TrendProductMappingRepository mappingRepository,
            TrendSyncRunRepository runRepository,
            TrendDataRepository dataRepository,
            ProductRepository productRepository,
            ProductImageRepository productImageRepository,
            TrendIntelProperties properties,
            FashionHashtagCatalog catalog,
            Clock clock) {
        this.batchRepository = batchRepository;
        this.metricRepository = metricRepository;
        this.mappingRepository = mappingRepository;
        this.runRepository = runRepository;
        this.dataRepository = dataRepository;
        this.productRepository = productRepository;
        this.productImageRepository = productImageRepository;
        this.properties = properties;
        this.catalog = catalog;
        this.clock = clock;
    }

    // ======================================================================================
    // Series & analysis
    // ======================================================================================

    /** Same source + region + statistics period: the only snapshots that may be compared. */
    public record SeriesKey(TrendSource source, String region, Integer periodDays) {
    }

    /** One analysed series: its batches (oldest first), metrics per batch and one signal per catalog hashtag. */
    public record Analysis(SeriesKey key, List<TrendImportBatch> batches, Map<Long, Map<String, TrendHashtagMetric>> metrics,
            List<HashtagTrend> hashtags, DataInfo data) {

        public TrendImportBatch latest() {
            return batches.isEmpty() ? null : batches.get(batches.size() - 1);
        }

        public HashtagTrend find(String hashtag) {
            return hashtags.stream().filter(h -> h.hashtag().equals(hashtag)).findFirst().orElse(null);
        }
    }

    private record RegionData(List<TrendImportBatch> batches, Map<Long, Map<String, TrendHashtagMetric>> metrics) {
    }

    LocalDateTime now() {
        return LocalDateTime.now(clock.withZone(ZoneId.systemDefault()));
    }

    public FashionHashtagCatalog catalog() {
        return catalog;
    }

    public TrendSignals.Thresholds thresholds() {
        return new TrendSignals.Thresholds(properties.getRisePercent(), properties.getDeclinePercent(),
                properties.getFastDeclinePercent(), properties.getStepDownPercent(), properties.getMinConsecutiveDeclines());
    }

    public String method() {
        return String.format(Locale.ROOT, METHOD, fmt(properties.getRisePercent()), fmt(properties.getDeclinePercent()),
                fmt(properties.getFastDeclinePercent()), properties.getMinConsecutiveDeclines());
    }

    private static String fmt(double value) {
        return value == Math.rint(value) ? String.valueOf((long) value) : String.valueOf(value);
    }

    private RegionData loadRegion(String region) {
        List<TrendImportBatch> batches = batchRepository.findByRegionOrderByCollectedAtAscIdAsc(region);
        Map<Long, Map<String, TrendHashtagMetric>> metrics = new HashMap<>();
        batches.forEach(b -> metrics.put(b.getId(), new HashMap<>()));
        if (!batches.isEmpty()) {
            for (TrendHashtagMetric m : metricRepository.findByBatch_IdIn(batches.stream().map(TrendImportBatch::getId).toList())) {
                metrics.get(m.getBatch().getId()).put(m.getHashtag(), m);
            }
        }
        return new RegionData(batches, metrics);
    }

    private boolean hasFashion(Map<String, TrendHashtagMetric> byTag) {
        return byTag.keySet().stream().anyMatch(tag -> catalog.get(tag) != null);
    }

    static SeriesKey keyOf(TrendImportBatch batch) {
        return new SeriesKey(batch.getSource(), batch.getRegion(), batch.getPeriodDays());
    }

    /** Latest batch (real or DEMO) that contains at least one catalog fashion hashtag. */
    private TrendImportBatch latestWithFashion(RegionData data, boolean demo) {
        TrendImportBatch found = null;
        for (TrendImportBatch batch : data.batches()) {
            if (Boolean.TRUE.equals(batch.getDemo()) == demo && hasFashion(data.metrics().get(batch.getId()))) {
                found = batch; // ascending order → keeps the latest
            }
        }
        return found;
    }

    public String normalizeRegion(String region) {
        String value = region == null || region.isBlank() ? properties.getRegion() : region.trim();
        if (!value.matches("^[A-Za-z]{2}$")) {
            throw new BusinessRuleException("region must be a 2-letter code");
        }
        return value.toUpperCase(Locale.ROOT);
    }

    public static Mode parseMode(String mode) {
        if (mode == null || mode.isBlank()) {
            return Mode.AUTO;
        }
        try {
            return Mode.valueOf(mode.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new BusinessRuleException("source must be AUTO, REAL or DEMO");
        }
    }

    /** Analyses the series chosen by mode. AUTO = real data when any exists (fresh or STALE), else DEMO. */
    public Analysis analyze(String region, Mode mode) {
        String chosenRegion = normalizeRegion(region);
        RegionData data = loadRegion(chosenRegion);
        TrendImportBatch latestReal = latestWithFashion(data, false);
        TrendImportBatch latestDemo = latestWithFashion(data, true);
        TrendImportBatch anchor = switch (mode) {
            case REAL -> latestReal;
            case DEMO -> latestDemo;
            case AUTO -> latestReal != null ? latestReal : latestDemo;
        };
        String realStatus = latestReal == null ? "MISSING" : isStale(latestReal) ? "STALE" : "REAL";
        TrendSyncRun lastRun = runRepository.findFirstByOrderByStartedAtDescIdDesc().orElse(null);
        if (anchor == null) {
            DataInfo info = new DataInfo("MISSING", null, false, chosenRegion, null, null, null, null,
                    lastRun == null ? null : lastRun.getFinishedAt(), lastRun == null ? null : lastRun.getStatus(), 0, null,
                    realStatus, null, "Chưa có dữ liệu hashtag thời trang. ADMIN cần import CSV/JSON từ TikTok Creative Center.");
            return new Analysis(null, List.of(), Map.of(), List.of(), info);
        }
        SeriesKey key = keyOf(anchor);
        // The series ends at the anchor: a newer non-fashion snapshot of the same series is still part of it.
        List<TrendImportBatch> batches = data.batches().stream().filter(b -> keyOf(b).equals(key)).toList();
        Map<Long, Map<String, TrendHashtagMetric>> metrics = new HashMap<>();
        batches.forEach(b -> metrics.put(b.getId(), data.metrics().get(b.getId())));
        TrendImportBatch latest = batches.get(batches.size() - 1);

        TrendSignals.Thresholds thresholds = thresholds();
        List<HashtagTrend> hashtags = new ArrayList<>();
        for (FashionHashtagCatalog.Entry entry : catalog.entries()) {
            boolean seen = batches.stream().anyMatch(b -> metrics.get(b.getId()).containsKey(entry.hashtag()));
            if (!seen) {
                continue;
            }
            List<Point> points = new ArrayList<>();
            List<HistoryPoint> history = new ArrayList<>();
            for (TrendImportBatch batch : batches) {
                TrendHashtagMetric m = metrics.get(batch.getId()).get(entry.hashtag());
                points.add(m == null
                        ? new Point(batch.getId(), batch.getCollectedAt(), false, null, null, null, null)
                        : new Point(batch.getId(), batch.getCollectedAt(), true, m.getRankPosition(), m.getViews(),
                                m.getPosts(), m.getPopularity()));
                history.add(new HistoryPoint(batch.getCollectedAt(), m != null, m == null ? null : m.getRankPosition(),
                        m == null ? null : m.getViews(), m == null ? null : m.getPosts()));
            }
            Signal signal = TrendSignals.evaluate(points, thresholds);
            TrendHashtagMetric current = metrics.get(latest.getId()).get(entry.hashtag());
            hashtags.add(new HashtagTrend(entry.hashtag(), entry.group(), entry.groupLabel(), entry.kind().name(),
                    signal.status().name(), signal.confidence().name(), signal.metric(), signal.changePercent(),
                    signal.postsChangePercent(), signal.declineStreak(),
                    current == null ? null : current.getRankPosition(), current == null ? null : current.getViews(),
                    current == null ? null : current.getPosts(), latest.getCollectedAt(), signal.previousAt(),
                    signal.notes(), entry.matchesProducts(), history));
        }
        hashtags.sort(Comparator
                .comparing((HashtagTrend h) -> "NOT_OBSERVED".equals(h.status()))
                .thenComparing(h -> h.views() == null ? -1L : h.views(), Comparator.reverseOrder())
                .thenComparing(h -> h.rank() == null ? Integer.MAX_VALUE : h.rank())
                .thenComparing(HashtagTrend::hashtag));

        boolean demo = Boolean.TRUE.equals(latest.getDemo());
        String status = demo ? "DEMO" : isStale(latest) ? "STALE" : "REAL";
        String message = switch (status) {
            case "DEMO" -> "Dữ liệu DEMO để kiểm thử — KHÔNG phải số liệu TikTok."
                    + ("MISSING".equals(realStatus) ? " Chưa có dữ liệu thật về hashtag thời trang." : "");
            case "STALE" -> "Dữ liệu thật đã cũ (quan sát lúc " + latest.getCollectedAt().toLocalDate()
                    + "). Cần import snapshot mới.";
            default -> "Cập nhật gần nhất theo snapshot của nguồn (không phải thời gian thực).";
        };
        DataInfo info = new DataInfo(status, latest.getSource(), demo, chosenRegion, latest.getPeriodDays(),
                latest.getSourceUrl(), latest.getCollectedAt(), latest.getCreatedAt(),
                lastRun == null ? null : lastRun.getFinishedAt(), lastRun == null ? null : lastRun.getStatus(),
                batches.size(), latest.getNote(), realStatus, latestReal == null ? null : latestReal.getCollectedAt(),
                message);
        return new Analysis(key, batches, metrics, List.copyOf(hashtags), info);
    }

    public boolean isStale(TrendImportBatch batch) {
        return Duration.between(batch.getCollectedAt(), now()).compareTo(properties.getStaleAfter()) > 0;
    }

    // ======================================================================================
    // Public reads
    // ======================================================================================

    public HashtagListResponse list(String region, String mode, String group, String kind, String status) {
        Analysis analysis = analyze(region, parseMode(mode));
        List<HashtagTrend> items = analysis.hashtags().stream()
                .filter(h -> group == null || group.isBlank() || h.group().equalsIgnoreCase(group.trim()))
                .filter(h -> kind == null || kind.isBlank() || h.kind().equalsIgnoreCase(kind.trim()))
                .filter(h -> matchesStatusFilter(h.status(), status))
                .map(TrendIntelService::withoutHistory)
                .limit(50)
                .toList();
        List<GroupInfo> groups = catalog.groups().stream()
                .map(g -> new GroupInfo(g.key(), g.label(), g.kind().name()))
                .toList();
        return new HashtagListResponse(analysis.data(), groups, items, method());
    }

    static boolean matchesStatusFilter(String status, String filter) {
        if (filter == null || filter.isBlank()) {
            return true;
        }
        return switch (filter.trim().toUpperCase(Locale.ROOT)) {
            case "RISING" -> "RISING".equals(status);
            case "FALLING", "DECLINING" -> "DECLINING".equals(status) || "FAST_DECLINING".equals(status);
            case "FAST_DECLINING" -> "FAST_DECLINING".equals(status);
            case "STABLE" -> "STABLE".equals(status);
            case "INSUFFICIENT_DATA" -> "INSUFFICIENT_DATA".equals(status);
            case "NOT_OBSERVED" -> "NOT_OBSERVED".equals(status);
            default -> throw new BusinessRuleException("Unknown status filter");
        };
    }

    private static HashtagTrend withoutHistory(HashtagTrend h) {
        return new HashtagTrend(h.hashtag(), h.group(), h.groupLabel(), h.kind(), h.status(), h.confidence(), h.metric(),
                h.changePercent(), h.postsChangePercent(), h.declineStreak(), h.rank(), h.views(), h.posts(),
                h.observedAt(), h.previousAt(), h.notes(), h.matchesProducts(), List.of());
    }

    public HashtagDetailResponse detail(String hashtag, String region, String mode) {
        String tag = TrendText.normalizeHashtag(hashtag);
        FashionHashtagCatalog.Entry entry = tag == null ? null : catalog.get(tag);
        if (entry == null) {
            throw new ResourceNotFoundException("Hashtag is not a tracked fashion hashtag");
        }
        Analysis analysis = analyze(region, parseMode(mode));
        HashtagTrend trend = analysis.find(tag);
        if (trend == null) {
            throw new ResourceNotFoundException("No data for this hashtag");
        }
        Catalog products = loadProducts();
        List<ProductMatch> matches = matchesFor(entry, products, true, SUGGESTIONS);
        return new HashtagDetailResponse(analysis.data(), trend, matches, method());
    }

    /** Home "Thời trang đang thịnh hành": rising or prominent stable hashtags, never fast-declining ones. */
    public FeaturedResponse featured(String region) {
        Analysis analysis = analyze(region, Mode.AUTO);
        Catalog products = loadProducts();
        Set<Long> fastDeclining = new HashSet<>();
        for (HashtagTrend h : analysis.hashtags()) {
            if ("FAST_DECLINING".equals(h.status()) || "DECLINING".equals(h.status())) {
                matchesFor(catalog.get(h.hashtag()), products, true, 100).forEach(m -> fastDeclining.add(m.product().id()));
            }
        }
        List<HashtagTrend> picks = analysis.hashtags().stream()
                .filter(h -> "RISING".equals(h.status()) || "STABLE".equals(h.status()))
                .filter(HashtagTrend::matchesProducts)
                .sorted(Comparator.comparing((HashtagTrend h) -> !"RISING".equals(h.status()))
                        .thenComparing(h -> h.views() == null ? -1L : h.views(), Comparator.reverseOrder()))
                .toList();
        List<FeaturedTrend> items = new ArrayList<>();
        Set<Long> used = new HashSet<>();
        for (HashtagTrend h : picks) {
            if (items.size() >= 4) {
                break;
            }
            List<ProductMatch> matches = matchesFor(catalog.get(h.hashtag()), products, true, 20).stream()
                    .filter(m -> !fastDeclining.contains(m.product().id()) && !used.contains(m.product().id()))
                    .limit(4)
                    .toList();
            if (!matches.isEmpty()) {
                matches.forEach(m -> used.add(m.product().id()));
                items.add(new FeaturedTrend(h.hashtag(), h.groupLabel(), h.status(), h.changePercent(), matches));
            }
        }
        return new FeaturedResponse(analysis.data(), items);
    }

    // ======================================================================================
    // Products & mappings
    // ======================================================================================

    /** Sellable products with their stock and ADMIN mapping decisions. */
    record Catalog(Map<Long, Product> byId, List<HashtagProductMatcher.Product> candidates, Map<Long, Integer> stock,
            Map<String, Set<Long>> confirmed, Map<String, Set<Long>> rejected) {
    }

    Catalog loadProducts() {
        Specification<Product> active = (root, query, cb) -> cb.equal(root.get("status"), ProductStatus.ACTIVE);
        Map<Long, Product> byId = new LinkedHashMap<>();
        List<HashtagProductMatcher.Product> candidates = new ArrayList<>();
        for (Product p : productRepository.findAll(active, PageRequest.of(0, MAX_PRODUCTS)).getContent()) {
            if (!CatalogAvailability.isPubliclyVisible(p)) {
                continue;
            }
            byId.put(p.getId(), p);
            candidates.add(toCandidate(p));
        }
        Map<Long, Integer> stock = stockOf(byId.keySet());
        Map<String, Set<Long>> confirmed = new HashMap<>();
        Map<String, Set<Long>> rejected = new HashMap<>();
        for (TrendProductMapping m : mappingRepository.findAll()) {
            ("CONFIRMED".equals(m.getStatus()) ? confirmed : rejected)
                    .computeIfAbsent(m.getHashtag(), k -> new HashSet<>()).add(m.getProductId());
        }
        return new Catalog(byId, candidates, stock, confirmed, rejected);
    }

    static HashtagProductMatcher.Product toCandidate(Product p) {
        String category = p.getCategory().getName()
                + (p.getCategory().getParentCategory() == null ? "" : " " + p.getCategory().getParentCategory().getName());
        return new HashtagProductMatcher.Product(p.getId(), p.getName(), category, p.getDescription(), p.getBrand().getName());
    }

    private Map<Long, Integer> stockOf(Set<Long> ids) {
        Map<Long, Integer> stock = new HashMap<>();
        if (ids.isEmpty()) {
            return stock;
        }
        for (Object[] row : dataRepository.activeStock(ids)) {
            stock.put((Long) row[0], row[1] == null ? 0 : ((Number) row[1]).intValue());
        }
        return stock;
    }

    List<ProductMatch> matchesFor(FashionHashtagCatalog.Entry entry, Catalog products, boolean inStockOnly, int limit) {
        if (entry == null) {
            return List.of();
        }
        Set<Long> confirmed = products.confirmed().getOrDefault(entry.hashtag(), Set.of());
        Set<Long> rejected = products.rejected().getOrDefault(entry.hashtag(), Set.of());
        List<HashtagProductMatcher.Product> pool = products.candidates().stream()
                .filter(c -> !inStockOnly || products.stock().getOrDefault(c.id(), 0) > 0)
                .toList();
        List<HashtagProductMatcher.Match> matches = HashtagProductMatcher.rank(entry, pool, confirmed, rejected, limit);
        if (matches.isEmpty()) {
            return List.of();
        }
        Map<Long, String> images = PrimaryImages.urlsByProductId(productImageRepository,
                matches.stream().map(HashtagProductMatcher.Match::productId).toList());
        return matches.stream()
                .map(m -> new ProductMatch(CatalogMapper.toProductCard(products.byId().get(m.productId()),
                        images.get(m.productId()), products.stock().getOrDefault(m.productId(), 0) > 0),
                        m.score(), m.strength().name(), m.reason()))
                .toList();
    }

    public MappingResponse mappings(String hashtag) {
        String tag = TrendText.normalizeHashtag(hashtag);
        FashionHashtagCatalog.Entry entry = tag == null ? null : catalog.get(tag);
        if (entry == null) {
            throw new ResourceNotFoundException("Hashtag is not a tracked fashion hashtag");
        }
        Catalog products = loadProducts();
        Map<Long, TrendProductMapping> decisions = new HashMap<>();
        List<MappingRow> rows = new ArrayList<>();
        for (TrendProductMapping m : mappingRepository.findAllByOrderByHashtagAscProductIdAsc()) {
            if (!m.getHashtag().equals(tag)) {
                continue;
            }
            decisions.put(m.getProductId(), m);
            Product p = productRepository.findById(m.getProductId()).orElse(null);
            rows.add(new MappingRow(m.getId(), m.getHashtag(), m.getProductId(), p == null ? "(đã xóa)" : p.getName(),
                    p == null ? null : p.getStatus().name(), m.getStatus(), m.getNote(), m.getUpdatedAt()));
        }
        // Score every sellable product without the ADMIN decisions so the auto-suggestion is visible.
        List<MappingCandidate> candidates = new ArrayList<>();
        for (HashtagProductMatcher.Product c : products.candidates()) {
            HashtagProductMatcher.Match auto = HashtagProductMatcher.match(entry, c, Set.of(), Set.of());
            TrendProductMapping decision = decisions.get(c.id());
            if (auto == null && decision == null) {
                continue;
            }
            candidates.add(new MappingCandidate(c.id(), c.name(), products.byId().get(c.id()).getStatus().name(),
                    products.stock().getOrDefault(c.id(), 0), auto == null ? null : auto.score(),
                    auto == null ? null : auto.strength().name(),
                    auto == null ? "Không khớp tự động — chỉ liên quan khi ADMIN xác nhận." : auto.reason(),
                    decision == null ? null : decision.getStatus(), decision == null ? null : decision.getId()));
        }
        candidates.sort(Comparator.comparing((MappingCandidate c) -> c.score() == null ? -1 : c.score(),
                Comparator.reverseOrder()).thenComparing(MappingCandidate::productId));
        return new MappingResponse(tag, entry.groupLabel(), entry.matchesProducts(), candidates, rows);
    }

    // ======================================================================================
    // Inventory risk + forecast (ADMIN)
    // ======================================================================================

    record Sales(int sold7, int sold14, int sold30, int[] daily) {
    }

    Map<Long, Sales> salesOf(Set<Long> ids) {
        LocalDateTime now = now();
        LocalDate today = now.toLocalDate();
        LocalDate first = today.minusDays(SALES_DAYS);
        Map<Long, int[]> daily = new HashMap<>();
        Map<Long, int[]> rolling = new HashMap<>();
        ids.forEach(id -> {
            daily.put(id, new int[SALES_DAYS]);
            rolling.put(id, new int[3]);
        });
        if (!ids.isEmpty()) {
            for (Object[] row : dataRepository.salesLines(ids, VALID_ORDER_STATUSES, first.atStartOfDay())) {
                Long productId = (Long) row[0];
                LocalDateTime at = (LocalDateTime) row[1];
                int qty = ((Number) row[2]).intValue();
                long ageDays = ChronoUnit.DAYS.between(first, at.toLocalDate());
                if (ageDays >= 0 && ageDays < SALES_DAYS) {
                    daily.get(productId)[(int) ageDays] += qty; // complete days only (today excluded)
                }
                long hoursAgo = ChronoUnit.HOURS.between(at, now);
                int[] r = rolling.get(productId);
                if (hoursAgo < 7 * 24) {
                    r[0] += qty;
                }
                if (hoursAgo < 14 * 24) {
                    r[1] += qty;
                }
                if (hoursAgo < 30 * 24) {
                    r[2] += qty;
                }
            }
        }
        Map<Long, Sales> result = new HashMap<>();
        ids.forEach(id -> result.put(id, new Sales(rolling.get(id)[0], rolling.get(id)[1], rolling.get(id)[2], daily.get(id))));
        return result;
    }

    public RiskResponse risks(String region, String mode) {
        Analysis analysis = analyze(region, parseMode(mode));
        List<HashtagTrend> declining = analysis.hashtags().stream()
                .filter(h -> "DECLINING".equals(h.status()) || "FAST_DECLINING".equals(h.status()))
                .toList();
        Catalog products = loadProducts();
        record Related(HashtagTrend trend, HashtagProductMatcher.Match match) {
        }
        Map<Long, List<Related>> byProduct = new TreeMap<>();
        for (HashtagTrend h : declining) {
            FashionHashtagCatalog.Entry entry = catalog.get(h.hashtag());
            Set<Long> confirmed = products.confirmed().getOrDefault(entry.hashtag(), Set.of());
            Set<Long> rejected = products.rejected().getOrDefault(entry.hashtag(), Set.of());
            List<HashtagProductMatcher.Product> inStock = products.candidates().stream()
                    .filter(c -> products.stock().getOrDefault(c.id(), 0) > 0)
                    .toList();
            for (HashtagProductMatcher.Match m : HashtagProductMatcher.rank(entry, inStock, confirmed, rejected, 500)) {
                byProduct.computeIfAbsent(m.productId(), k -> new ArrayList<>()).add(new Related(h, m));
            }
        }
        Map<Long, Sales> sales = salesOf(byProduct.keySet());
        Map<Long, String> images = byProduct.isEmpty() ? Map.of()
                : PrimaryImages.urlsByProductId(productImageRepository, byProduct.keySet());
        InventoryRisk.Settings settings = new InventoryRisk.Settings(properties.getSlowDaysOfInventory(),
                properties.getVerySlowDaysOfInventory(), properties.getMinHistoryDays(), properties.getMinUnitsForConfidence());
        SalesForecast.Settings forecastSettings = new SalesForecast.Settings(properties.getForecastWindowDays(),
                properties.getForecastMinUnits(), properties.getForecastMinSaleDays());
        LocalDateTime now = now();
        List<RiskRow> rows = new ArrayList<>();
        for (Map.Entry<Long, List<Related>> e : byProduct.entrySet()) {
            Product product = products.byId().get(e.getKey());
            Sales s = sales.get(e.getKey());
            int stock = products.stock().getOrDefault(e.getKey(), 0);
            int ageDays = (int) Math.max(0, ChronoUnit.DAYS.between(product.getCreatedAt(), now));
            Related best = null;
            InventoryRisk.Result bestRisk = null;
            for (Related r : e.getValue()) {
                InventoryRisk.Result risk = InventoryRisk.assess(new InventoryRisk.Input(
                        Status.valueOf(r.trend().status()), TrendSignals.Confidence.valueOf(r.trend().confidence()),
                        r.trend().changePercent(), r.match().strength(), stock, s.sold7(), s.sold14(), s.sold30(), ageDays),
                        settings);
                if (bestRisk == null || risk.score() > bestRisk.score()) {
                    best = r;
                    bestRisk = risk;
                }
            }
            Related chosen = Objects.requireNonNull(best);
            SalesForecast.Result f = SalesForecast.forecast(s.daily(), ageDays, forecastSettings);
            Forecast forecast = new Forecast(f.available(), f.reason(), f.ratePerDay(),
                    f.next7() == null ? null : f.next7().expected(), f.next7() == null ? null : f.next7().low(),
                    f.next7() == null ? null : f.next7().high(), f.next14() == null ? null : f.next14().expected(),
                    f.next14() == null ? null : f.next14().low(), f.next14() == null ? null : f.next14().high(),
                    f.confidence().name(), f.backtestErrorPercent(), f.notes(), SalesForecast.METHOD);
            List<String> others = e.getValue().stream().map(r -> r.trend().hashtag())
                    .filter(tag -> !tag.equals(chosen.trend().hashtag())).toList();
            rows.add(new RiskRow(product.getId(), product.getName(), product.getSlug(), images.get(product.getId()),
                    chosen.trend().hashtag(), chosen.trend().groupLabel(), chosen.trend().status(),
                    chosen.trend().confidence(), chosen.trend().changePercent(), chosen.trend().observedAt(),
                    chosen.trend().previousAt(), others, chosen.match().strength().name(), chosen.match().reason(), stock,
                    s.sold7(), s.sold14(), s.sold30(), bestRisk.velocityPerDay(), bestRisk.daysOfInventory(),
                    bestRisk.level().name(), bestRisk.confidence().name(), bestRisk.insufficientData(), bestRisk.score(),
                    bestRisk.reasons(), bestRisk.advice(), forecast));
        }
        rows.sort(Comparator.comparing((RiskRow r) -> InventoryRisk.Level.valueOf(r.level()), Comparator.reverseOrder())
                .thenComparing(RiskRow::score, Comparator.reverseOrder())
                .thenComparing(RiskRow::productId));
        return new RiskResponse(analysis.data(), rows, "Rủi ro = xu hướng liên quan giảm × độ khớp + số ngày tồn kho "
                + "(tồn ÷ tốc độ bán 30 ngày) + chậm lại 7 ngày. Chỉ tính đơn CONFIRMED/PROCESSING/SHIPPING/DELIVERED "
                + "(loại PENDING, CANCELLED, RETURNED). Hệ thống không tự đổi tồn kho, giá hay đơn hàng.");
    }

    /** Hashtags of the latest real snapshot that are not published (commercial or not in the fashion list). */
    public List<UnclassifiedHashtag> excludedInLatestReal(String region) {
        RegionData data = loadRegion(normalizeRegion(region));
        TrendImportBatch latestReal = null;
        for (TrendImportBatch b : data.batches()) {
            if (!Boolean.TRUE.equals(b.getDemo())) {
                latestReal = b;
            }
        }
        if (latestReal == null) {
            return List.of();
        }
        return data.metrics().get(latestReal.getId()).values().stream()
                .filter(m -> catalog.classify(m.getHashtag()) != FashionHashtagCatalog.Classification.FASHION)
                .sorted(Comparator.comparing(m -> m.getRankPosition() == null ? Integer.MAX_VALUE : m.getRankPosition()))
                .map(m -> new UnclassifiedHashtag(m.getHashtag(), catalog.classify(m.getHashtag()).name(), m.getViews(),
                        m.getRankPosition()))
                .toList();
    }

    // ======================================================================================
    // Weekly report content
    // ======================================================================================

    /** Content of the weekly report, from one series (REAL for the scheduled report, DEMO only when asked). */
    public Map<String, Object> weeklyContent(String region, Mode mode) {
        Analysis analysis = analyze(region, mode);
        RiskResponse risk = risks(region, mode.name());
        Map<String, Object> content = new LinkedHashMap<>();
        content.put("generatedAt", now());
        content.put("data", analysis.data());
        content.put("method", method());
        List<Map<String, Object>> rising = analysis.hashtags().stream()
                .filter(h -> "RISING".equals(h.status()))
                .sorted(Comparator.comparing(HashtagTrend::changePercent, Comparator.reverseOrder()))
                .limit(10).map(TrendIntelService::brief).toList();
        List<Map<String, Object>> falling = analysis.hashtags().stream()
                .filter(h -> "DECLINING".equals(h.status()) || "FAST_DECLINING".equals(h.status()))
                .sorted(Comparator.comparing(HashtagTrend::changePercent))
                .limit(10).map(TrendIntelService::brief).toList();
        content.put("topRising", rising);
        content.put("topFalling", falling);
        content.put("highRisk", risk.items().stream().filter(r -> "HIGH".equals(r.level())).limit(20)
                .map(TrendIntelService::riskBrief).toList());

        // Products selling with rising/stable trends (units in valid orders over 7 days).
        Catalog products = loadProducts();
        Map<Long, String> tagOf = new LinkedHashMap<>();
        for (HashtagTrend h : analysis.hashtags()) {
            if ("RISING".equals(h.status()) || "STABLE".equals(h.status())) {
                for (ProductMatch m : matchesFor(catalog.get(h.hashtag()), products, false, 50)) {
                    tagOf.putIfAbsent(m.product().id(), h.hashtag());
                }
            }
        }
        Map<Long, Sales> sales = salesOf(tagOf.keySet());
        content.put("trendSellers", tagOf.entrySet().stream()
                .filter(e -> sales.get(e.getKey()).sold7() > 0)
                .sorted(Comparator.comparing((Map.Entry<Long, String> e) -> sales.get(e.getKey()).sold7()).reversed())
                .limit(10)
                .map(e -> {
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("productId", e.getKey());
                    row.put("productName", products.byId().get(e.getKey()).getName());
                    row.put("hashtag", e.getValue());
                    row.put("sold7", sales.get(e.getKey()).sold7());
                    row.put("sold30", sales.get(e.getKey()).sold30());
                    return row;
                }).toList());

        // Product groups to review before restocking (MEDIUM/HIGH risk aggregated by hashtag group).
        Map<String, Map<String, Object>> groups = new LinkedHashMap<>();
        for (RiskRow r : risk.items()) {
            if ("LOW".equals(r.level())) {
                continue;
            }
            Map<String, Object> g = groups.computeIfAbsent(r.groupLabel(), k -> {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("group", k);
                m.put("products", 0);
                m.put("stock", 0);
                return m;
            });
            g.put("products", (Integer) g.get("products") + 1);
            g.put("stock", (Integer) g.get("stock") + r.stock());
        }
        content.put("reviewGroups", List.copyOf(groups.values()));

        Map<String, Long> hashtagConfidence = new TreeMap<>();
        analysis.hashtags().forEach(h -> hashtagConfidence.merge(h.confidence(), 1L, Long::sum));
        Map<String, Long> riskConfidence = new TreeMap<>();
        risk.items().forEach(r -> riskConfidence.merge(r.confidence(), 1L, Long::sum));
        Map<String, Object> confidence = new LinkedHashMap<>();
        confidence.put("hashtags", hashtagConfidence);
        confidence.put("risks", riskConfidence);
        content.put("confidence", confidence);

        Map<String, Object> missing = new LinkedHashMap<>();
        missing.put("catalogSize", catalog.size());
        missing.put("catalogWithData", analysis.hashtags().size());
        missing.put("hashtagsInsufficient", analysis.hashtags().stream()
                .filter(h -> "INSUFFICIENT_DATA".equals(h.status())).count());
        missing.put("hashtagsNotObserved", analysis.hashtags().stream()
                .filter(h -> "NOT_OBSERVED".equals(h.status())).count());
        missing.put("productsInsufficientHistory", risk.items().stream().filter(RiskRow::insufficientData).count());
        missing.put("forecastUnavailable", risk.items().stream().filter(r -> !r.forecast().available()).count());
        missing.put("apiNote", "Không có API TikTok chính thức cấp dữ liệu xu hướng hashtag cho shop; dữ liệu đến từ "
                + "file export TikTok Creative Center do ADMIN import.");
        content.put("missing", missing);
        return content;
    }

    private static Map<String, Object> brief(HashtagTrend h) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("hashtag", h.hashtag());
        m.put("group", h.groupLabel());
        m.put("status", h.status());
        m.put("changePercent", h.changePercent());
        m.put("metric", h.metric());
        m.put("confidence", h.confidence());
        m.put("views", h.views());
        m.put("posts", h.posts());
        m.put("observedAt", h.observedAt());
        return m;
    }

    private static Map<String, Object> riskBrief(RiskRow r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("productId", r.productId());
        m.put("productName", r.productName());
        m.put("hashtag", r.hashtag());
        m.put("trendChangePercent", r.trendChangePercent());
        m.put("stock", r.stock());
        m.put("sold30", r.sold30());
        m.put("daysOfInventory", r.daysOfInventory());
        m.put("level", r.level());
        m.put("confidence", r.confidence());
        m.put("advice", r.advice());
        return m;
    }
}
