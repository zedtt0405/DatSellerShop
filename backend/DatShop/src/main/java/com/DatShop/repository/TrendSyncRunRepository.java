package com.DatShop.repository;

import com.DatShop.model.TrendSyncRun;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TrendSyncRunRepository extends JpaRepository<TrendSyncRun, Long> {

    boolean existsByRunKey(String runKey);

    List<TrendSyncRun> findAllByOrderByStartedAtDescIdDesc(Pageable pageable);

    boolean existsByStatusAndStartedAtAfter(String status, LocalDateTime after);

    boolean existsByBatchId(Long batchId);

    Optional<TrendSyncRun> findFirstByOrderByStartedAtDescIdDesc();
}
