package com.DatShop.service;

import com.DatShop.dto.catalog.ProductCardResponse;
import com.DatShop.dto.showcase.ShowcaseDtos.AdminShowcaseItem;
import com.DatShop.dto.showcase.ShowcaseDtos.AdminShowcaseResponse;
import com.DatShop.dto.showcase.ShowcaseDtos.ShowcaseResponse;
import com.DatShop.dto.showcase.ShowcaseDtos.ShowcaseUpdateRequest;
import com.DatShop.exception.BusinessRuleException;
import com.DatShop.model.HomepageShowcaseItem;
import com.DatShop.model.Product;
import com.DatShop.model.ShowcaseSection;
import com.DatShop.repository.HomepageShowcaseItemRepository;
import com.DatShop.repository.ProductRepository;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Homepage Gallery and New Arrivals: ADMIN picks up to {@link #MAX_ITEMS} products per area, in order. The public view
 * drops products that are no longer publicly visible and never adds fallback products.
 */
@Service
@Transactional(readOnly = true)
public class HomepageShowcaseService {

    public static final int MAX_ITEMS = 8;

    private final HomepageShowcaseItemRepository itemRepository;
    private final ProductRepository productRepository;
    private final ProductService productService;

    public HomepageShowcaseService(HomepageShowcaseItemRepository itemRepository, ProductRepository productRepository,
                                   ProductService productService) {
        this.itemRepository = itemRepository;
        this.productRepository = productRepository;
        this.productService = productService;
    }

    public ShowcaseResponse publicShowcase() {
        List<HomepageShowcaseItem> items = itemRepository.findAllByOrderBySectionAscDisplayOrderAsc();
        Map<Long, Product> products = load(items);
        Map<Long, ProductCardResponse> cards = productService.cardsFor(
                products.values().stream().filter(CatalogAvailability::isPubliclyVisible).toList());
        return new ShowcaseResponse(publicCards(items, ShowcaseSection.GALLERY, cards),
                publicCards(items, ShowcaseSection.NEW_ARRIVALS, cards));
    }

    public AdminShowcaseResponse adminShowcase() {
        List<HomepageShowcaseItem> items = itemRepository.findAllByOrderBySectionAscDisplayOrderAsc();
        Map<Long, Product> products = load(items);
        Map<Long, ProductCardResponse> cards = productService.cardsFor(List.copyOf(products.values()));
        return new AdminShowcaseResponse(MAX_ITEMS, adminItems(items, ShowcaseSection.GALLERY, products, cards),
                adminItems(items, ShowcaseSection.NEW_ARRIVALS, products, cards));
    }

    /** Replaces the whole ordered list of one area; the other area is untouched. */
    @Transactional
    public List<AdminShowcaseItem> replace(ShowcaseSection section, ShowcaseUpdateRequest request) {
        List<Long> ids = validate(section, request);
        Map<Long, Product> products = productRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(Product::getId, Function.identity()));
        for (Long id : ids) {
            Product product = products.get(id);
            if (product == null) {
                throw new BusinessRuleException("Product " + id + " does not exist");
            }
            if (!CatalogAvailability.isPubliclyVisible(product)) {
                throw new BusinessRuleException("Product " + id + " is not active and cannot be showcased");
            }
        }
        itemRepository.deleteAllInSection(section);
        List<HomepageShowcaseItem> saved = new ArrayList<>();
        for (int i = 0; i < ids.size(); i++) {
            HomepageShowcaseItem item = new HomepageShowcaseItem();
            item.setSection(section);
            item.setProductId(ids.get(i));
            item.setDisplayOrder(i + 1);
            saved.add(item);
        }
        itemRepository.saveAll(saved);
        Map<Long, ProductCardResponse> cards = productService.cardsFor(List.copyOf(products.values()));
        return adminItems(saved, section, products, cards);
    }

    static List<Long> validate(ShowcaseSection section, ShowcaseUpdateRequest request) {
        if (section == null) {
            throw new BusinessRuleException("Unknown showcase section");
        }
        if (request == null || request.productIds() == null) {
            throw new BusinessRuleException("productIds is required");
        }
        List<Long> ids = request.productIds();
        if (ids.size() > MAX_ITEMS) {
            throw new BusinessRuleException("A showcase section holds at most " + MAX_ITEMS + " products");
        }
        Set<Long> seen = new HashSet<>();
        for (Long id : ids) {
            if (id == null || id < 1) {
                throw new BusinessRuleException("productIds must contain valid product ids");
            }
            if (!seen.add(id)) {
                throw new BusinessRuleException("Product " + id + " is listed more than once");
            }
        }
        return List.copyOf(ids);
    }

    private Map<Long, Product> load(List<HomepageShowcaseItem> items) {
        Set<Long> ids = items.stream().map(HomepageShowcaseItem::getProductId).collect(Collectors.toSet());
        if (ids.isEmpty()) {
            return Map.of();
        }
        return productRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(Product::getId, Function.identity()));
    }

    private static List<ProductCardResponse> publicCards(List<HomepageShowcaseItem> items, ShowcaseSection section,
                                                         Map<Long, ProductCardResponse> visibleCards) {
        return items.stream()
                .filter(item -> item.getSection() == section)
                .map(item -> visibleCards.get(item.getProductId()))
                .filter(java.util.Objects::nonNull)
                .toList();
    }

    private static List<AdminShowcaseItem> adminItems(List<HomepageShowcaseItem> items, ShowcaseSection section,
                                                      Map<Long, Product> products,
                                                      Map<Long, ProductCardResponse> cards) {
        return items.stream()
                .filter(item -> item.getSection() == section)
                .filter(item -> products.containsKey(item.getProductId()))
                .map(item -> {
                    Product product = products.get(item.getProductId());
                    return new AdminShowcaseItem(cards.get(product.getId()), product.getStatus(),
                            CatalogAvailability.isPubliclyVisible(product));
                })
                .toList();
    }
}
