package com.DatShop.controller.admin;

import com.DatShop.dto.trend.TrendDtos.BatchResponse;
import com.DatShop.dto.trend.TrendDtos.ImportRequest;
import com.DatShop.dto.trend.TrendDtos.TopicRequest;
import com.DatShop.dto.trend.TrendDtos.TopicResponse;
import com.DatShop.exception.BusinessRuleException;
import com.DatShop.model.TrendSource;
import com.DatShop.service.trend.TrendDataProvider;
import com.DatShop.service.trend.TrendImportService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.Validator;
import jakarta.validation.constraints.NotEmpty;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Admin Trends")
@RestController
@RequestMapping("/api/admin/trends")
@PreAuthorize("hasRole('ADMIN')")
@Validated
public class AdminTrendController {

    private final TrendImportService importService;
    private final List<TrendDataProvider> providers;
    private final Validator validator;

    public AdminTrendController(TrendImportService importService, List<TrendDataProvider> providers, Validator validator) {
        this.importService = importService;
        this.providers = providers;
        this.validator = validator;
    }

    @Operation(summary = "Import a trend snapshot (JSON)", description = "Roles: ADMIN. source DEMO requires demo=true "
            + "and vice versa. Metrics are stored as given; null = not provided. 409 on duplicate source+region+collectedAt.")
    @PostMapping("/imports")
    public ResponseEntity<BatchResponse> importJson(@Valid @RequestBody ImportRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(importService.importBatch(request));
    }

    @Operation(summary = "Import a trend snapshot (CSV body)", description = "Roles: ADMIN. text/csv with header "
            + "hashtag[,rank,views,posts,popularity]. Provenance comes from query parameters.")
    @PostMapping(value = "/imports/csv", consumes = {"text/csv", MediaType.TEXT_PLAIN_VALUE})
    public ResponseEntity<BatchResponse> importCsv(
            @RequestParam TrendSource source,
            @RequestParam String region,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime collectedAt,
            @RequestParam boolean demo,
            @RequestParam(required = false) String sourceUrl,
            @RequestParam(required = false) Integer periodDays,
            @RequestParam(required = false) String note,
            @RequestBody String csv) {
        ImportRequest request = new ImportRequest(source, sourceUrl, region, collectedAt, periodDays, demo, note,
                importService.parseCsv(csv));
        var violations = validator.validate(request);
        if (!violations.isEmpty()) {
            var first = violations.iterator().next();
            throw new BusinessRuleException(first.getPropertyPath() + ": " + first.getMessage());
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(importService.importBatch(request));
    }

    @Operation(summary = "List imported snapshots", description = "Roles: ADMIN. Newest first.")
    @GetMapping("/imports")
    public List<BatchResponse> listImports() {
        return importService.listBatches();
    }

    @Operation(summary = "Delete an imported snapshot", description = "Roles: ADMIN. Removes the snapshot and its metrics.")
    @DeleteMapping("/imports/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteImport(@PathVariable Long id) {
        importService.deleteBatch(id);
    }

    @Operation(summary = "Create or update trend topics", description = "Roles: ADMIN. Upsert by slug.")
    @PutMapping("/topics")
    public List<TopicResponse> upsertTopics(@RequestBody @NotEmpty List<@Valid TopicRequest> topics) {
        return importService.upsertTopics(topics);
    }

    @Operation(summary = "List trend topics", description = "Roles: ADMIN.")
    @GetMapping("/topics")
    public List<TopicResponse> listTopics() {
        return importService.listTopics();
    }

    @Operation(summary = "Data providers", description = "Roles: ADMIN. Which automatic sources are configured.")
    @GetMapping("/providers")
    public List<Map<String, Object>> providers() {
        return providers.stream()
                .map(p -> Map.<String, Object>of("source", p.source(), "configured", p.isConfigured()))
                .toList();
    }

    @Operation(summary = "Refresh from an automatic provider", description = "Roles: ADMIN. 503 when the provider "
            + "is not configured (TikTok Business API needs approved access).")
    @PostMapping("/refresh")
    public ResponseEntity<?> refresh(@RequestParam TrendSource source, @RequestParam String region) {
        TrendDataProvider provider = providers.stream().filter(p -> p.source() == source).findFirst().orElse(null);
        if (provider == null || !provider.isConfigured()) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("status", 503, "message", "Trend provider is not configured"));
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(importService.importBatch(provider.fetch(region)));
    }
}
