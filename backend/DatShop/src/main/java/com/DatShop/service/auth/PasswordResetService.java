package com.DatShop.service.auth;

import com.DatShop.config.PasswordResetProperties;
import com.DatShop.exception.BusinessRuleException;
import com.DatShop.exception.TooManyRequestsException;
import com.DatShop.model.PasswordResetToken;
import com.DatShop.model.RoleName;
import com.DatShop.model.User;
import com.DatShop.model.UserStatus;
import com.DatShop.repository.PasswordResetTokenRepository;
import com.DatShop.repository.UserRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Optional;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Forgot-password flow for CUSTOMER and STAFF accounts. The answer never reveals whether an email exists.
 * Tokens are 256-bit random values; only their SHA-256 hash is stored. A token works once, expires after
 * {@code app.password-reset.token-ttl}, and a successful reset invalidates JWTs issued before it.
 * Coexists with the public OTP flow in {@link com.DatShop.service.PasswordResetService}, hence the explicit bean name.
 */
@Service("passwordResetLinkService")
public class PasswordResetService {

    public static final String INVALID_TOKEN = "Reset link is invalid or has expired";
    static final String TOO_MANY = "Too many password reset requests. Try again later.";

    private final UserRepository userRepository;
    private final PasswordResetTokenRepository tokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final PasswordResetMailer mailer;
    private final PasswordResetProperties properties;
    private final Clock clock;
    private final RequestRateLimiter limiter;
    private final SecureRandom random = new SecureRandom();

    public PasswordResetService(
            UserRepository userRepository,
            PasswordResetTokenRepository tokenRepository,
            PasswordEncoder passwordEncoder,
            PasswordResetMailer mailer,
            PasswordResetProperties properties,
            Clock clock) {
        this.userRepository = userRepository;
        this.tokenRepository = tokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.mailer = mailer;
        this.properties = properties;
        this.clock = clock;
        this.limiter = new RequestRateLimiter(clock);
    }

    /**
     * Always completes silently for unknown, inactive or ADMIN accounts; only the rate limit is visible.
     * Returns true only when the email was really handed to SMTP (or the test outbox). Public callers must
     * not expose this value, because it would reveal whether the address exists.
     */
    @Transactional
    public boolean requestReset(String rawEmail, String clientIp) {
        String email = rawEmail == null ? "" : rawEmail.trim().toLowerCase(Locale.ROOT);
        if (!limiter.tryAcquire("ip:" + clientIp, properties.getPerIpLimit(), properties.getWindow())
                || !limiter.tryAcquire("email:" + sha256(email), properties.getPerEmailLimit(), properties.getWindow())) {
            throw new TooManyRequestsException(TOO_MANY);
        }
        Optional<User> found = userRepository.findWithRolesByEmail(email).filter(PasswordResetService::eligible);
        if (found.isEmpty()) {
            return false;
        }
        User user = found.get();
        LocalDateTime now = now();
        tokenRepository.invalidateOpenTokens(user.getId(), now);

        byte[] secret = new byte[32];
        random.nextBytes(secret);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(secret);

        PasswordResetToken entity = new PasswordResetToken();
        entity.setUser(user);
        entity.setTokenHash(sha256(token));
        entity.setExpiresAt(now.plus(properties.getTokenTtl()));
        tokenRepository.save(entity);

        String link = properties.getFrontendBaseUrl().replaceAll("/+$", "") + "/reset-password?token=" + token;
        return mailer.send(user.getEmail(), user.getFullName(), link, properties.getTokenTtl().toMinutes());
    }

    /** Makes every unused reset link of the user unusable (e.g. after an ADMIN sets a temporary password). */
    @Transactional
    public void invalidateOpenTokens(Long userId) {
        tokenRepository.invalidateOpenTokens(userId, now());
    }

    @Transactional
    public void resetPassword(String token, String newPassword) {
        PasswordResetToken entity = tokenRepository.findByTokenHashForUpdate(sha256(token == null ? "" : token.trim()))
                .orElseThrow(() -> new BusinessRuleException(INVALID_TOKEN));
        LocalDateTime now = now();
        if (entity.getUsedAt() != null || !entity.getExpiresAt().isAfter(now)) {
            throw new BusinessRuleException(INVALID_TOKEN);
        }
        User user = userRepository.findByIdForUpdate(entity.getUser().getId())
                .orElseThrow(() -> new BusinessRuleException(INVALID_TOKEN));
        User withRoles = userRepository.findWithRolesById(user.getId()).orElse(user);
        if (!eligible(withRoles)) {
            throw new BusinessRuleException(INVALID_TOKEN);
        }
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        user.setCredentialsChangedAt(now);
        user.setMustChangePassword(false);
        tokenRepository.invalidateOpenTokens(user.getId(), now);
    }

    public static boolean eligible(User user) {
        if (user.getStatus() != UserStatus.ACTIVE) {
            return false;
        }
        boolean admin = user.getRoles().stream().anyMatch(role -> role.getName() == RoleName.ADMIN);
        boolean customerOrStaff = user.getRoles().stream()
                .anyMatch(role -> role.getName() == RoleName.CUSTOMER || role.getName() == RoleName.STAFF);
        return customerOrStaff && !admin;
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock.withZone(ZoneId.systemDefault()));
    }

    static String sha256(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }
}
