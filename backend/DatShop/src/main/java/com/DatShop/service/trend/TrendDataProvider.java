package com.DatShop.service.trend;

import com.DatShop.dto.trend.TrendDtos.ImportRequest;
import com.DatShop.model.TrendSource;

/**
 * Pluggable source of trend snapshots. Today snapshots arrive through admin import (JSON/CSV of
 * Creative Center exports or DEMO fixtures). An approved API integration implements this interface and its
 * output goes through the same {@link TrendImportService#importBatch} validation, so the API and frontend
 * stay unchanged when the source changes.
 */
public interface TrendDataProvider {

    TrendSource source();

    /** True only when credentials/access for this source are configured. */
    boolean isConfigured();

    /** Fetches the current snapshot for a region as an import request (never fabricated). */
    ImportRequest fetch(String region);
}
