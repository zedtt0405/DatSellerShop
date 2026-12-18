package com.DatShop.service;

import com.DatShop.dto.trend.TrendDtos.DetailResponse;
import com.DatShop.dto.trend.TrendDtos.HashtagRow;
import com.DatShop.dto.trend.TrendDtos.HistoryPoint;
import com.DatShop.dto.trend.TrendDtos.ListResponse;
import com.DatShop.dto.trend.TrendDtos.ProductSuggestion;
import com.DatShop.dto.trend.TrendDtos.SourceInfo;
import com.DatShop.dto.trend.TrendDtos.TrendSummary;
import com.DatShop.exception.BusinessRuleException;
import com.DatShop.exception.ResourceNotFoundException;
import com.DatShop.mapper.CatalogMapper;
import com.DatShop.model.CatalogStatus;
import com.DatShop.model.Product;
import com.DatShop.model.ProductStatus;
import com.DatShop.model.TrendGarmentType;
import com.DatShop.model.TrendHashtagMetric;
import com.DatShop.model.TrendImportBatch;
import com.DatShop.model.TrendTopic;
import com.DatShop.repository.ProductImageRepository;
import com.DatShop.repository.ProductRepository;
import com.DatShop.repository.ProductVariantRepository;
import com.DatShop.repository.TrendHashtagMetricRepository;
import com.DatShop.repository.TrendImportBatchRepository;
import com.DatShop.repository.TrendTopicRepository;
import com.DatShop.service.trend.TrendProductMatcher;
import com.DatShop.service.trend.TrendScoring;
import com.DatShop.service.trend.TrendScoring.Metric;
import com.DatShop.service.trend.TrendScoring.SnapshotContext;
import com.DatShop.service.trend.TrendText;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Read side of trend analysis: scores, momentum and history from imported snapshots + product suggestions. */
@Service
@Transactional(readOnly = true)
public class TrendService {

    static final String METHOD = "Phân tích thống kê theo luật (không dùng mô hình AI): điểm hashtag = chỉ số "
            + "popularity của nguồn (0–100), nếu không có thì theo thứ hạng 100×(N−rank+1)/N, nếu không có thì theo "
            + "lượt xem thang log so với hashtag nhiều view nhất trong cùng snapshot. Điểm xu hướng = trung bình điểm các "
            + "hashtag của xu hướng. Tăng/giảm = chênh lệch với snapshot trước cùng nguồn và khu vực, ngưỡng ±5 điểm.";
    static final int MAX_SUGGESTIONS = 8;
    static final int MAX_CANDIDATES = 500;

    private final TrendTopicRepository topicRepository;
    private final TrendImportBatchRepository batchRepository;
    private final TrendHashtagMetricRepository metricRepository;
    private final ProductRepository productRepository;
    private final ProductImageRepository productImageRepository;
    private final ProductVariantRepository productVariantRepository;

    public TrendService(
            TrendTopicRepository topicRepository,
            TrendImportBatchRepository batchRepository,
            TrendHashtagMetricRepository metricRepository,
            ProductRepository productRepository,
            ProductImageRepository productImageRepository,
            ProductVariantRepository productVariantRepository) {
        this.topicRepository = topicRepository;
        this.batchRepository = batchRepository;
        this.metricRepository = metricRepository;
        this.productRepository = productRepository;
        this.productImageRepository = productImageRepository;
        this.productVariantRepository = productVariantRepository;
    }

    /** All snapshots of one region from the latest snapshot's source, oldest first, with metrics by hashtag. */
    private record Series(List<TrendImportBatch> batches, Map<Long, Map<String, Metric>> metrics,
            Map<Long, SnapshotContext> contexts, int snapshotCount) {

        TrendImportBatch latest() {
            return batches.get(batches.size() - 1);
        }
    }

    private record Evaluated(TrendTopic topic, TrendSummary summary, List<HistoryPoint> history) {
    }

    public ListResponse list(String region, String q, String type, String momentum) {
        List<String> regions = regions();
        String chosen = chooseRegion(region, regions);
        if (chosen == null) {
            return new ListResponse(null, regions, List.of(), METHOD);
        }
        Series series = loadSeries(chosen);
        if (series == null) {
            return new ListResponse(null, regions, List.of(), METHOD);
        }
        TrendGarmentType garmentType = parseType(type);
        String momentumFilter = momentum == null || momentum.isBlank() ? null : momentum.trim().toUpperCase(Locale.ROOT);
        String query = TrendText.fold(q);
        List<TrendSummary> items = topicRepository.findByActiveTrueOrderByNameAsc().stream()
                .filter(topic -> garmentType == null || topic.getGarmentType() == garmentType)
                .filter(topic -> query.isEmpty() || matchesQuery(topic, query))
                .map(topic -> evaluate(topic, series))
                .filter(Objects::nonNull)
                .map(Evaluated::summary)
                .filter(summary -> momentumFilter == null || summary.momentum().equals(momentumFilter))
                .sorted(Comparator.comparingDouble(TrendSummary::score).reversed().thenComparing(TrendSummary::name))
                .toList();
        return new ListResponse(sourceInfo(series), regions, items, METHOD);
    }

