package com.DatShop.config;

import java.time.Duration;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Tunables of the trend intelligence module (all thresholds are configurable, nothing is hardcoded in the rules).
 * Percentages are whole numbers: 15 means 15 %.
 */
@ConfigurationProperties(prefix = "app.trends.intel")
@Getter
@Setter
public class TrendIntelProperties {

    /** Region the 48 h sync and the public pages use by default. */
    private String region = "VN";

    /** Sync cadence. The scheduler ticks hourly and runs once per slot of this length (Asia/Ho_Chi_Minh). */
    private Duration syncInterval = Duration.ofHours(48);

    /** Turns the 48 h scheduler and the Monday report job on/off (manual actions still work). Off unless enabled. */
    private boolean schedulerEnabled = false;

    /** Real data older than this is labelled STALE. */
    private Duration staleAfter = Duration.ofDays(4);

    // ---------- trend status ----------
    /** Change ≥ this → RISING. */
    private double risePercent = 10;
    /** Drop ≥ this (and < fast) → DECLINING. */
    private double declinePercent = 15;
    /** Drop ≥ this → FAST_DECLINING. */
    private double fastDeclinePercent = 30;
    /** A step only counts as "down" for the streak when it drops at least this much. */
    private double stepDownPercent = 5;
    /** Consecutive down steps needed before a decline is confirmed (otherwise confidence is LOW). */
    private int minConsecutiveDeclines = 2;

    // ---------- inventory risk ----------
    /** Days of inventory above which stock is considered slow-moving. */
    private int slowDaysOfInventory = 60;
    /** Days of inventory above which stock is considered very slow-moving. */
    private int verySlowDaysOfInventory = 120;
    /** A product younger than this has too little sales history for a risk verdict. */
    private int minHistoryDays = 14;
    /** Fewer valid units than this in 30 days → sales evidence is weak (low confidence). */
    private int minUnitsForConfidence = 5;

    // ---------- forecast ----------
    /** Days of history the forecast uses. */
    private int forecastWindowDays = 28;
    /** Minimum units sold in the window to produce a forecast. */
    private int forecastMinUnits = 8;
    /** Minimum distinct days with sales in the window to produce a forecast. */
    private int forecastMinSaleDays = 4;

    // ---------- weekly report e-mail ----------
    /** DISABLED (default) | SMTP. Reuses spring.mail.* (the same SMTP as password reset). */
    private String reportMailMode = "DISABLED";
    private String reportMailFrom = "no-reply@datsellershop.local";
    /** Link put in notifications/e-mails. */
    private String frontendBaseUrl = "http://localhost:5173";
    /** Automatic e-mail retries per report (manual retry is always possible). */
    private int maxEmailAttempts = 3;
}
