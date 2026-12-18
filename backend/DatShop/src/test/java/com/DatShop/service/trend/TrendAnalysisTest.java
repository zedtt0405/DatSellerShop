package com.DatShop.service.trend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.DatShop.dto.trend.TrendDtos.BatchResponse;
import com.DatShop.dto.trend.TrendDtos.HashtagInput;
import com.DatShop.dto.trend.TrendDtos.ImportRequest;
import com.DatShop.dto.trend.TrendDtos.TopicRequest;
import com.DatShop.exception.BusinessRuleException;
import com.DatShop.exception.ConflictException;
import com.DatShop.model.TrendGarmentType;
import com.DatShop.model.TrendSource;
import com.DatShop.model.TrendTopic;
import com.DatShop.repository.TrendHashtagMetricRepository;
import com.DatShop.repository.TrendImportBatchRepository;
import com.DatShop.repository.TrendTopicRepository;
import com.DatShop.service.trend.TrendScoring.Basis;
import com.DatShop.service.trend.TrendScoring.Metric;
import com.DatShop.service.trend.TrendScoring.Momentum;
import com.DatShop.service.trend.TrendScoring.SnapshotContext;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

/** Pure tests for the rule-based trend analysis (no Spring, no database). */
class TrendAnalysisTest {

    // ---------- scoring ----------

    @Test
    void hashtagScoreUsesFirstAvailableMetric() {
        List<Metric> snapshot = List.of(
                new Metric("a", 1, 1_000_000L, null, 80),
                new Metric("b", 2, 10_000L, null, null),
                new Metric("c", 3, null, null, null),
                new Metric("d", 4, null, null, null),
                new Metric("e", null, 1_000L, null, null),
                new Metric("f", null, null, 50L, null));
        SnapshotContext ctx = SnapshotContext.of(snapshot);
        assertThat(ctx.rankedCount()).isEqualTo(4);
        assertThat(ctx.maxViews()).isEqualTo(1_000_000L);

        assertThat(TrendScoring.hashtagScore(snapshot.get(0), ctx)).isEqualTo(new TrendScoring.HashtagScore(80, Basis.POPULARITY));
        // rank 2 of 4 → 100*(4-2+1)/4 = 75
        assertThat(TrendScoring.hashtagScore(snapshot.get(1), ctx)).isEqualTo(new TrendScoring.HashtagScore(75, Basis.RANK));
        assertThat(TrendScoring.hashtagScore(snapshot.get(3), ctx).score()).isEqualTo(25);
        // views 1000 vs max 1e6 on log scale = ln(1001)/ln(1000001) ≈ 50.0
        assertThat(TrendScoring.hashtagScore(snapshot.get(4), ctx).basis()).isEqualTo(Basis.VIEWS);
        assertThat(TrendScoring.round1(TrendScoring.hashtagScore(snapshot.get(4), ctx).score())).isEqualTo(50.0);
        assertThat(TrendScoring.hashtagScore(snapshot.get(5), ctx)).isNull(); // posts only → no score
        assertThat(TrendScoring.hashtagScore(new Metric("x", null, null, null, 150), ctx).score()).isEqualTo(100);
    }

    @Test
    void topicScoreIsMeanOfScoredHashtagsAndNullWhenNone() {
        SnapshotContext ctx = new SnapshotContext(4, 0);
        assertThat(TrendScoring.topicScore(List.of(new Metric("a", null, null, null, 80),
                new Metric("b", 2, null, null, null)), ctx)).isEqualTo(77.5);
        assertThat(TrendScoring.topicScore(List.of(new Metric("a", null, null, 10L, null)), ctx)).isNull();
        assertThat(TrendScoring.topicScore(List.of(), ctx)).isNull();
    }

    @Test
    void momentumThresholdsAndNew() {
        assertThat(TrendScoring.momentum(60.0, null)).isEqualTo(Momentum.NEW);
        assertThat(TrendScoring.momentum(65.0, 60.0)).isEqualTo(Momentum.RISING);
        assertThat(TrendScoring.momentum(64.9, 60.0)).isEqualTo(Momentum.STABLE);
        assertThat(TrendScoring.momentum(55.1, 60.0)).isEqualTo(Momentum.STABLE);
        assertThat(TrendScoring.momentum(55.0, 60.0)).isEqualTo(Momentum.FALLING);
        assertThatThrownBy(() -> TrendScoring.momentum(null, 1.0)).isInstanceOf(IllegalArgumentException.class);
        assertThat(TrendScoring.sumOrNull(java.util.Arrays.asList(null, null))).isNull();
        assertThat(TrendScoring.sumOrNull(java.util.Arrays.asList(5L, null, 7L))).isEqualTo(12L);
    }

