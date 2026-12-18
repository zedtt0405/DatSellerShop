package com.DatShop.dto.admin;

import com.DatShop.model.RoleName;
import jakarta.validation.constraints.NotNull;

/** Replaces the account role set with exactly this one role. */
public record AccountRoleRequest(@NotNull RoleName role) {
}