    public DetailResponse detail(String slug, String region, LocalDate from, LocalDate to) {
        if (from != null && to != null && from.isAfter(to)) {
            throw new BusinessRuleException("from must not be after to");
        }
        TrendTopic topic = topicRepository.findBySlug(slug)
                .filter(t -> Boolean.TRUE.equals(t.getActive()))
                .orElseThrow(() -> new ResourceNotFoundException("Trend not found"));
        String chosen = chooseRegion(region, regions());
        Series series = chosen == null ? null : loadSeries(chosen);
        Evaluated evaluated = series == null ? null : evaluate(topic, series);
        if (evaluated == null) {
            throw new ResourceNotFoundException("No data for this trend in the latest snapshot");
        }
        List<HistoryPoint> history = evaluated.history().stream()
                .filter(point -> from == null || !point.collectedAt().toLocalDate().isBefore(from))
                .filter(point -> to == null || !point.collectedAt().toLocalDate().isAfter(to))
                .toList();
        TrendImportBatch latest = series.latest();
        SnapshotContext context = series.contexts().get(latest.getId());
        Map<String, Metric> latestMetrics = series.metrics().get(latest.getId());
        List<HashtagRow> rows = new ArrayList<>();
        for (String tag : TrendText.splitList(topic.getHashtags())) {
            Metric metric = latestMetrics.get(tag);
            if (metric == null) {
                rows.add(new HashtagRow(tag, null, null, null, null, null, null));
                continue;
            }
            TrendScoring.HashtagScore score = TrendScoring.hashtagScore(metric, context);
            rows.add(new HashtagRow(tag, metric.rank(), metric.views(), metric.posts(), metric.popularity(),
                    score == null ? null : TrendScoring.round1(score.score()),
                    score == null ? null : score.basis().name()));
        }
        List<String> keywords = TrendText.splitList(topic.getKeywords());
        return new DetailResponse(evaluated.summary(), sourceInfo(series), rows, history, suggest(keywords), keywords, METHOD);
    }

    // ---------- internals ----------

    private List<String> regions() {
        List<String> ordered = new ArrayList<>();
        for (TrendImportBatch batch : batchRepository.findAllByOrderByCollectedAtDescIdDesc()) {
            if (!ordered.contains(batch.getRegion())) {
                ordered.add(batch.getRegion());
            }
        }
        return ordered;
    }

    private static String chooseRegion(String requested, List<String> regions) {
        if (requested != null && !requested.isBlank()) {
            String upper = requested.trim().toUpperCase(Locale.ROOT);
            if (!upper.matches("^[A-Z]{2}$")) {
                throw new BusinessRuleException("region must be a 2-letter code");
            }
            return regions.contains(upper) ? upper : null;
        }
        return regions.isEmpty() ? null : regions.get(0); // region of the most recent snapshot
    }

    private Series loadSeries(String region) {
        List<TrendImportBatch> all = batchRepository.findByRegionOrderByCollectedAtAscIdAsc(region);
        if (all.isEmpty()) {
            return null;
        }
        TrendImportBatch latest = all.get(all.size() - 1);
        // Only compare like with like: same source as the latest snapshot.
        List<TrendImportBatch> batches = all.stream().filter(b -> b.getSource() == latest.getSource()).toList();
        Map<Long, Map<String, Metric>> metrics = new HashMap<>();
        batches.forEach(b -> metrics.put(b.getId(), new HashMap<>()));
        for (TrendHashtagMetric m : metricRepository.findByBatch_IdIn(batches.stream().map(TrendImportBatch::getId).toList())) {
            metrics.get(m.getBatch().getId()).put(m.getHashtag(),
                    new Metric(m.getHashtag(), m.getRankPosition(), m.getViews(), m.getPosts(), m.getPopularity()));
        }
        Map<Long, SnapshotContext> contexts = new HashMap<>();
        metrics.forEach((id, byTag) -> contexts.put(id, SnapshotContext.of(byTag.values())));
        return new Series(batches, metrics, contexts, batches.size());
    }

