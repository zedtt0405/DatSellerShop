package com.DatShop.dto.admin;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Fields ADMIN may edit on a STAFF account. Username, password, roles and status are separate. */
public record StaffUpdateRequest(
        @NotBlank @Email @Size(max = 100) String email,
        @NotBlank @Size(max = 100) String fullName,
        @Size(max = 20) @Pattern(regexp = "^[0-9+\\-\\s]{8,20}$") String phoneNumber) {
}
