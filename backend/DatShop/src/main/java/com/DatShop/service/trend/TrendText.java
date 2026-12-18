package com.DatShop.service.trend;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/** Text normalization shared by import validation and product matching. */
public final class TrendText {

    private static final Pattern MARKS = Pattern.compile("\\p{M}+");
    private static final Pattern NON_ALNUM = Pattern.compile("[^a-z0-9]+");
    /** TikTok hashtags: letters (any script), digits, underscore. */
    private static final Pattern HASHTAG = Pattern.compile("^[\\p{L}\\p{N}_]{1,100}$");

    private TrendText() {
    }

    /** Lowercase, accents removed (đ→d), every non-alphanumeric run collapsed to one space. */
    public static String fold(String value) {
        if (value == null) {
            return "";
        }
        String lower = value.toLowerCase(Locale.ROOT).replace('đ', 'd');
        String stripped = MARKS.matcher(Normalizer.normalize(lower, Normalizer.Form.NFD)).replaceAll("");
        return NON_ALNUM.matcher(stripped).replaceAll(" ").trim();
    }

    /** "#OOTD " → "ootd"; returns null when not a valid hashtag. */
    public static String normalizeHashtag(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        while (trimmed.startsWith("#")) {
            trimmed = trimmed.substring(1);
        }
        String lower = trimmed.toLowerCase(Locale.ROOT);
        return HASHTAG.matcher(lower).matches() ? lower : null;
    }

    /** Splits a comma list into distinct trimmed non-empty entries, preserving order. */
    public static List<String> splitList(String value) {
        if (value == null || value.isBlank()) {
            return List.of();
        }
        return new ArrayList<>(new LinkedHashSet<>(Arrays.stream(value.split(","))
                .map(String::trim)
                .filter(entry -> !entry.isEmpty())
                .toList()));
    }

    /** Whole-word / whole-phrase containment on folded text. */
    public static boolean containsPhrase(String foldedHaystack, String foldedNeedle) {
        if (foldedNeedle.isEmpty() || foldedHaystack.isEmpty()) {
            return false;
        }
        return (" " + foldedHaystack + " ").contains(" " + foldedNeedle + " ");
    }
}
