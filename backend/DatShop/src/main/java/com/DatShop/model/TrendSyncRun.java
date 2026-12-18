package com.DatShop.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import lombok.Getter;
import lombok.Setter;

/** One 48 h sync attempt (scheduled or manual). run_key is unique: one run per scheduled slot, cluster-wide. */
@Entity
@Table(name = "trend_sync_runs")
@Getter
@Setter
public class TrendSyncRun extends AuditableEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "run_key", nullable = false, length = 80, unique = true)
    private String runKey;

    /** SCHEDULED | MANUAL */
    @Column(name = "trigger_type", nullable = false, length = 20)
    private String triggerType;

    /** RUNNING | SUCCESS | NEEDS_DATA | FAILED */
    @Column(nullable = false, length = 20)
    private String status;

    @Column(name = "started_at", nullable = false)
    private LocalDateTime startedAt;

    @Column(name = "finished_at")
    private LocalDateTime finishedAt;

    @Column(name = "batch_id")
    private Long batchId;

    @Column(name = "hashtags_updated", nullable = false)
    private Integer hashtagsUpdated = 0;

    @Column(name = "fast_declines", nullable = false)
    private Integer fastDeclines = 0;

    @Column(length = 1000)
    private String message;

    @Column(name = "triggered_by")
    private Long triggeredBy;
}
