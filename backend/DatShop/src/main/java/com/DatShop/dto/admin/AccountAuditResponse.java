package com.DatShop.dto.admin;

import java.time.LocalDateTime;

public record AccountAuditResponse(
        Long id, LocalDateTime createdAt, String actorUsername, String targetUsername, String action) {
}
