package com.DatShop.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

/** A fashion trend curated by the shop: the hashtags that represent it and the keywords that match products. */
@Entity
@Table(name = "trend_topics")
@Getter
@Setter
public class TrendTopic extends AuditableEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 80)
    private String slug;

    @Column(nullable = false, length = 120)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(name = "garment_type", nullable = false, length = 20)
    private TrendGarmentType garmentType;

    @Column(length = 500)
    private String description;

    /** Comma-separated normalized hashtags (lowercase, no '#'). */
    @Column(nullable = false, length = 1000)
    private String hashtags;

    /** Comma-separated normalized keywords used for product matching. */
    @Column(nullable = false, length = 1000)
    private String keywords;

    @Column(nullable = false)
    private Boolean active = true;
}
