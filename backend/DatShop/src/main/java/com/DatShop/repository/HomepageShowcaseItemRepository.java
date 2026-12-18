package com.DatShop.repository;

import com.DatShop.model.HomepageShowcaseItem;
import com.DatShop.model.ShowcaseSection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface HomepageShowcaseItemRepository extends JpaRepository<HomepageShowcaseItem, Long> {

    List<HomepageShowcaseItem> findAllByOrderBySectionAscDisplayOrderAsc();

    List<HomepageShowcaseItem> findAllBySectionOrderByDisplayOrderAsc(ShowcaseSection section);

    /** Bulk delete, executed immediately so the re-inserted rows never collide with the unique keys. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from HomepageShowcaseItem i where i.section = :section")
    int deleteAllInSection(@Param("section") ShowcaseSection section);
}
