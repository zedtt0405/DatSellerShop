package com.DatShop.service;

import com.DatShop.dto.admin.AccountResponse;
import com.DatShop.dto.admin.StaffCreateRequest;
import com.DatShop.dto.admin.StaffUpdateRequest;
import com.DatShop.dto.catalog.PageResponse;
import com.DatShop.exception.BusinessRuleException;
import com.DatShop.exception.ConflictException;
import com.DatShop.exception.DuplicateAccountException;
import com.DatShop.exception.ResourceNotFoundException;
import com.DatShop.model.Role;
import com.DatShop.model.RoleName;
import com.DatShop.model.User;
import com.DatShop.model.UserStatus;
import com.DatShop.repository.RoleRepository;
import com.DatShop.repository.UserRepository;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * ADMIN-only account management: staff accounts, role assignment and account locking.
 * Roles and status are read from the database on every request by the JWT filter, so changes apply
 * to tokens that were issued earlier.
 */
@Service
@Transactional(readOnly = true)
public class AccountManagementService {

    static final String NOT_FOUND = "Account not found";
    static final String SELF_ROLE = "You cannot change your own role";
    static final String SELF_STATUS = "You cannot change your own account status";
    static final String LAST_ADMIN = "At least one active ADMIN account must remain";
    static final String NOT_STAFF = "Only STAFF accounts can be edited here";

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;

    public AccountManagementService(
            UserRepository userRepository, RoleRepository roleRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.passwordEncoder = passwordEncoder;
    }

    public PageResponse<AccountResponse> list(RoleName role, UserStatus status, String q, int page, int size) {
        Page<User> result = userRepository.findAll(filter(role, status, q), ProductQuerySupport.pageable(page, size));
        return ProductQuerySupport.pageResponse(
                result, result.getContent().stream().map(AccountManagementService::toResponse).toList());
    }

    public AccountResponse get(Long id) {
        return toResponse(requireWithRoles(id));
    }

    @Transactional
    public AccountResponse createStaff(StaffCreateRequest request) {
        String username = request.username().trim();
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByUsername(username)) {
            throw new DuplicateAccountException("Username already exists");
        }
        if (userRepository.existsByEmail(email)) {
            throw new DuplicateAccountException("Email already exists");
        }
        User user = new User();
        user.setUsername(username);
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setFullName(request.fullName().trim());
        user.setPhoneNumber(blankToNull(request.phoneNumber()));
        user.setStatus(UserStatus.ACTIVE);
        user.setRoles(new HashSet<>(Set.of(role(RoleName.STAFF))));
        return toResponse(userRepository.save(user));
    }

    @Transactional
    public AccountResponse updateStaff(Long id, StaffUpdateRequest request) {
        lock(id);
        User user = requireWithRoles(id);
        if (!hasRole(user, RoleName.STAFF) || hasRole(user, RoleName.ADMIN)) {
            throw new BusinessRuleException(NOT_STAFF);
        }
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByEmailAndIdNot(email, id)) {
            throw new DuplicateAccountException("Email already exists");
        }
        user.setEmail(email);
        user.setFullName(request.fullName().trim());
        user.setPhoneNumber(blankToNull(request.phoneNumber()));
        return toResponse(user);
    }

    @Transactional
    public AccountResponse updateStatus(Long actorId, Long id, UserStatus status) {
        if (actorId.equals(id)) {
            throw new BusinessRuleException(SELF_STATUS);
        }
        lock(id);
        User user = requireWithRoles(id);
        if (status != UserStatus.ACTIVE && user.getStatus() == UserStatus.ACTIVE && hasRole(user, RoleName.ADMIN)) {
            assertAnotherActiveAdmin();
        }
        user.setStatus(status);
        return toResponse(user);
    }

    @Transactional
    public AccountResponse changeRole(Long actorId, Long id, RoleName newRole) {
        if (actorId.equals(id)) {
            throw new BusinessRuleException(SELF_ROLE);
        }
        lock(id);
        User user = requireWithRoles(id);
        if (newRole != RoleName.ADMIN && hasRole(user, RoleName.ADMIN) && user.getStatus() == UserStatus.ACTIVE) {
            assertAnotherActiveAdmin();
        }
        user.getRoles().clear();
        user.getRoles().add(role(newRole));
        return toResponse(user);
    }

    private void assertAnotherActiveAdmin() {
        if (userRepository.countActiveByRoleName(RoleName.ADMIN) <= 1) {
            throw new ConflictException(LAST_ADMIN);
        }
    }

    private void lock(Long id) {
        userRepository.findByIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException(NOT_FOUND));
    }

    private User requireWithRoles(Long id) {
        return userRepository.findWithRolesById(id).orElseThrow(() -> new ResourceNotFoundException(NOT_FOUND));
    }

    private Role role(RoleName name) {
        return roleRepository.findByName(name)
                .orElseThrow(() -> new IllegalStateException(name + " role is not configured"));
    }

    private static boolean hasRole(User user, RoleName name) {
        return user.getRoles().stream().anyMatch(role -> role.getName() == name);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    static AccountResponse toResponse(User user) {
        List<String> roles = user.getRoles().stream().map(role -> role.getName().name()).sorted().toList();
        return new AccountResponse(
                user.getId(),
                user.getUsername(),
                user.getEmail(),
                user.getFullName(),
                user.getPhoneNumber(),
                user.getStatus(),
                roles,
                Boolean.TRUE.equals(user.getMustChangePassword()),
                user.getCreatedAt(),
                user.getUpdatedAt());
    }

    private static Specification<User> filter(RoleName role, UserStatus status, String q) {
        return (root, query, cb) -> {
            var predicate = cb.conjunction();
            if (role != null) {
                Subquery<Long> subquery = query.subquery(Long.class);
                Root<User> subRoot = subquery.from(User.class);
                var roles = subRoot.join("roles");
                subquery.select(subRoot.get("id")).where(cb.and(
                        cb.equal(subRoot.get("id"), root.get("id")),
                        cb.equal(roles.get("name"), role)));
                predicate = cb.and(predicate, cb.exists(subquery));
            }
            if (status != null) {
                predicate = cb.and(predicate, cb.equal(root.get("status"), status));
            }
            if (q != null && !q.isBlank()) {
                String like = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
                predicate = cb.and(predicate, cb.or(
                        cb.like(cb.lower(root.get("username")), like),
                        cb.like(cb.lower(root.get("email")), like),
                        cb.like(cb.lower(root.get("fullName")), like),
                        cb.like(cb.lower(cb.coalesce(root.get("phoneNumber"), "")), like)));
            }
            return predicate;
        };
    }
}
