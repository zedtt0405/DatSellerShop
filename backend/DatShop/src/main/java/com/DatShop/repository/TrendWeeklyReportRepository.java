package com.DatShop.repository;

import com.DatShop.model.TrendWeeklyReport;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TrendWeeklyReportRepository extends JpaRepository<TrendWeeklyReport, Long> {

    boolean existsByReportKey(String reportKey);

    List<TrendWeeklyReport> findAllByOrderByCreatedAtDescIdDesc(Pageable pageable);
}