    private static Evaluated evaluate(TrendTopic topic, Series series) {
        List<String> tags = TrendText.splitList(topic.getHashtags());
        List<HistoryPoint> history = new ArrayList<>();
        Double latestScore = null;
        Double previousScore = null;
        int withData = 0;
        Long views = null;
        Long posts = null;
        for (TrendImportBatch batch : series.batches()) {
            Map<String, Metric> byTag = series.metrics().get(batch.getId());
            List<Metric> present = tags.stream().map(byTag::get).filter(Objects::nonNull).toList();
            Double score = TrendScoring.topicScore(present, series.contexts().get(batch.getId()));
            boolean isLatest = batch == series.latest();
            if (score != null) {
                Long v = TrendScoring.sumOrNull(present.stream().map(Metric::views).toList());
                Long p = TrendScoring.sumOrNull(present.stream().map(Metric::posts).toList());
                history.add(new HistoryPoint(batch.getCollectedAt(), score, v, p));
                if (isLatest) {
                    latestScore = score;
                    withData = present.size();
                    views = v;
                    posts = p;
                } else {
                    previousScore = score; // keeps the most recent earlier score
                }
            }
        }
        if (latestScore == null) {
            return null; // not present in the latest snapshot → not shown as a current trend
        }
        TrendScoring.Momentum momentum = TrendScoring.momentum(latestScore, previousScore);
        Double delta = previousScore == null ? null : TrendScoring.round1(latestScore - previousScore);
        TrendSummary summary = new TrendSummary(topic.getSlug(), topic.getName(), topic.getGarmentType(),
                topic.getDescription(), latestScore, previousScore, delta, momentum.name(), tags, withData, views, posts);
        return new Evaluated(topic, summary, history);
    }

    private static boolean matchesQuery(TrendTopic topic, String foldedQuery) {
        String haystack = TrendText.fold(topic.getName() + " " + topic.getSlug() + " " + topic.getHashtags().replace(',', ' ')
                + " " + topic.getKeywords().replace(',', ' '));
        return haystack.contains(foldedQuery);
    }

    private static TrendGarmentType parseType(String type) {
        if (type == null || type.isBlank()) {
            return null;
        }
        try {
            return TrendGarmentType.valueOf(type.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new BusinessRuleException("Unknown garment type");
        }
    }

    private static SourceInfo sourceInfo(Series series) {
        TrendImportBatch latest = series.latest();
        return new SourceInfo(latest.getSource(), Boolean.TRUE.equals(latest.getDemo()), latest.getRegion(),
                latest.getCollectedAt(), latest.getCreatedAt(), latest.getSourceUrl(), latest.getPeriodDays(),
                latest.getNote(), series.snapshotCount());
    }

    private List<ProductSuggestion> suggest(List<String> keywords) {
        Specification<Product> sellable = (root, query, cb) -> cb.and(
                cb.equal(root.get("status"), ProductStatus.ACTIVE),
                cb.equal(root.get("category").get("status"), CatalogStatus.ACTIVE),
                cb.equal(root.get("brand").get("status"), CatalogStatus.ACTIVE));
        List<Product> products = productRepository.findAll(sellable, PageRequest.of(0, MAX_CANDIDATES)).getContent();
        Map<Long, Product> byId = new LinkedHashMap<>();
        List<TrendProductMatcher.Candidate> candidates = new ArrayList<>();
        for (Product product : products) {
            if (!CatalogAvailability.isPubliclyVisible(product)) {
                continue;
            }
            byId.put(product.getId(), product);
            candidates.add(new TrendProductMatcher.Candidate(product.getId(), product.getName(),
                    product.getCategory().getName(), product.getCategory().getSlug(), product.getBrand().getName(),
                    Boolean.TRUE.equals(product.getFeatured())));
        }
        List<TrendProductMatcher.Match> matches = TrendProductMatcher.rank(keywords, candidates, MAX_SUGGESTIONS);
        if (matches.isEmpty()) {
            return List.of();
        }
        List<Long> ids = matches.stream().map(TrendProductMatcher.Match::productId).toList();
        Map<Long, String> images = PrimaryImages.urlsByProductId(productImageRepository, ids);
        Set<Long> inStock = new HashSet<>(productVariantRepository.findInStockProductIds(ids));
        return matches.stream()
                .map(match -> new ProductSuggestion(
                        CatalogMapper.toProductCard(byId.get(match.productId()), images.get(match.productId()),
                                inStock.contains(match.productId())),
                        match.score(),
                        match.matchedKeywords()))
                .toList();
    }
}
