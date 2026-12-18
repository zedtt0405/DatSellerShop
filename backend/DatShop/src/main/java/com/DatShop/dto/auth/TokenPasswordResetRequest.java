package com.DatShop.dto.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Body of the emailed reset-link flow. The public OTP flow uses {@link ResetPasswordRequest}. */
public record TokenPasswordResetRequest(
        @NotBlank @Size(min = 20, max = 100) String token,
        @NotBlank @Size(min = 8, max = 72) String newPassword) {
}
