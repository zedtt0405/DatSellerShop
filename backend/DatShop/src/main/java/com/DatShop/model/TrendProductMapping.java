package com.DatShop.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

/** ADMIN decision on a hashtag-product pair: CONFIRMED (related) or REJECTED (never related). */
@Entity
@Table(name = "trend_product_mappings")
@Getter
@Setter
public class TrendProductMapping extends AuditableEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String hashtag;

    @Column(name = "product_id", nullable = false)
    private Long productId;

    /** CONFIRMED | REJECTED */
    @Column(nullable = false, length = 20)
    private String status;

    @Column(length = 300)
    private String note;

    @Column(name = "updated_by")
    private Long updatedBy;
}
