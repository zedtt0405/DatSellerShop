package com.DatShop.controller;

import com.DatShop.dto.trend.TrendIntelDtos.FeaturedResponse;
import com.DatShop.dto.trend.TrendIntelDtos.HashtagDetailResponse;
import com.DatShop.dto.trend.TrendIntelDtos.HashtagListResponse;
import com.DatShop.service.TrendIntelService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Fashion Trends")
@SecurityRequirements
@RestController
@RequestMapping("/api/trends")
public class TrendHashtagController {

    private final TrendIntelService intel;

    public TrendHashtagController(TrendIntelService intel) {
        this.intel = intel;
    }

    @Operation(summary = "Fashion hashtags (max 50)", description = "Public. Only curated fashion hashtags; commercial "
            + "tags are never published. data.status REAL | STALE | DEMO | MISSING. source=AUTO (default: real data if "
            + "any, else DEMO) | REAL | DEMO. Filters: group, kind (STYLE|GARMENT), status (RISING|FALLING|...).")
    @GetMapping("/hashtags")
    public HashtagListResponse hashtags(
            @RequestParam(required = false) String region,
            @RequestParam(required = false) String source,
            @RequestParam(required = false) String group,
            @RequestParam(required = false) String kind,
            @RequestParam(required = false) String status) {
        return intel.list(region, source, group, kind, status);
    }

    @Operation(summary = "Fashion hashtag detail", description = "Public. History of the series and up to 8 in-stock "
            + "ACTIVE products related by content, each with the reason.")
    @GetMapping("/hashtags/{hashtag}")
    public HashtagDetailResponse hashtag(
            @PathVariable String hashtag,
            @RequestParam(required = false) String region,
            @RequestParam(required = false) String source) {
        return intel.detail(hashtag, region, source);
    }

    @Operation(summary = "Home: trending fashion", description = "Public. Products of rising/prominent hashtags; "
            + "products of declining hashtags are not pushed.")
    @GetMapping("/featured")
    public FeaturedResponse featured(@RequestParam(required = false) String region) {
        return intel.featured(region);
    }
}
