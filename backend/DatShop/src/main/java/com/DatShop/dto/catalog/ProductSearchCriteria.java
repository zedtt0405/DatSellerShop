package com.DatShop.dto.catalog;

import com.DatShop.model.ProductGender;
import java.math.BigDecimal;

public record ProductSearchCriteria(
        String q,
        String category,
        String brand,
        String sizeName,
        String color,
        Boolean inStock,
        Boolean featured,
        BigDecimal minPrice,
        BigDecimal maxPrice,
        int page,
        int size,
        String sort,
        ProductGender gender) {

    public ProductSearchCriteria(
            String q,
            String category,
            String brand,
            String sizeName,
            String color,
            Boolean inStock,
            Boolean featured,
            BigDecimal minPrice,
            BigDecimal maxPrice,
            int page,
            int size,
            String sort) {
        this(q, category, brand, sizeName, color, inStock, featured, minPrice, maxPrice, page, size, sort, null);
    }
}
