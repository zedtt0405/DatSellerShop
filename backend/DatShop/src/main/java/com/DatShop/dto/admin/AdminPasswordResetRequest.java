package com.DatShop.dto.admin;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Temporary password chosen by an ADMIN. Never logged or stored outside the BCrypt hash. */
public record AdminPasswordResetRequest(
        @NotBlank @Size(min = 8, max = 72) String newPassword,
        @NotBlank @Size(min = 8, max = 72) String confirmPassword) {
}
