package com.DatShop.service.auth;

/** Exposes the package-private email template to tests in other packages. */
public final class PasswordResetMailerTestAccess {

    private PasswordResetMailerTestAccess() {
    }

    public static String html(String fullName, String link, long ttlMinutes) {
        return PasswordResetMailer.htmlBody(fullName, link, ttlMinutes);
    }
}
