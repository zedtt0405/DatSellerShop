package com.DatShop.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.time.LocalDateTime;
import lombok.Getter;
import lombok.Setter;

/** Stored weekly trend report; kept even when its e-mail fails (retry later). */
@Entity
@Table(name = "trend_weekly_reports")
@Getter
@Setter
public class TrendWeeklyReport extends AuditableEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "report_key", nullable = false, length = 80, unique = true)
    private String reportKey;

    @Column(name = "week_start", nullable = false)
    private LocalDate weekStart;

    @Column(nullable = false)
    private Boolean demo = false;

    /** REAL | STALE | DEMO | MISSING */
    @Column(name = "data_status", nullable = false, length = 20)
    private String dataStatus;

    @Lob
    @Column(name = "content_json", nullable = false, columnDefinition = "LONGTEXT")
    private String contentJson;

    /** PENDING | SENT | FAILED | SKIPPED_DISABLED | SKIPPED_DEMO | SKIPPED_NO_RECIPIENT */
    @Column(name = "email_status", nullable = false, length = 20)
    private String emailStatus;

    @Column(name = "email_attempts", nullable = false)
    private Integer emailAttempts = 0;

    @Column(name = "email_recipients", nullable = false)
    private Integer emailRecipients = 0;

    @Column(name = "email_error", length = 500)
    private String emailError;

    @Column(name = "emailed_at")
    private LocalDateTime emailedAt;
}
