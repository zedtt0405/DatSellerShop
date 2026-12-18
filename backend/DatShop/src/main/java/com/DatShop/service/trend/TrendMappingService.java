package com.DatShop.service.trend;

import com.DatShop.dto.trend.TrendIntelDtos.MappingRequest;
import com.DatShop.dto.trend.TrendIntelDtos.MappingRow;
import com.DatShop.exception.ResourceNotFoundException;
import com.DatShop.model.Product;
import com.DatShop.model.TrendProductMapping;
import com.DatShop.repository.ProductRepository;
import com.DatShop.repository.TrendProductMappingRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** ADMIN confirms or rejects a hashtag-product relation; it only affects trend suggestions and warnings. */
@Service
public class TrendMappingService {

    private final TrendProductMappingRepository repository;
    private final ProductRepository productRepository;
    private final FashionHashtagCatalog catalog;

    public TrendMappingService(TrendProductMappingRepository repository, ProductRepository productRepository,
            FashionHashtagCatalog catalog) {
        this.repository = repository;
        this.productRepository = productRepository;
        this.catalog = catalog;
    }

    @Transactional
    public MappingRow upsert(MappingRequest request, Long userId) {
        String tag = TrendText.normalizeHashtag(request.hashtag());
        if (tag == null || catalog.get(tag) == null) {
            throw new ResourceNotFoundException("Hashtag is not a tracked fashion hashtag");
        }
        Product product = productRepository.findById(request.productId())
                .orElseThrow(() -> new ResourceNotFoundException("Product not found"));
        TrendProductMapping mapping = repository.findByHashtagAndProductId(tag, product.getId())
                .orElseGet(TrendProductMapping::new);
        mapping.setHashtag(tag);
        mapping.setProductId(product.getId());
        mapping.setStatus(request.status());
        mapping.setNote(request.note() == null || request.note().isBlank() ? null : request.note().strip());
        mapping.setUpdatedBy(userId);
        mapping = repository.saveAndFlush(mapping);
        return new MappingRow(mapping.getId(), tag, product.getId(), product.getName(), product.getStatus().name(),
                mapping.getStatus(), mapping.getNote(), mapping.getUpdatedAt());
    }

    @Transactional
    public void delete(Long id) {
        TrendProductMapping mapping = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Mapping not found"));
        repository.delete(mapping);
    }
}
