package com.DatShop.controller;

import com.DatShop.dto.trend.TrendDtos.DetailResponse;
import com.DatShop.dto.trend.TrendDtos.ListResponse;
import com.DatShop.service.TrendService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Fashion Trends")
@SecurityRequirements
@RestController
@RequestMapping("/api/trends")
public class TrendController {

    private final TrendService trendService;

    public TrendController(TrendService trendService) {
        this.trendService = trendService;
    }

    @Operation(summary = "Current fashion trends",
            description = "Public. Trends present in the latest imported snapshot of the region (default: region of the "
                    + "most recent snapshot), scored by the documented rule-based formula. source.demo=true means "
                    + "DEMO data, not TikTok. Filters: q (name/hashtag/keyword), type (garment type), momentum "
                    + "(RISING|STABLE|FALLING|NEW). Empty items + null source when nothing was imported.")
    @GetMapping
    public ListResponse list(
            @RequestParam(required = false) String region,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String momentum) {
        return trendService.list(region, q, type, momentum);
    }

    @Operation(summary = "Trend detail", description = "Public. Hashtag metrics of the latest snapshot, history from "
            + "imported snapshots only (optional from/to YYYY-MM-DD), and up to 8 sellable products matched by keywords.")
    @GetMapping("/{slug}")
    public DetailResponse detail(
            @PathVariable String slug,
            @RequestParam(required = false) String region,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return trendService.detail(slug, region, from, to);
    }
}
