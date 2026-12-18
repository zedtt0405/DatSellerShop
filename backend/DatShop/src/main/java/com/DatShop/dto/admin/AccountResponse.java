package com.DatShop.dto.admin;

import com.DatShop.model.UserStatus;
import java.time.LocalDateTime;
import java.util.List;

/** Admin view of any account. passwordHash is never included. */
public record AccountResponse(
        Long id,
        String username,
        String email,
        String fullName,
        String phoneNumber,
        UserStatus status,
        List<String> roles,
        boolean mustChangePassword,
        LocalDateTime createdAt,
        LocalDateTime updatedAt) {
}
