package com.DatShop.service;

import com.DatShop.dto.admin.AccountAuditResponse;
import com.DatShop.dto.admin.AccountResponse;
import com.DatShop.dto.admin.AdminPasswordResetRequest;
import com.DatShop.exception.BusinessRuleException;
import com.DatShop.exception.ResourceNotFoundException;
import com.DatShop.model.AccountAuditLog;
import com.DatShop.model.RoleName;
import com.DatShop.model.User;
import com.DatShop.model.UserStatus;
import com.DatShop.repository.AccountAuditLogRepository;
import com.DatShop.repository.UserRepository;
import com.DatShop.service.auth.PasswordResetService;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * ADMIN support actions on CUSTOMER/STAFF passwords. The ADMIN never sees the current password, its hash or a
 * reset token. A temporary password revokes every earlier JWT and forces a change at the next login.
 * Each action is written to account_audit_logs without any secret.
 */
@Service
public class AdminPasswordService {

    public static final String ACTION_TEMP_PASSWORD = "ADMIN_SET_TEMP_PASSWORD";
    public static final String ACTION_RESET_LINK_SENT = "ADMIN_SENT_RESET_LINK";
    public static final String ACTION_RESET_LINK_FAILED = "ADMIN_RESET_LINK_NOT_SENT";

    static final String NOT_FOUND = "Account not found";
    static final String SELF = "Use your own profile to change your password";
    static final String ADMIN_TARGET = "ADMIN passwords cannot be reset with this support tool";
    static final String NOT_ELIGIBLE = "Only CUSTOMER or STAFF accounts can be reset here";
    static final String MISMATCH = "New password and confirmation do not match";
    static final String NOT_ACTIVE = "Account is not active";

    private final UserRepository userRepository;
    private final AccountAuditLogRepository auditRepository;
    private final PasswordEncoder passwordEncoder;
    private final PasswordResetService passwordResetService;

    public AdminPasswordService(
            UserRepository userRepository,
            AccountAuditLogRepository auditRepository,
            PasswordEncoder passwordEncoder,
            PasswordResetService passwordResetService) {
        this.userRepository = userRepository;
        this.auditRepository = auditRepository;
        this.passwordEncoder = passwordEncoder;
        this.passwordResetService = passwordResetService;
    }

    @Transactional
    public AccountResponse setTemporaryPassword(User actor, Long targetId, AdminPasswordResetRequest request) {
        if (!request.newPassword().equals(request.confirmPassword())) {
            throw new BusinessRuleException(MISMATCH);
        }
        userRepository.findByIdForUpdate(targetId).orElseThrow(() -> new ResourceNotFoundException(NOT_FOUND));
        User target = requireSupportTarget(actor, targetId);
        target.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        target.setCredentialsChangedAt(LocalDateTime.now());
        target.setMustChangePassword(true);
        audit(actor, target, ACTION_TEMP_PASSWORD);
        AccountResponse response = AccountManagementService.toResponse(target);
        // Flushes the user first, then makes old email links unusable.
        passwordResetService.invalidateOpenTokens(target.getId());
        return response;
    }

    /** Sends the normal self-service reset email. Returns whether SMTP really accepted it. */
    @Transactional
    public boolean sendResetLink(User actor, Long targetId) {
        User target = requireSupportTarget(actor, targetId);
        if (target.getStatus() != UserStatus.ACTIVE) {
            throw new BusinessRuleException(NOT_ACTIVE);
        }
        boolean sent = passwordResetService.requestReset(target.getEmail(), "admin:" + actor.getId());
        audit(actor, target, sent ? ACTION_RESET_LINK_SENT : ACTION_RESET_LINK_FAILED);
        return sent;
    }

    @Transactional(readOnly = true)
    public List<AccountAuditResponse> audit(Long targetId) {
        return auditRepository.findTop50ByTargetUserIdOrderByCreatedAtDescIdDesc(targetId).stream()
                .map(log -> new AccountAuditResponse(
                        log.getId(), log.getCreatedAt(), log.getActorUsername(), log.getTargetUsername(), log.getAction()))
                .toList();
    }

    private User requireSupportTarget(User actor, Long targetId) {
        if (actor.getId().equals(targetId)) {
            throw new BusinessRuleException(SELF);
        }
        User target = userRepository.findWithRolesById(targetId)
                .orElseThrow(() -> new ResourceNotFoundException(NOT_FOUND));
        boolean admin = target.getRoles().stream().anyMatch(role -> role.getName() == RoleName.ADMIN);
        if (admin) {
            throw new BusinessRuleException(ADMIN_TARGET);
        }
        boolean supported = target.getRoles().stream()
                .anyMatch(role -> role.getName() == RoleName.CUSTOMER || role.getName() == RoleName.STAFF);
        if (!supported) {
            throw new BusinessRuleException(NOT_ELIGIBLE);
        }
        return target;
    }

    private void audit(User actor, User target, String action) {
        AccountAuditLog log = new AccountAuditLog();
        log.setActorUserId(actor.getId());
        log.setActorUsername(actor.getUsername());
        log.setTargetUserId(target.getId());
        log.setTargetUsername(target.getUsername());
        log.setAction(action);
        auditRepository.save(log);
    }
}
