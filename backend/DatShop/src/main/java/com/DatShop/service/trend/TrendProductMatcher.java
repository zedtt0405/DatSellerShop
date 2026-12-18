package com.DatShop.service.trend;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * Keyword matching between a trend and catalog products (rules, not AI).
 *
 * <p>Each trend keyword is folded (lowercase, no accents) and looked up as a whole word/phrase in the product's
 * folded fields. A keyword counts once, with the weight of the best field it hits:
 * product name = 3, category name or slug = 2, brand name = 1. Products with total 0 are not suggested.
 * Ties: higher score, then featured, then name.
 */
public final class TrendProductMatcher {

    public static final int NAME_WEIGHT = 3;
    public static final int CATEGORY_WEIGHT = 2;
    public static final int BRAND_WEIGHT = 1;

    public record Candidate(Long id, String name, String categoryName, String categorySlug, String brandName,
            boolean featured) {
    }

    public record Match(Long productId, int score, List<String> matchedKeywords) {
    }

    private TrendProductMatcher() {
    }

    public static List<Match> rank(List<String> keywords, List<Candidate> candidates, int limit) {
        List<String> folded = keywords.stream().map(TrendText::fold).filter(k -> !k.isEmpty()).distinct().toList();
        List<Scored> scored = new ArrayList<>();
        for (Candidate candidate : candidates) {
            String name = TrendText.fold(candidate.name());
            String category = TrendText.fold(candidate.categoryName()) + " " + TrendText.fold(candidate.categorySlug());
            String brand = TrendText.fold(candidate.brandName());
            int score = 0;
            List<String> hits = new ArrayList<>();
            for (String keyword : folded) {
                int weight = TrendText.containsPhrase(name, keyword) ? NAME_WEIGHT
                        : TrendText.containsPhrase(category.trim(), keyword) ? CATEGORY_WEIGHT
                        : TrendText.containsPhrase(brand, keyword) ? BRAND_WEIGHT
                        : 0;
                if (weight > 0) {
                    score += weight;
                    hits.add(keyword);
                }
            }
            if (score > 0) {
                scored.add(new Scored(candidate, new Match(candidate.id(), score, List.copyOf(hits))));
            }
        }
        return scored.stream()
                .sorted(Comparator.comparingInt((Scored s) -> s.match().score()).reversed()
                        .thenComparing(s -> !s.candidate().featured())
                        .thenComparing(s -> s.candidate().name() == null ? "" : s.candidate().name()))
                .limit(Math.max(0, limit))
                .map(Scored::match)
                .toList();
    }

    private record Scored(Candidate candidate, Match match) {
    }
}
