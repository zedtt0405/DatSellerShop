package com.DatShop.service.trend;

import com.DatShop.dto.trend.TrendDtos.ImportRequest;
import com.DatShop.model.TrendSource;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Placeholder for the official TikTok Business API (https://business-api.tiktok.com/).
 * Access needs an approved developer app and an access token; the project has neither, so this provider
 * reports "not configured" and refuses to fetch. Implement {@link #fetch} against the approved endpoint once
 * access is granted — no scraping, no personal session cookies, no internal endpoints.
 */
@Component
public class TikTokBusinessApiTrendProvider implements TrendDataProvider {

    private final String accessToken;

    public TikTokBusinessApiTrendProvider(@Value("${app.trends.tiktok.access-token:}") String accessToken) {
        this.accessToken = accessToken == null ? "" : accessToken.trim();
    }

    @Override
    public TrendSource source() {
        return TrendSource.TIKTOK_BUSINESS_API;
    }

    @Override
    public boolean isConfigured() {
        return false; // no approved integration implemented yet, even if a token is present
    }

    @Override
    public ImportRequest fetch(String region) {
        throw new UnsupportedOperationException(accessToken.isEmpty()
                ? "TikTok Business API access is not configured"
                : "TikTok Business API integration is not implemented yet");
    }
}
