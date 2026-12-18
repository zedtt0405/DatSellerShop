package com.DatShop.config;

import java.time.Duration;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.password-reset")
@Getter
@Setter
public class PasswordResetProperties {

    public enum MailMode {
        /** No email is sent; a warning without the token is logged. Default. */
        DISABLED,
        /** Real delivery through spring.mail.* (JavaMailSender). */
        SMTP,
        /** TEST ONLY: writes each email as a .eml file into outboxDir. Refused under the "prod" profile. */
        OUTBOX
    }

    private MailMode mailMode = MailMode.DISABLED;

    /** Directory for OUTBOX mode. Keep it outside Git. */
    private String outboxDir = "";

    private String mailFrom = "no-reply@datsellershop.local";

    /** Frontend origin used to build the reset link, without trailing slash. */
    private String frontendBaseUrl = "http://localhost:5173";

    private Duration tokenTtl = Duration.ofMinutes(30);

    /** Requests allowed per email address and per client IP inside {@link #window}. */
    private int perEmailLimit = 3;
    private int perIpLimit = 10;
    private Duration window = Duration.ofMinutes(15);
}
