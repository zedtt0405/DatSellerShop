package com.DatShop.dto.catalog;

import com.DatShop.model.ProductGender;
import com.DatShop.model.ProductStatus;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record ProductUpdateRequest(
        @NotBlank @Size(max = 200) String name,
        @NotBlank @Size(max = 220) String slug,
        @Size(max = 5000) String description,
        @NotNull @DecimalMin("0.00") @Digits(integer = 13, fraction = 2) BigDecimal price,
        @DecimalMin("0.00") @Digits(integer = 13, fraction = 2) BigDecimal salePrice,
        @NotNull Long categoryId,
        @NotNull Long brandId,
        @NotNull ProductStatus status,
        @NotNull Boolean featured,
        @Size(max = 255) String tryOnKeywords,
        ProductGender gender) {

    public ProductUpdateRequest(
            String name,
            String slug,
            String description,
            BigDecimal price,
            BigDecimal salePrice,
            Long categoryId,
            Long brandId,
            ProductStatus status,
            Boolean featured) {
        this(name, slug, description, price, salePrice, categoryId, brandId, status, featured, null, null);
    }

    public ProductUpdateRequest(
            String name,
            String slug,
            String description,
            BigDecimal price,
            BigDecimal salePrice,
            Long categoryId,
            Long brandId,
            ProductStatus status,
            Boolean featured,
            String tryOnKeywords) {
        this(name, slug, description, price, salePrice, categoryId, brandId, status, featured, tryOnKeywords, null);
    }
}
