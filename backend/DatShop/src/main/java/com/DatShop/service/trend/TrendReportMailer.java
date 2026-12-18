package com.DatShop.service.trend;

import com.DatShop.config.TrendIntelProperties;
import jakarta.mail.internet.MimeMessage;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

/**
 * Sends the weekly trend report through the existing SMTP (spring.mail.*, same as password reset).
 * Mode DISABLED (default) sends nothing. Never logs addresses, credentials or the body.
 */
@Component
public class TrendReportMailer {

    public enum Outcome { SENT, DISABLED }

    private final TrendIntelProperties properties;
    private final ObjectProvider<JavaMailSender> mailSender;

    public TrendReportMailer(TrendIntelProperties properties, ObjectProvider<JavaMailSender> mailSender) {
        this.properties = properties;
        this.mailSender = mailSender;
    }

    public boolean enabled() {
        return "SMTP".equalsIgnoreCase(properties.getReportMailMode()) && mailSender.getIfAvailable() != null;
    }

    /** One message per recipient (no address leaks to other admins). Throws on any delivery failure. */
    public Outcome send(List<String> recipients, String subject, String text, String html) throws Exception {
        if (!enabled()) {
            return Outcome.DISABLED;
        }
        JavaMailSender sender = mailSender.getObject();
        for (String to : recipients) {
            MimeMessage message = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(properties.getReportMailFrom(), "DatSellerShop");
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(text, html);
            sender.send(message);
        }
        return Outcome.SENT;
    }
}
