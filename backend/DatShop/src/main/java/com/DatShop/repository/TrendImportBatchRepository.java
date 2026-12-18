package com.DatShop.repository;

import com.DatShop.model.TrendImportBatch;
import com.DatShop.model.TrendSource;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TrendImportBatchRepository extends JpaRepository<TrendImportBatch, Long> {

    boolean existsBySourceAndRegionAndCollectedAt(TrendSource source, String region, LocalDateTime collectedAt);

    List<TrendImportBatch> findByRegionOrderByCollectedAtAscIdAsc(String region);

    List<TrendImportBatch> findAllByOrderByCollectedAtDescIdDesc();
}
