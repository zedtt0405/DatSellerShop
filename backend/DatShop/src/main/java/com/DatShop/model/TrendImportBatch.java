package com.DatShop.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import lombok.Getter;
import lombok.Setter;

/** One snapshot of hashtag metrics with its provenance (source, region, collection time). */
@Entity
@Table(name = "trend_import_batches")
@Getter
@Setter
public class TrendImportBatch extends AuditableEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private TrendSource source;

    @Column(name = "source_url", length = 500)
    private String sourceUrl;

    @Column(nullable = false, length = 10)
    private String region;

    @Column(name = "collected_at", nullable = false)
    private LocalDateTime collectedAt;

    @Column(name = "period_days")
    private Integer periodDays;

    @Column(nullable = false)
    private Boolean demo = false;

    @Column(name = "record_count", nullable = false)
    private Integer recordCount;

    @Column(length = 500)
    private String note;
}