    // ---------- text + matching ----------

    @Test
    void textNormalization() {
        assertThat(TrendText.fold("Áo Khoác Đen  — Y2K!")).isEqualTo("ao khoac den y2k");
        assertThat(TrendText.normalizeHashtag("  ##OOTD")).isEqualTo("ootd");
        assertThat(TrendText.normalizeHashtag("thờitrang")).isEqualTo("thờitrang");
        assertThat(TrendText.normalizeHashtag("two words")).isNull();
        assertThat(TrendText.normalizeHashtag("bad-tag")).isNull();
        assertThat(TrendText.splitList(" a, b ,a,, c")).containsExactly("a", "b", "c");
        assertThat(TrendText.containsPhrase("ao thun oversize", "thun")).isTrue();
        assertThat(TrendText.containsPhrase("ao thunder", "thun")).isFalse();
    }

    @Test
    void productMatchingWeightsAndOrdering() {
        List<TrendProductMatcher.Candidate> products = List.of(
                new TrendProductMatcher.Candidate(1L, "Áo thun oversize đen", "Áo thun", "ao-thun", "Dat", false),
                new TrendProductMatcher.Candidate(2L, "Quần jean ống rộng", "Quần", "quan", "Dat", false),
                new TrendProductMatcher.Candidate(3L, "Áo sơ mi", "Áo thun", "ao-thun", "Oversize Lab", true),
                new TrendProductMatcher.Candidate(4L, "Mũ lưỡi trai", "Phụ kiện", "phu-kien", "Dat", true));
        List<TrendProductMatcher.Match> matches = TrendProductMatcher.rank(List.of("oversize", "Áo thun"), products, 8);
        // #1: name has both (3+3); #3: category "ao thun" (2) + brand "oversize" (1)
        assertThat(matches).extracting(TrendProductMatcher.Match::productId).containsExactly(1L, 3L);
        assertThat(matches.get(0).score()).isEqualTo(6);
        assertThat(matches.get(1).score()).isEqualTo(3);
        assertThat(matches.get(0).matchedKeywords()).containsExactly("oversize", "ao thun");
        assertThat(TrendProductMatcher.rank(List.of("vay"), products, 8)).isEmpty();
        assertThat(TrendProductMatcher.rank(List.of("ao thun"), products, 1)).hasSize(1);
    }

    // ---------- import validation ----------

    private final TrendImportBatchRepository batches = mock(TrendImportBatchRepository.class);
    private final TrendHashtagMetricRepository metrics = mock(TrendHashtagMetricRepository.class);
    private final TrendTopicRepository topics = mock(TrendTopicRepository.class);
    private final TrendImportService importer = new TrendImportService(batches, metrics, topics,
            Clock.fixed(Instant.parse("2026-11-26T03:00:00Z"), ZoneId.of("UTC")));

    private static ImportRequest request(TrendSource source, boolean demo, String url, LocalDateTime at, List<HashtagInput> rows) {
        return new ImportRequest(source, url, "vn", at, 7, demo, null, rows);
    }

    private static final LocalDateTime PAST = LocalDateTime.of(2026, 11, 20, 9, 0);

