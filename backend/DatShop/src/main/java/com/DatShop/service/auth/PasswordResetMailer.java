package com.DatShop.service.auth;

import com.DatShop.config.PasswordResetProperties;
import com.DatShop.config.PasswordResetProperties.MailMode;
import jakarta.annotation.PostConstruct;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.util.Arrays;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.core.env.Environment;
import org.springframework.mail.MailAuthenticationException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

/**
 * Delivers the reset link. Never logs the link, token, password or message body.
 * SMTP: real delivery through spring.mail.* (e.g. Gmail with an App Password); the connection is checked at startup
 * and failures are logged without stopping the app. DISABLED sends nothing. OUTBOX is a test inbox on disk and
 * refuses to start under the "prod" profile.
 */
@Component
public class PasswordResetMailer {

    static final String SUBJECT = "DatSellerShop - Đặt lại mật khẩu";
    private static final Logger log = LoggerFactory.getLogger(PasswordResetMailer.class);

    private final PasswordResetProperties properties;
    private final ObjectProvider<JavaMailSender> mailSender;
    private final Environment environment;
    private final Clock clock;

    public PasswordResetMailer(
            PasswordResetProperties properties,
            ObjectProvider<JavaMailSender> mailSender,
            Environment environment,
            Clock clock) {
        this.properties = properties;
        this.mailSender = mailSender;
        this.environment = environment;
        this.clock = clock;
    }

    @PostConstruct
    void checkMode() {
        MailMode mode = properties.getMailMode();
        if (mode == MailMode.OUTBOX) {
            if (Arrays.asList(environment.getActiveProfiles()).contains("prod")) {
                throw new IllegalStateException(
                        "app.password-reset.mail-mode=OUTBOX is test-only and is refused under the prod profile.");
            }
            if (properties.getOutboxDir() == null || properties.getOutboxDir().isBlank()) {
                throw new IllegalStateException("app.password-reset.outbox-dir is required for OUTBOX mail mode.");
            }
            log.warn("Password reset email uses the TEST OUTBOX (files on disk). Do not use in production.");
        } else if (mode == MailMode.SMTP) {
            JavaMailSender sender = mailSender.getIfAvailable();
            if (sender == null) {
                throw new IllegalStateException("app.password-reset.mail-mode=SMTP needs spring.mail.host to be configured.");
            }
            testConnection(sender);
        } else {
            log.warn("Password reset email delivery is DISABLED: reset links will not be sent.");
        }
    }

    private void testConnection(JavaMailSender sender) {
        if (!(sender instanceof JavaMailSenderImpl impl)) {
            return;
        }
        if (isBlank(impl.getUsername()) || isBlank(impl.getPassword())) {
            log.error("SMTP mail mode: spring.mail.username or spring.mail.password is empty; emails will fail.");
            return;
        }
        try {
            impl.testConnection();
            log.info("SMTP connection OK ({}:{})", impl.getHost(), impl.getPort());
        } catch (MessagingException ex) {
            log.error("SMTP connection to {}:{} failed: {}", impl.getHost(), impl.getPort(), safeReason(ex));
        }
    }

    /** Returns true only when the message was accepted by the SMTP server or written to the test outbox. */
    public boolean send(String to, String fullName, String resetLink, long ttlMinutes) {
        try {
            switch (properties.getMailMode()) {
                case SMTP -> {
                    JavaMailSender sender = mailSender.getObject();
                    MimeMessage message = sender.createMimeMessage();
                    MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
                    helper.setFrom(properties.getMailFrom(), "DatSellerShop");
                    helper.setTo(to);
                    helper.setSubject(SUBJECT);
                    helper.setText(plainBody(fullName, resetLink, ttlMinutes), htmlBody(fullName, resetLink, ttlMinutes));
                    sender.send(message);
                    log.info("Password reset email accepted by the SMTP server");
                    return true;
                }
                case OUTBOX -> {
                    Path dir = Path.of(properties.getOutboxDir());
                    Files.createDirectories(dir);
                    String eml = "From: " + properties.getMailFrom() + "\r\n"
                            + "To: " + to + "\r\n"
                            + "Subject: " + SUBJECT + "\r\n"
                            + "Date: " + clock.instant() + "\r\n"
                            + "Content-Type: text/html; charset=UTF-8\r\n\r\n"
                            + htmlBody(fullName, resetLink, ttlMinutes);
                    Path file = dir.resolve(clock.millis() + "-" + UUID.randomUUID() + ".eml");
                    Files.writeString(file, eml, StandardCharsets.UTF_8);
                    log.info("Password reset email written to the test outbox");
                    return true;
                }
                default -> {
                    log.warn("Password reset requested but email delivery is disabled; nothing was sent");
                    return false;
                }
            }
        } catch (MessagingException | IOException | RuntimeException ex) {
            log.error("Password reset email was NOT delivered: {}", safeReason(ex));
            return false;
        }
    }

