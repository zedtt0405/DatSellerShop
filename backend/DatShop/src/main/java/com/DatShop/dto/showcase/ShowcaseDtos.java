package com.DatShop.dto.showcase;

import com.DatShop.dto.catalog.ProductCardResponse;
import com.DatShop.model.ProductStatus;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/** Homepage Gallery / New Arrivals payloads. */
public final class ShowcaseDtos {

    private ShowcaseDtos() {
    }

    /** Public: only products a guest can open, in ADMIN order. Empty list = ADMIN picked nothing (no fallback). */
    public record ShowcaseResponse(List<ProductCardResponse> gallery, List<ProductCardResponse> newArrivals) {
    }

    /** ADMIN: every saved pick, including ones hidden since (visible=false, not shown on the homepage). */
    public record AdminShowcaseItem(ProductCardResponse product, ProductStatus status, boolean visible) {
    }

    public record AdminShowcaseResponse(int maxItems, List<AdminShowcaseItem> gallery,
                                        List<AdminShowcaseItem> newArrivals) {
    }

    /** Full ordered replacement of one area; an empty list clears it. */
    public record ShowcaseUpdateRequest(@NotNull List<Long> productIds) {
    }
}
