package com.DatShop.service.trend;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Content-based relation between a fashion hashtag and catalog products (rules, not AI).
 *
 * <ol>
 *   <li>Filter first: a product is related only if it contains at least one of the hashtag's {@code required} terms
 *       (name, category, description or brand) — or an ADMIN confirmed the mapping. ADMIN-rejected pairs never match.
 *       Generic hashtags with no required terms relate to nothing; a style is never guessed from missing data.</li>
 *   <li>Score: each required/extra term counts once with the weight of the best field it hits
 *       (name 3, category 2, description 1, brand 1); ADMIN-confirmed +5.</li>
 *   <li>Each match carries a human-readable reason.</li>
 * </ol>
 * ASCII terms are compared on folded text (no accents); terms with Vietnamese accents are compared
 * accent-sensitively so "đầm" (dress) does not match "đậm" (dark).
 */
public final class HashtagProductMatcher {

    public static final int NAME = 3;
    public static final int CATEGORY = 2;
    public static final int DESCRIPTION = 1;
    public static final int BRAND = 1;
    public static final int CONFIRMED_BONUS = 5;

    private static final Pattern NON_WORD = Pattern.compile("[^\\p{L}\\p{N}]+");

    public record Product(Long id, String name, String category, String description, String brand) {
    }

    public enum Strength { STRONG, WEAK, CONFIRMED }

    public record Match(Long productId, int score, Strength strength, List<String> matchedTerms, String reason) {
    }

    private HashtagProductMatcher() {
    }

    public static Match match(FashionHashtagCatalog.Entry entry, Product product, Set<Long> confirmed, Set<Long> rejected) {
        if (rejected.contains(product.id())) {
            return null;
        }
        boolean isConfirmed = confirmed.contains(product.id());
        Fields fields = Fields.of(product);
        int score = 0;
        boolean requiredHit = false;
        boolean nameOrCategoryHit = false;
        List<String> hits = new ArrayList<>();
        List<String> where = new ArrayList<>();
        for (String term : entry.required()) {
            int weight = fields.weight(term);
            if (weight > 0) {
                requiredHit = true;
                nameOrCategoryHit |= weight >= CATEGORY;
                score += weight;
                hits.add(term);
                where.add("'" + term + "' ở " + fields.place(term));
            }
        }
        if (!requiredHit && !isConfirmed) {
            return null; // filtered out before scoring
        }
        for (String term : entry.terms()) {
            if (hits.contains(term)) {
                continue;
            }
            int weight = fields.weight(term);
            if (weight > 0) {
                score += weight;
                hits.add(term);
                where.add("'" + term + "' ở " + fields.place(term));
            }
        }
        if (isConfirmed) {
            score += CONFIRMED_BONUS;
        }
        Strength strength = isConfirmed ? Strength.CONFIRMED : nameOrCategoryHit ? Strength.STRONG : Strength.WEAK;
        String reason = (isConfirmed ? "ADMIN đã xác nhận liên quan #" + entry.hashtag() + (where.isEmpty() ? "" : "; ") : "")
                + (where.isEmpty() ? "" : "Khớp " + String.join(", ", where))
                + " (nhóm " + entry.groupLabel() + ")";
        return new Match(product.id(), score, strength, List.copyOf(hits), reason);
    }

    public static List<Match> rank(FashionHashtagCatalog.Entry entry, List<Product> products, Set<Long> confirmed,
            Set<Long> rejected, int limit) {
        if (!entry.matchesProducts() && confirmed.isEmpty()) {
            return List.of();
        }
        List<Match> matches = new ArrayList<>();
        for (Product product : products) {
            Match match = match(entry, product, confirmed, rejected);
            if (match != null) {
                matches.add(match);
            }
        }
        return matches.stream()
                .sorted(Comparator.comparingInt(Match::score).reversed().thenComparing(Match::productId))
                .limit(Math.max(0, limit))
                .toList();
    }

    /** Lowercase, NFC, punctuation collapsed — accents kept. */
    static String lowerKeepAccents(String value) {
        if (value == null) {
            return "";
        }
        String nfc = Normalizer.normalize(value.toLowerCase(Locale.ROOT), Normalizer.Form.NFC);
        return NON_WORD.matcher(nfc).replaceAll(" ").trim();
    }

    static boolean isAscii(String term) {
        return term.chars().allMatch(c -> c < 128);
    }

    private record Fields(String[] folded, String[] accented) {

        private static final String[] PLACES = {"tên sản phẩm", "danh mục", "mô tả", "thương hiệu"};
        private static final int[] WEIGHTS = {NAME, CATEGORY, DESCRIPTION, BRAND};

        static Fields of(Product p) {
            String[] raw = {p.name(), p.category(), p.description(), p.brand()};
            String[] folded = new String[raw.length];
            String[] accented = new String[raw.length];
            for (int i = 0; i < raw.length; i++) {
                folded[i] = TrendText.fold(raw[i]);
                accented[i] = lowerKeepAccents(raw[i]);
            }
            return new Fields(folded, accented);
        }

        private int index(String term) {
            boolean ascii = isAscii(term);
            String needle = ascii ? TrendText.fold(term) : lowerKeepAccents(term);
            if (needle.isEmpty()) {
                return -1;
            }
            String[] haystacks = ascii ? folded : accented;
            for (int i = 0; i < haystacks.length; i++) {
                if (TrendText.containsPhrase(haystacks[i], needle)) {
                    return i;
                }
            }
            return -1;
        }

        int weight(String term) {
            int i = index(term);
            return i < 0 ? 0 : WEIGHTS[i];
        }

        String place(String term) {
            int i = index(term);
            return i < 0 ? "" : PLACES[i];
        }
    }
}
