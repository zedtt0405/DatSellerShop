package com.DatShop.repository;

import com.DatShop.model.TrendProductMapping;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TrendProductMappingRepository extends JpaRepository<TrendProductMapping, Long> {

    Optional<TrendProductMapping> findByHashtagAndProductId(String hashtag, Long productId);

    List<TrendProductMapping> findAllByOrderByHashtagAscProductIdAsc();
}
