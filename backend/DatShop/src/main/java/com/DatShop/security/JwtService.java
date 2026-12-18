package com.DatShop.security;

import com.DatShop.config.JwtProperties;
import com.DatShop.model.User;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Base64;
import java.util.Date;
import javax.crypto.SecretKey;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Component;

@Component
public class JwtService {

    /** Credentials version: User.credentialsChangedAt in epoch millis when the token was issued (0 = never changed). */
    static final String CREDENTIALS_VERSION_CLAIM = "cv";

    private final SecretKey signingKey;
    private final long expirationMs;

    public JwtService(JwtProperties properties) {
        if (properties.getSecret() == null || properties.getSecret().isBlank()) {
            throw new IllegalStateException(
                    "JWT secret is not configured. Set JWT_SECRET or app.jwt.secret in application-local.properties.");
        }
        if (properties.getExpirationMs() < 1_000L) {
            throw new IllegalStateException("JWT expiration must be at least 1000 milliseconds.");
        }
        this.signingKey = buildSigningKey(properties.getSecret().trim());
        this.expirationMs = properties.getExpirationMs();
    }

    public String generateToken(User user) {
        Date issuedAt = new Date();
        Date expiration = new Date(issuedAt.getTime() + expirationMs);
        return Jwts.builder()
                .subject(user.getUsername())
                .claim(CREDENTIALS_VERSION_CLAIM, credentialsVersion(user))
                .issuedAt(issuedAt)
                .expiration(expiration)
                .signWith(signingKey)
                .compact();
    }

    public String extractUsername(String token) {
        return parseClaims(token).getSubject();
    }

    public boolean isTokenValid(String token, UserDetails userDetails) {
        Claims claims = parseClaims(token);
        String subject = claims.getSubject();
        if (subject == null || !subject.equals(userDetails.getUsername())) {
            return false;
        }
        Object version = claims.get(CREDENTIALS_VERSION_CLAIM);
        if (version instanceof Number number && userDetails instanceof CustomUserDetails custom) {
            // Exact: any credential revocation after issuance changes the version, even within the same second.
            return number.longValue() == credentialsVersion(custom.getUser());
        }
        // Tokens issued before the "cv" claim existed: second-precision check.
        return issuedAfterCredentialChange(claims.getIssuedAt(), userDetails);
    }

    static long credentialsVersion(User user) {
        LocalDateTime changedAt = user.getCredentialsChangedAt();
        return changedAt == null ? 0L : changedAt.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
    }

    /** A credential revocation sets User.credentialsChangedAt; tokens issued in an earlier second stop working. */
    static boolean issuedAfterCredentialChange(Date issuedAt, UserDetails userDetails) {
        if (!(userDetails instanceof CustomUserDetails custom)) {
            return true;
        }
        LocalDateTime changedAt = custom.getUser().getCredentialsChangedAt();
        if (changedAt == null) {
            return true;
        }
        if (issuedAt == null) {
            return false;
        }
        long changedEpochSecond = changedAt.atZone(ZoneId.systemDefault()).toEpochSecond();
        return issuedAt.getTime() / 1_000L >= changedEpochSecond;
    }

    public long getExpiresInSeconds() {
        return expirationMs / 1_000L;
    }

    private Claims parseClaims(String token) {
        return Jwts.parser()
                .verifyWith(signingKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    private static SecretKey buildSigningKey(String base64Secret) {
        byte[] keyBytes;
        try {
            keyBytes = Base64.getDecoder().decode(base64Secret);
        } catch (IllegalArgumentException ex) {
            throw new IllegalStateException("JWT secret must be Base64-encoded.", ex);
        }
        if (keyBytes.length < 32) {
            throw new IllegalStateException("JWT secret must decode to at least 32 bytes (256 bits).");
        }
        return Keys.hmacShaKeyFor(keyBytes);
    }
}
