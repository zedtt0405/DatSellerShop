package com.DatShop.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

/** ADMIN-only trend notification. dedup_key is unique so one event never notifies twice. */
@Entity
@Table(name = "trend_notifications")
@Getter
@Setter
public class TrendNotification extends AuditableEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** SYNC_SUCCESS | NEEDS_DATA | SYNC_FAILED | FAST_DECLINE | WEEKLY_REPORT */
    @Column(nullable = false, length = 30)
    private String type;

    /** INFO | WARNING | CRITICAL */
    @Column(nullable = false, length = 10)
    private String severity;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(length = 2000)
    private String body;

    @Column(length = 255)
    private String link;

    @Column(name = "dedup_key", nullable = false, length = 190, unique = true)
    private String dedupKey;

    @Column(nullable = false)
    private Boolean demo = false;
}