    @Test
    void importValidatesProvenanceAndRows() {
        List<HashtagInput> ok = List.of(new HashtagInput("#OOTD", 1, 10L, null, 90));
        assertThatThrownBy(() -> importer.importBatch(request(TrendSource.DEMO, false, null, PAST, ok)))
                .isInstanceOf(BusinessRuleException.class).hasMessageContaining("demo must be true");
        assertThatThrownBy(() -> importer.importBatch(request(TrendSource.MANUAL, true, null, PAST, ok)))
                .hasMessageContaining("demo must be true");
        assertThatThrownBy(() -> importer.importBatch(request(TrendSource.TIKTOK_CREATIVE_CENTER, false, null, PAST, ok)))
                .hasMessageContaining("sourceUrl is required");
        assertThatThrownBy(() -> importer.importBatch(request(TrendSource.MANUAL, false, "http://x.test/a", PAST, ok)))
                .hasMessageContaining("https");
        assertThatThrownBy(() -> importer.importBatch(request(TrendSource.MANUAL, false, null,
                LocalDateTime.of(2026, 12, 30, 0, 0), ok))).hasMessageContaining("future");
        assertThatThrownBy(() -> importer.importBatch(request(TrendSource.MANUAL, false, null, PAST,
                List.of(new HashtagInput("bad tag", 1, null, null, null))))).hasMessageContaining("Invalid hashtag");
        assertThatThrownBy(() -> importer.importBatch(request(TrendSource.MANUAL, false, null, PAST,
                List.of(new HashtagInput("ootd", 1, null, null, null), new HashtagInput("#OOTD", 2, null, null, null)))))
                .hasMessageContaining("Duplicate hashtag");
        assertThatThrownBy(() -> importer.importBatch(request(TrendSource.MANUAL, false, null, PAST,
                List.of(new HashtagInput("ootd", null, null, null, null))))).hasMessageContaining("no metrics");
        verify(batches, never()).save(any());

        when(batches.existsBySourceAndRegionAndCollectedAt(TrendSource.DEMO, "VN", PAST)).thenReturn(true);
        assertThatThrownBy(() -> importer.importBatch(request(TrendSource.DEMO, true, null, PAST, ok)))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void importStoresNormalizedRows() {
        BatchResponse saved = importer.importBatch(request(TrendSource.DEMO, true, null, PAST,
                List.of(new HashtagInput("#Y2K", 1, null, null, 70), new HashtagInput("streetwear", null, 5L, 2L, null))));
        assertThat(saved.region()).isEqualTo("VN");
        assertThat(saved.demo()).isTrue();
        assertThat(saved.recordCount()).isEqualTo(2);
        verify(metrics).saveAll(any());
    }

    @Test
    void csvParsing() {
        List<HashtagInput> rows = importer.parseCsv("""
                Rank,Hashtag,Views,Posts,Popularity,Industry
                1,#OOTD,"1,234,567",12.5K,95,Apparel
                2,y2kfashion,3.4M,,,Apparel
                """);
        assertThat(rows).containsExactly(
                new HashtagInput("#OOTD", 1, 1_234_567L, 12_500L, 95),
                new HashtagInput("y2kfashion", 2, 3_400_000L, null, null));
        assertThatThrownBy(() -> importer.parseCsv("rank,views\n1,2")).hasMessageContaining("'hashtag'");
        assertThatThrownBy(() -> importer.parseCsv("hashtag,views\nootd,abc")).hasMessageContaining("Line 2: invalid views");
        assertThatThrownBy(() -> importer.parseCsv("hashtag,popularity\nootd,150")).hasMessageContaining("0-100");
        assertThatThrownBy(() -> importer.parseCsv("hashtag\n")).hasMessageContaining("no data rows");
        assertThatThrownBy(() -> importer.parseCsv("  ")).hasMessageContaining("empty");
    }

    @Test
    void topicUpsertNormalizesAndValidates() {
        when(topics.findBySlug("y2k")).thenReturn(Optional.empty());
        var saved = importer.upsertTopics(List.of(new TopicRequest("y2k", "Y2K", TrendGarmentType.STYLE, null,
                List.of("#Y2K", "y2kfashion", "y2k"), List.of("Y2K", " baby tee "), null)));
        assertThat(saved.get(0).hashtags()).containsExactly("y2k", "y2kfashion");
        assertThat(saved.get(0).keywords()).containsExactly("y2k", "baby tee");
        assertThat(saved.get(0).active()).isTrue();
        verify(topics).save(any(TrendTopic.class));
        assertThatThrownBy(() -> importer.upsertTopics(List.of(new TopicRequest("x", "X", TrendGarmentType.TOPS, null,
                List.of("bad tag"), List.of("x"), true)))).hasMessageContaining("Invalid hashtag");
        assertThatThrownBy(() -> importer.upsertTopics(List.of(
                new TopicRequest("x", "X", TrendGarmentType.TOPS, null, List.of("a"), List.of("x"), true),
                new TopicRequest("x", "X", TrendGarmentType.TOPS, null, List.of("a"), List.of("x"), true))))
                .hasMessageContaining("Duplicate topic slug");
    }
}
