package com.DatShop.service.trend;

import com.DatShop.dto.trend.TrendDtos.BatchResponse;
import com.DatShop.dto.trend.TrendDtos.HashtagInput;
import com.DatShop.dto.trend.TrendDtos.ImportRequest;
import com.DatShop.dto.trend.TrendDtos.TopicRequest;
import com.DatShop.dto.trend.TrendDtos.TopicResponse;
import com.DatShop.exception.BusinessRuleException;
import com.DatShop.exception.ConflictException;
import com.DatShop.exception.ResourceNotFoundException;
import com.DatShop.model.TrendHashtagMetric;
import com.DatShop.model.TrendImportBatch;
import com.DatShop.model.TrendSource;
import com.DatShop.model.TrendTopic;
import com.DatShop.repository.TrendHashtagMetricRepository;
import com.DatShop.repository.TrendImportBatchRepository;
import com.DatShop.repository.TrendTopicRepository;
import java.math.BigDecimal;
import java.net.URI;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Writes trend data: snapshot imports (JSON or CSV) and the shop's topic definitions. ADMIN-only callers. */
@Service
public class TrendImportService {

    static final int MAX_ROWS = 1000;

    private final TrendImportBatchRepository batchRepository;
    private final TrendHashtagMetricRepository metricRepository;
    private final TrendTopicRepository topicRepository;
    private final Clock clock;

    public TrendImportService(
            TrendImportBatchRepository batchRepository,
            TrendHashtagMetricRepository metricRepository,
            TrendTopicRepository topicRepository,
            Clock clock) {
        this.batchRepository = batchRepository;
        this.metricRepository = metricRepository;
        this.topicRepository = topicRepository;
        this.clock = clock;
    }

    @Transactional
    public BatchResponse importBatch(ImportRequest request) {
        validateProvenance(request);
        String region = request.region().toUpperCase(Locale.ROOT);
        if (batchRepository.existsBySourceAndRegionAndCollectedAt(request.source(), region, request.collectedAt())) {
            throw new ConflictException("A snapshot from this source, region and collection time already exists");
        }
        List<TrendHashtagMetric> metrics = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (HashtagInput row : request.hashtags()) {
            String tag = TrendText.normalizeHashtag(row.hashtag());
            if (tag == null) {
                throw new BusinessRuleException("Invalid hashtag: " + abbreviate(row.hashtag()));
            }
            if (!seen.add(tag)) {
                throw new BusinessRuleException("Duplicate hashtag: " + tag);
            }
            if (row.rank() == null && row.views() == null && row.posts() == null && row.popularity() == null) {
                throw new BusinessRuleException("Hashtag has no metrics: " + tag);
            }
            TrendHashtagMetric metric = new TrendHashtagMetric();
            metric.setHashtag(tag);
            metric.setRankPosition(row.rank());
            metric.setViews(row.views());
            metric.setPosts(row.posts());
            metric.setPopularity(row.popularity());
            metrics.add(metric);
        }
        TrendImportBatch batch = new TrendImportBatch();
        batch.setSource(request.source());
        batch.setSourceUrl(blankToNull(request.sourceUrl()));
        batch.setRegion(region);
        batch.setCollectedAt(request.collectedAt());
        batch.setPeriodDays(request.periodDays());
        batch.setDemo(request.demo());
        batch.setNote(blankToNull(request.note()));
        batch.setRecordCount(metrics.size());
        batchRepository.save(batch);
        metrics.forEach(metric -> metric.setBatch(batch));
        metricRepository.saveAll(metrics);
        return toBatch(batch);
    }

