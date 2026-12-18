package com.DatShop.dto.admin;

import com.DatShop.model.UserStatus;
import jakarta.validation.constraints.NotNull;

public record AccountStatusRequest(@NotNull UserStatus status) {
}
