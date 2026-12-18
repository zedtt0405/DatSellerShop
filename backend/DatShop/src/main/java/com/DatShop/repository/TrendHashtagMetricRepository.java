package com.DatShop.repository;

import com.DatShop.model.TrendHashtagMetric;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TrendHashtagMetricRepository extends JpaRepository<TrendHashtagMetric, Long> {

    List<TrendHashtagMetric> findByBatch_IdIn(Collection<Long> batchIds);
}
