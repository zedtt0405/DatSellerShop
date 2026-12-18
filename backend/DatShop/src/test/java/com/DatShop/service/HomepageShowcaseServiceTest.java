package com.DatShop.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.DatShop.dto.catalog.ProductCardResponse;
import com.DatShop.dto.showcase.ShowcaseDtos.AdminShowcaseItem;
import com.DatShop.dto.showcase.ShowcaseDtos.ShowcaseResponse;
import com.DatShop.dto.showcase.ShowcaseDtos.ShowcaseUpdateRequest;
import com.DatShop.exception.BusinessRuleException;
import com.DatShop.model.Brand;
import com.DatShop.model.CatalogStatus;
import com.DatShop.model.Category;
import com.DatShop.model.HomepageShowcaseItem;
import com.DatShop.model.Product;
import com.DatShop.model.ProductStatus;
import com.DatShop.model.ShowcaseSection;
import com.DatShop.repository.HomepageShowcaseItemRepository;
import com.DatShop.repository.ProductRepository;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class HomepageShowcaseServiceTest {

    private final HomepageShowcaseItemRepository items = mock(HomepageShowcaseItemRepository.class);
    private final ProductRepository products = mock(ProductRepository.class);
    private final ProductService productService = mock(ProductService.class);
    private final HomepageShowcaseService service = new HomepageShowcaseService(items, products, productService);
    private final Map<Long, Product> catalog = new HashMap<>();

    @BeforeEach
    void setUp() {
        for (long id = 1; id <= 10; id++) {
            catalog.put(id, product(id, ProductStatus.ACTIVE));
        }
        catalog.put(11L, product(11, ProductStatus.INACTIVE));
        when(products.findAllById(any())).thenAnswer(inv -> {
            List<Product> found = new ArrayList<>();
            for (Object id : (Iterable<?>) inv.getArgument(0)) {
                if (catalog.containsKey(id)) {
                    found.add(catalog.get(id));
                }
            }
            return found;
        });
        when(productService.cardsFor(anyList())).thenAnswer(inv -> {
            Map<Long, ProductCardResponse> cards = new HashMap<>();
            for (Object o : (List<?>) inv.getArgument(0)) {
                Product p = (Product) o;
                cards.put(p.getId(), new ProductCardResponse(p.getId(), p.getName(), "p-" + p.getId(), null, null,
                        null, null, null, null, false, true, null, null));
            }
            return cards;
        });
    }

    @Test
    void replaceStoresOrderedIdsForOneSectionOnly() {
        List<AdminShowcaseItem> result = service.replace(ShowcaseSection.NEW_ARRIVALS,
                new ShowcaseUpdateRequest(List.of(3L, 1L, 2L)));

        verify(items).deleteAllInSection(ShowcaseSection.NEW_ARRIVALS);
        verify(items, never()).deleteAllInSection(ShowcaseSection.GALLERY);
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<HomepageShowcaseItem>> saved = ArgumentCaptor.forClass(List.class);
        verify(items).saveAll(saved.capture());
        assertThat(saved.getValue()).extracting(HomepageShowcaseItem::getProductId).containsExactly(3L, 1L, 2L);
        assertThat(saved.getValue()).extracting(HomepageShowcaseItem::getDisplayOrder).containsExactly(1, 2, 3);
        assertThat(saved.getValue()).allMatch(i -> i.getSection() == ShowcaseSection.NEW_ARRIVALS);
        assertThat(result).extracting(i -> i.product().id()).containsExactly(3L, 1L, 2L);
    }

    @Test
    void emptyListClearsTheSection() {
        assertThat(service.replace(ShowcaseSection.GALLERY, new ShowcaseUpdateRequest(List.of()))).isEmpty();
        verify(items).deleteAllInSection(ShowcaseSection.GALLERY);
    }

    @Test
    void rejectsDuplicatesTooManyNullsMissingAndInactiveWithoutTouchingData() {
        assertRejected(List.of(1L, 2L, 1L), "more than once");
        assertRejected(List.of(1L, 2L, 3L, 4L, 5L, 6L, 7L, 8L, 9L), "at most 8");
        assertRejected(Arrays.asList(1L, null), "valid product ids");
        assertRejected(List.of(1L, 99L), "does not exist");
        assertRejected(List.of(1L, 11L), "not active");
        assertThatThrownBy(() -> service.replace(ShowcaseSection.GALLERY, new ShowcaseUpdateRequest(null)))
                .isInstanceOf(BusinessRuleException.class);
        verify(items, never()).deleteAllInSection(any());
        verify(items, never()).saveAll(anyList());
    }

    @Test
    void eightProductsAreAllowed() {
        assertThat(service.replace(ShowcaseSection.GALLERY,
                new ShowcaseUpdateRequest(List.of(1L, 2L, 3L, 4L, 5L, 6L, 7L, 8L)))).hasSize(8);
    }

    @Test
    void publicViewKeepsOrderPerSectionAndHidesInactiveProducts() {
        when(items.findAllByOrderBySectionAscDisplayOrderAsc()).thenReturn(List.of(
                item(ShowcaseSection.GALLERY, 5, 1), item(ShowcaseSection.GALLERY, 11, 2),
                item(ShowcaseSection.GALLERY, 2, 3),
                item(ShowcaseSection.NEW_ARRIVALS, 2, 1), item(ShowcaseSection.NEW_ARRIVALS, 7, 2)));

        ShowcaseResponse view = service.publicShowcase();

        assertThat(view.gallery()).extracting(ProductCardResponse::id).containsExactly(5L, 2L);
        assertThat(view.newArrivals()).extracting(ProductCardResponse::id).containsExactly(2L, 7L);
        assertThat(service.adminShowcase().gallery()).extracting(AdminShowcaseItem::visible)
                .containsExactly(true, false, true);
    }

    @Test
    void nothingPickedMeansEmptySectionsWithoutFallback() {
        when(items.findAllByOrderBySectionAscDisplayOrderAsc()).thenReturn(List.of());
        ShowcaseResponse view = service.publicShowcase();
        assertThat(view.gallery()).isEmpty();
        assertThat(view.newArrivals()).isEmpty();
    }

    private void assertRejected(List<Long> ids, String message) {
        assertThatThrownBy(() -> service.replace(ShowcaseSection.GALLERY, new ShowcaseUpdateRequest(ids)))
                .isInstanceOf(BusinessRuleException.class).hasMessageContaining(message);
    }

    private static HomepageShowcaseItem item(ShowcaseSection section, long productId, int order) {
        HomepageShowcaseItem item = new HomepageShowcaseItem();
        item.setSection(section);
        item.setProductId(productId);
        item.setDisplayOrder(order);
        return item;
    }

    private static Product product(long id, ProductStatus status) {
        Category category = new Category();
        category.setStatus(CatalogStatus.ACTIVE);
        Brand brand = new Brand();
        brand.setStatus(CatalogStatus.ACTIVE);
        Product product = new Product();
        product.setId(id);
        product.setName("Product " + id);
        product.setStatus(status);
        product.setCategory(category);
        product.setBrand(brand);
        return product;
    }
}
