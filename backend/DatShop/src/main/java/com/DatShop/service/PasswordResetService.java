package com.DatShop.service;

import com.DatShop.exception.BusinessRuleException;
import com.DatShop.model.User;
import com.DatShop.model.UserStatus;
import com.DatShop.repository.UserRepository;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.io.UnsupportedEncodingException;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PasswordResetService {

    private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int OTP_EXPIRY_MINUTES = 10;
    private static final int MAX_ATTEMPTS = 5;

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JavaMailSender mailSender;
    private final String mailUsername;
    private final String mailFrom;
    private final String mailFromName;
    private final Map<String, OtpEntry> otpStore = new ConcurrentHashMap<>();

    public PasswordResetService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JavaMailSender mailSender,
            @Value("${spring.mail.username:}") String mailUsername,
            @Value("${app.mail.from:support@datsellershop.vn}") String mailFrom,
            @Value("${app.mail.from-name:DatSellerShop}") String mailFromName) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.mailSender = mailSender;
        this.mailUsername = mailUsername;
        this.mailFrom = mailFrom;
        this.mailFromName = mailFromName;
    }

    public void sendResetOtp(String rawEmail) {
        String email = rawEmail.trim().toLowerCase(Locale.ROOT);
        User user = userRepository.findByEmailIgnoreCase(email).orElse(null);
        if (user == null || user.getStatus() != UserStatus.ACTIVE) {
            return;
        }
        String otp = String.format("%06d", RANDOM.nextInt(1_000_000));
        otpStore.put(email, new OtpEntry(otp, Instant.now().plus(OTP_EXPIRY_MINUTES, ChronoUnit.MINUTES), 0));
        sendEmail(user.getEmail(), user.getFullName(), otp);
    }

    @Transactional
    public void resetPassword(String rawEmail, String otp, String newPassword) {
        String email = rawEmail.trim().toLowerCase(Locale.ROOT);
        OtpEntry entry = otpStore.get(email);
        if (entry == null || Instant.now().isAfter(entry.expiresAt())) {
            otpStore.remove(email);
            throw new BusinessRuleException("Mã xác thực không tồn tại hoặc đã hết hạn.");
        }
        if (entry.attempts() >= MAX_ATTEMPTS) {
            otpStore.remove(email);
            throw new BusinessRuleException("Bạn đã nhập sai mã quá nhiều lần. Vui lòng yêu cầu mã mới.");
        }
        if (!entry.otp().equals(otp.trim())) {
            otpStore.put(email, new OtpEntry(entry.otp(), entry.expiresAt(), entry.attempts() + 1));
            throw new BusinessRuleException("Mã xác thực không đúng.");
        }

        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new BusinessRuleException("Không tìm thấy tài khoản."));
        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new BusinessRuleException("Tài khoản hiện không hoạt động.");
        }

        user.setPasswordHash(passwordEncoder.encode(newPassword));
        // Revokes JWTs issued before the reset and ends any pending temporary password.
        user.setCredentialsChangedAt(LocalDateTime.now());
        user.setMustChangePassword(false);
        otpStore.remove(email);
    }

    private void sendEmail(String to, String fullName, String otp) {
        if (mailUsername == null || mailUsername.isBlank()) {
            throw new BusinessRuleException("Hệ thống chưa cấu hình email gửi đi.");
        }
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(mailFrom, mailFromName);
            helper.setReplyTo(mailFrom);
            helper.setTo(to);
            helper.setSubject("[DatSellerShop] Mã xác thực đặt lại mật khẩu");
            String html = """
                    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e6e6e6; padding: 24px;">
                      <h2 style="margin: 0 0 12px; color: #111111;">Đặt lại mật khẩu DatSellerShop</h2>
                      <p style="color: #424242; line-height: 1.6;">Xin chào <strong>%s</strong>,</p>
                      <p style="color: #424242; line-height: 1.6;">Mã xác thực (OTP) để đặt lại mật khẩu của bạn là:</p>
                      <div style="margin: 20px 0; padding: 14px; background: #111111; color: #b6ff00; font-size: 26px; font-weight: bold; letter-spacing: 6px; text-align: center;">
                        %s
                      </div>
                      <p style="color: #424242; font-size: 13px;">Mã có hiệu lực trong <strong>%d phút</strong>. Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email này.</p>
                    </div>
                    """.formatted(escapeHtml(fullName), otp, OTP_EXPIRY_MINUTES);
            helper.setText(html, true);
            mailSender.send(message);
        } catch (MessagingException | UnsupportedEncodingException ex) {
            log.error("Failed to send password reset email to {}", to, ex);
            throw new BusinessRuleException("Không gửi được email xác thực. Vui lòng thử lại sau.");
        }
    }

    private static String escapeHtml(String value) {
        if (value == null) {
            return "";
        }
        return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }

    private record OtpEntry(String otp, Instant expiresAt, int attempts) {
    }
}