    static String plainBody(String fullName, String link, long ttlMinutes) {
        return "Xin chào " + fullName + ",\n\n"
                + "Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản DatSellerShop của bạn.\n"
                + "Mở liên kết sau trong " + ttlMinutes + " phút để đặt mật khẩu mới (chỉ dùng được một lần):\n\n"
                + link + "\n\n"
                + "Nếu bạn không yêu cầu, hãy bỏ qua email này. Mật khẩu hiện tại vẫn giữ nguyên.\n";
    }

    static String htmlBody(String fullName, String link, long ttlMinutes) {
        String name = HtmlUtils.htmlEscape(fullName == null ? "" : fullName);
        String href = HtmlUtils.htmlEscape(link);
        return """
                <!DOCTYPE html>
                <html lang="vi"><head><meta charset="UTF-8"><title>DatSellerShop - Đặt lại mật khẩu</title></head>
                <body style="margin:0;padding:0;background:#f5f5f5;font-family:Arial,Helvetica,sans-serif;color:#111111;">
                  <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="background:#f5f5f5;padding:24px 0;">
                    <tr><td align="center">
                      <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%%;background:#ffffff;border:1px solid #e6e6e6;">
                        <tr><td style="background:#111111;padding:20px 28px;color:#ffffff;font-size:20px;font-weight:bold;">
                          DatSellerShop <span style="color:#B6FF00;">&#9632;</span></td></tr>
                        <tr><td style="padding:28px;">
                          <h1 style="margin:0 0 16px;font-size:22px;">Đặt lại mật khẩu</h1>
                          <p style="margin:0 0 12px;font-size:15px;line-height:22px;">Xin chào %s,</p>
                          <p style="margin:0 0 20px;font-size:15px;line-height:22px;">Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản DatSellerShop của bạn. Bấm nút bên dưới để đặt mật khẩu mới.</p>
                          <p style="margin:0 0 24px;"><a href="%s" style="display:inline-block;background:#B6FF00;color:#111111;text-decoration:none;font-weight:bold;font-size:15px;padding:14px 24px;">Đặt lại mật khẩu</a></p>
                          <p style="margin:0 0 12px;font-size:13px;line-height:20px;color:#424242;">Liên kết có hiệu lực trong %d phút và chỉ dùng được một lần. Sau khi đổi, mọi phiên đăng nhập cũ sẽ bị đăng xuất.</p>
                          <p style="margin:0 0 12px;font-size:13px;line-height:20px;color:#424242;">Nếu nút không hoạt động, sao chép liên kết này vào trình duyệt:<br><a href="%s" style="color:#111111;word-break:break-all;">%s</a></p>
                          <p style="margin:0;font-size:13px;line-height:20px;color:#424242;">Nếu bạn không yêu cầu, hãy bỏ qua email này. Mật khẩu hiện tại vẫn giữ nguyên.</p>
                        </td></tr>
                      </table>
                    </td></tr>
                  </table>
                </body></html>
                """.formatted(name, href, ttlMinutes, href, href);
    }

    /** Exception type plus a short, credential-free hint. Never the message body or the token. */
    static String safeReason(Exception ex) {
        if (ex instanceof MailAuthenticationException
                || ex.getClass().getSimpleName().contains("AuthenticationFailed")
                || (ex.getCause() != null && ex.getCause().getClass().getSimpleName().contains("AuthenticationFailed"))) {
            return ex.getClass().getSimpleName()
                    + " (SMTP login rejected: check spring.mail.username and the 16-character Gmail App Password)";
        }
        Throwable root = ex;
        while (root.getCause() != null && root.getCause() != root) {
            root = root.getCause();
        }
        return ex.getClass().getSimpleName() + (root != ex ? " caused by " + root.getClass().getSimpleName() : "");
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