    void validateProvenance(ImportRequest request) {
        boolean demoSource = request.source() == TrendSource.DEMO;
        if (demoSource != Boolean.TRUE.equals(request.demo())) {
            throw new BusinessRuleException("demo must be true exactly when source is DEMO");
        }
        // collectedAt is a local wall-clock time like every other LocalDateTime column (created_at uses the
        // system zone); the shared Clock bean is UTC, so compare in the system zone.
        if (request.collectedAt().isAfter(LocalDateTime.now(clock.withZone(ZoneId.systemDefault())).plusMinutes(10))) {
            throw new BusinessRuleException("collectedAt must not be in the future");
        }
        String url = blankToNull(request.sourceUrl());
        if (url != null) {
            URI uri;
            try {
                uri = URI.create(url);
            } catch (IllegalArgumentException ex) {
                throw new BusinessRuleException("sourceUrl is invalid");
            }
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null) {
                throw new BusinessRuleException("sourceUrl must be an https URL");
            }
        } else if (request.source() == TrendSource.TIKTOK_CREATIVE_CENTER) {
            throw new BusinessRuleException("sourceUrl is required for TikTok Creative Center imports");
        }
    }

    /**
     * CSV with a header row. Required column: hashtag. Optional: rank, views, posts, popularity (case-insensitive,
     * other columns ignored). Counts accept "1,234", "1.2K", "3.4M", "1B". Empty cells mean "not provided".
     */
    public List<HashtagInput> parseCsv(String csv) {
        if (csv == null || csv.isBlank()) {
            throw new BusinessRuleException("CSV is empty");
        }
        List<String> lines = csv.lines().map(String::strip).filter(line -> !line.isEmpty()).toList();
        List<String> header = splitCsvLine(lines.get(0)).stream()
                .map(cell -> cell.toLowerCase(Locale.ROOT).strip())
                .toList();
        int hashtagCol = header.indexOf("hashtag");
        if (hashtagCol < 0) {
            throw new BusinessRuleException("CSV header must contain a 'hashtag' column");
        }
        Map<String, Integer> cols = Map.of(
                "rank", header.indexOf("rank"),
                "views", header.indexOf("views"),
                "posts", header.indexOf("posts"),
                "popularity", header.indexOf("popularity"));
        if (lines.size() - 1 > MAX_ROWS) {
            throw new BusinessRuleException("CSV has more than " + MAX_ROWS + " rows");
        }
        List<HashtagInput> rows = new ArrayList<>();
        for (int i = 1; i < lines.size(); i++) {
            List<String> cells = splitCsvLine(lines.get(i));
            int lineNo = i + 1;
            String tag = cell(cells, hashtagCol);
            if (tag == null) {
                throw new BusinessRuleException("Line " + lineNo + ": hashtag is missing");
            }
            Long rank = parseCount(cell(cells, cols.get("rank")), lineNo, "rank");
            Long popularity = parseCount(cell(cells, cols.get("popularity")), lineNo, "popularity");
            if (popularity != null && popularity > 100) {
                throw new BusinessRuleException("Line " + lineNo + ": popularity must be 0-100");
            }
            if (rank != null && rank < 1) {
                throw new BusinessRuleException("Line " + lineNo + ": rank must be >= 1");
            }
            rows.add(new HashtagInput(
                    tag,
                    rank == null ? null : Math.toIntExact(rank),
                    parseCount(cell(cells, cols.get("views")), lineNo, "views"),
                    parseCount(cell(cells, cols.get("posts")), lineNo, "posts"),
                    popularity == null ? null : Math.toIntExact(popularity)));
        }
        if (rows.isEmpty()) {
            throw new BusinessRuleException("CSV has no data rows");
        }
        return rows;
    }

    static Long parseCount(String raw, int lineNo, String column) {
        if (raw == null) {
            return null;
        }
        String value = raw.replace(",", "").replace(" ", "").toUpperCase(Locale.ROOT);
        long multiplier = 1;
        if (value.endsWith("K")) {
            multiplier = 1_000L;
        } else if (value.endsWith("M")) {
            multiplier = 1_000_000L;
        } else if (value.endsWith("B")) {
            multiplier = 1_000_000_000L;
        }
        if (multiplier > 1) {
            value = value.substring(0, value.length() - 1);
        }
        try {
            BigDecimal number = new BigDecimal(value).multiply(BigDecimal.valueOf(multiplier));
            if (number.signum() < 0) {
                throw new NumberFormatException();
            }
            return number.longValueExact();
        } catch (NumberFormatException | ArithmeticException ex) {
            throw new BusinessRuleException("Line " + lineNo + ": invalid " + column + " value");
        }
    }

    private static String cell(List<String> cells, Integer index) {
        if (index == null || index < 0 || index >= cells.size()) {
            return null;
        }
        String value = cells.get(index).strip();
        return value.isEmpty() ? null : value;
    }

    /** Minimal RFC-4180 line split: commas, double-quoted cells with "" escapes. */
    static List<String> splitCsvLine(String line) {
        List<String> cells = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        boolean quoted = false;
        for (int i = 0; i < line.length(); i++) {
            char c = line.charAt(i);
            if (quoted) {
                if (c == '"' && i + 1 < line.length() && line.charAt(i + 1) == '"') {
                    current.append('"');
                    i++;
                } else if (c == '"') {
                    quoted = false;
                } else {
                    current.append(c);
                }
            } else if (c == '"') {
                quoted = true;
            } else if (c == ',') {
                cells.add(current.toString());
                current.setLength(0);
            } else {
                current.append(c);
            }
        }
        cells.add(current.toString());
        return cells;
    }

    @Transactional
    public List<TopicResponse> upsertTopics(List<TopicRequest> requests) {
        Set<String> slugs = new HashSet<>();
        List<TopicResponse> saved = new ArrayList<>();
        for (TopicRequest request : requests) {
            if (!slugs.add(request.slug())) {
                throw new BusinessRuleException("Duplicate topic slug: " + request.slug());
            }
            LinkedHashSet<String> tags = new LinkedHashSet<>();
            for (String raw : request.hashtags()) {
                String tag = TrendText.normalizeHashtag(raw);
                if (tag == null) {
                    throw new BusinessRuleException("Invalid hashtag in topic " + request.slug() + ": " + abbreviate(raw));
                }
                tags.add(tag);
            }
            LinkedHashSet<String> keywords = new LinkedHashSet<>();
            for (String raw : request.keywords()) {
                String keyword = raw.strip().toLowerCase(Locale.ROOT);
                if (keyword.isEmpty() || keyword.length() > 60 || keyword.contains(",") || TrendText.fold(keyword).isEmpty()) {
                    throw new BusinessRuleException("Invalid keyword in topic " + request.slug());
                }
                keywords.add(keyword);
            }
            String hashtagText = String.join(",", tags);
            String keywordText = String.join(",", keywords);
            if (hashtagText.length() > 1000 || keywordText.length() > 1000) {
                throw new BusinessRuleException("Topic " + request.slug() + " has too many hashtags or keywords");
            }
            TrendTopic topic = topicRepository.findBySlug(request.slug()).orElseGet(TrendTopic::new);
            topic.setSlug(request.slug());
            topic.setName(request.name().strip());
            topic.setGarmentType(request.garmentType());
            topic.setDescription(blankToNull(request.description()));
            topic.setHashtags(hashtagText);
            topic.setKeywords(keywordText);
            topic.setActive(request.active() == null || request.active());
            topicRepository.save(topic);
            saved.add(toTopic(topic));
        }
        return saved;
    }

    @Transactional(readOnly = true)
    public List<TopicResponse> listTopics() {
        return topicRepository.findAll().stream()
                .sorted((a, b) -> a.getSlug().compareTo(b.getSlug()))
                .map(TrendImportService::toTopic)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<BatchResponse> listBatches() {
        return batchRepository.findAllByOrderByCollectedAtDescIdDesc().stream().map(TrendImportService::toBatch).toList();
    }

    @Transactional
    public void deleteBatch(Long id) {
        TrendImportBatch batch = batchRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Trend snapshot not found"));
        metricRepository.deleteAll(metricRepository.findByBatch_IdIn(List.of(batch.getId())));
        batchRepository.delete(batch);
    }

    static TopicResponse toTopic(TrendTopic topic) {
        return new TopicResponse(topic.getId(), topic.getSlug(), topic.getName(), topic.getGarmentType(),
                topic.getDescription(), TrendText.splitList(topic.getHashtags()), TrendText.splitList(topic.getKeywords()),
                Boolean.TRUE.equals(topic.getActive()));
    }

    static BatchResponse toBatch(TrendImportBatch batch) {
        return new BatchResponse(batch.getId(), batch.getSource(), batch.getSourceUrl(), batch.getRegion(),
                batch.getCollectedAt(), batch.getPeriodDays(), Boolean.TRUE.equals(batch.getDemo()),
                batch.getRecordCount() == null ? 0 : batch.getRecordCount(), batch.getNote(), batch.getCreatedAt());
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    private static String abbreviate(String value) {
        if (value == null) {
            return "null";
        }
        return value.length() > 40 ? value.substring(0, 40) + "…" : value;
    }
}
