package com.DatShop.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

/** A hashtag's metrics in one batch, stored exactly as the source provided them (null = not provided). */
@Entity
@Table(name = "trend_hashtag_metrics")
@Getter
@Setter
public class TrendHashtagMetric {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "batch_id", nullable = false)
    private TrendImportBatch batch;

    @Column(nullable = false, length = 100)
    private String hashtag;

    @Column(name = "rank_position")
    private Integer rankPosition;

    private Long views;

    private Long posts;

    private Integer popularity;
}
