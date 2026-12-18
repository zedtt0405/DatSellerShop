package com.DatShop.service.trend;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import tools.jackson.databind.json.JsonMapper;

/**
 * The curated list of Vietnamese fashion hashtags (classpath {@code trend/fashion-hashtags.json}).
 * Only hashtags in this list are published as fashion trends; commercial hashtags (sale, voucher, livestream…) and
 * date-like campaign tags are classified as excluded even if a source ranks them. Unknown hashtags are kept in the
 * imported snapshots (old data is never deleted) but are not published.
 */
public final class FashionHashtagCatalog {

    public static final String RESOURCE = "trend/fashion-hashtags.json";
    /** Campaign dates such as 11_11, 1212, 19_11. */
    private static final Pattern DATE_LIKE = Pattern.compile("^\\d{1,2}_?\\d{1,2}$");

    public enum Kind { STYLE, GARMENT }

    public enum Classification { FASHION, EXCLUDED_COMMERCIAL, NOT_IN_CATALOG }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record GroupJson(String key, String label, Kind kind, List<String> required, List<String> terms) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record HashtagJson(String hashtag, String group, List<String> required, List<String> terms) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record CatalogJson(List<String> excludedFragments, List<GroupJson> groups, List<HashtagJson> hashtags) {
    }

    /** One fashion hashtag with its group and the terms used to relate products to it. */
    public record Entry(String hashtag, String group, String groupLabel, Kind kind, List<String> required,
            List<String> terms) {

        /** Generic hashtags (#ootd, #phoido) have no product terms: they are trend context only. */
        public boolean matchesProducts() {
            return !required.isEmpty();
        }
    }

    public record Group(String key, String label, Kind kind) {
    }

    private final Map<String, Entry> entries;
    private final List<Group> groups;
    private final List<String> excludedFragments;

    FashionHashtagCatalog(Map<String, Entry> entries, List<Group> groups, List<String> excludedFragments) {
        this.entries = entries;
        this.groups = groups;
        this.excludedFragments = excludedFragments;
    }

    public static FashionHashtagCatalog load() {
        try (InputStream in = FashionHashtagCatalog.class.getClassLoader().getResourceAsStream(RESOURCE)) {
            if (in == null) {
                throw new IllegalStateException("Missing classpath resource " + RESOURCE);
            }
            return from(JsonMapper.builder().build().readValue(in, CatalogJson.class));
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }

    static FashionHashtagCatalog from(CatalogJson json) {
        Map<String, GroupJson> groupsByKey = new LinkedHashMap<>();
        List<Group> groups = new ArrayList<>();
        for (GroupJson group : json.groups()) {
            groupsByKey.put(group.key(), group);
            groups.add(new Group(group.key(), group.label(), group.kind()));
        }
        Map<String, Entry> entries = new LinkedHashMap<>();
        for (HashtagJson tag : json.hashtags()) {
            String normalized = TrendText.normalizeHashtag(tag.hashtag());
            GroupJson group = groupsByKey.get(tag.group());
            if (normalized == null || group == null) {
                throw new IllegalStateException("Invalid catalog entry: " + tag.hashtag());
            }
            if (entries.containsKey(normalized)) {
                throw new IllegalStateException("Duplicate catalog hashtag: " + normalized);
            }
            List<String> required = tag.required() != null ? tag.required() : nonNull(group.required());
            List<String> terms = new ArrayList<>(nonNull(group.terms()));
            if (tag.terms() != null) {
                tag.terms().stream().filter(t -> !terms.contains(t)).forEach(terms::add);
            }
            entries.put(normalized, new Entry(normalized, group.key(), group.label(), group.kind(),
                    List.copyOf(required), List.copyOf(terms)));
        }
        return new FashionHashtagCatalog(entries, List.copyOf(groups), List.copyOf(nonNull(json.excludedFragments())));
    }

    private static List<String> nonNull(List<String> values) {
        return values == null ? List.of() : values;
    }

    public Entry get(String hashtag) {
        return entries.get(hashtag);
    }

    public Collection<Entry> entries() {
        return entries.values();
    }

    public List<Group> groups() {
        return groups;
    }

    public int size() {
        return entries.size();
    }

    public Classification classify(String hashtag) {
        if (hashtag == null) {
            return Classification.NOT_IN_CATALOG;
        }
        if (entries.containsKey(hashtag)) {
            return Classification.FASHION;
        }
        String folded = hashtag.replace("_", "");
        if (DATE_LIKE.matcher(hashtag).matches() || excludedFragments.stream().anyMatch(folded::contains)) {
            return Classification.EXCLUDED_COMMERCIAL;
        }
        return Classification.NOT_IN_CATALOG;
    }
}
