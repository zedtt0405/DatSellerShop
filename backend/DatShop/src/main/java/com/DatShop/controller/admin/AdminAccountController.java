package com.DatShop.controller.admin;

import com.DatShop.dto.admin.AccountAuditResponse;
import com.DatShop.dto.admin.AccountResponse;
import com.DatShop.dto.admin.AdminPasswordResetRequest;
import com.DatShop.dto.admin.AccountRoleRequest;
import com.DatShop.dto.admin.AccountStatusRequest;
import com.DatShop.dto.admin.StaffCreateRequest;
import com.DatShop.dto.admin.StaffUpdateRequest;
import com.DatShop.dto.catalog.PageResponse;
import com.DatShop.model.RoleName;
import com.DatShop.model.UserStatus;
import com.DatShop.service.AccountManagementService;
import com.DatShop.service.AdminPasswordService;
import com.DatShop.service.CurrentUserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Admin Accounts")
@RestController
@RequestMapping("/api/admin/accounts")
@PreAuthorize("hasRole('ADMIN')")
public class AdminAccountController {

    private final AccountManagementService accountService;
    private final CurrentUserService currentUserService;
    private final AdminPasswordService adminPasswordService;

    public AdminAccountController(
            AccountManagementService accountService,
            CurrentUserService currentUserService,
            AdminPasswordService adminPasswordService) {
        this.accountService = accountService;
        this.currentUserService = currentUserService;
        this.adminPasswordService = adminPasswordService;
    }

    @Operation(
            summary = "Set a temporary password for a CUSTOMER/STAFF account",
            description = "ADMIN only. Not your own account and never another ADMIN (400). The password is BCrypt-hashed, "
                    + "every earlier JWT and reset link stops working, and the user must change it at the next login. "
                    + "Audited without the password.")
    @PostMapping("/{id}/password")
    public AccountResponse setTemporaryPassword(
            @PathVariable Long id, @Valid @RequestBody AdminPasswordResetRequest request, Authentication authentication) {
        return adminPasswordService.setTemporaryPassword(currentUserService.requireUser(authentication), id, request);
    }

    @Operation(
            summary = "Email the user a self-service reset link",
            description = "ADMIN only, CUSTOMER/STAFF targets. Uses the normal reset email; no password is emailed. "
                    + "sent=false means SMTP did not accept the message.")
    @PostMapping("/{id}/password-reset-link")
    public Map<String, Boolean> sendResetLink(@PathVariable Long id, Authentication authentication) {
        return Map.of("sent", adminPasswordService.sendResetLink(currentUserService.requireUser(authentication), id));
    }

    @Operation(summary = "Account audit trail", description = "ADMIN only. Latest 50 support actions on this account.")
    @GetMapping("/{id}/audit")
    public List<AccountAuditResponse> audit(@PathVariable Long id) {
        return adminPasswordService.audit(id);
    }

    @Operation(summary = "List accounts", description = "ADMIN only. Optional role, status and q filters.")
    @GetMapping
    public PageResponse<AccountResponse> list(
            @RequestParam(required = false) RoleName role,
            @RequestParam(required = false) UserStatus status,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return accountService.list(role, status, q, page, size);
    }

    @Operation(summary = "Get an account", description = "ADMIN only.")
    @GetMapping("/{id}")
    public AccountResponse get(@PathVariable Long id) {
        return accountService.get(id);
    }

    @Operation(summary = "Create a STAFF account", description = "ADMIN only. The role is always STAFF.")
    @PostMapping("/staff")
    @ResponseStatus(HttpStatus.CREATED)
    public AccountResponse createStaff(@Valid @RequestBody StaffCreateRequest request) {
        return accountService.createStaff(request);
    }

    @Operation(summary = "Update a STAFF account", description = "ADMIN only. email, fullName, phoneNumber.")
    @PatchMapping("/{id}")
    public AccountResponse updateStaff(@PathVariable Long id, @Valid @RequestBody StaffUpdateRequest request) {
        return accountService.updateStaff(id, request);
    }

    @Operation(
            summary = "Lock or unlock an account",
            description = "ADMIN only. Not your own account, and never the last active ADMIN (409). "
                    + "Applies at once to existing JWTs.")
    @PatchMapping("/{id}/status")
    public AccountResponse updateStatus(
            @PathVariable Long id, @Valid @RequestBody AccountStatusRequest request, Authentication authentication) {
        return accountService.updateStatus(currentUserService.requireUser(authentication).getId(), id, request.status());
    }

    @Operation(
            summary = "Set the account role",
            description = "ADMIN only. Replaces the role set with one of CUSTOMER, STAFF, ADMIN. Not your own "
                    + "account (400), never removes the last active ADMIN (409). Applies at once to existing JWTs.")
    @PutMapping("/{id}/role")
    public AccountResponse changeRole(
            @PathVariable Long id, @Valid @RequestBody AccountRoleRequest request, Authentication authentication) {
        return accountService.changeRole(currentUserService.requireUser(authentication).getId(), id, request.role());
    }
}
