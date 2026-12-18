package com.DatShop.controller;

import com.DatShop.dto.auth.AuthResponse;
import com.DatShop.dto.auth.ChangePasswordRequest;
import com.DatShop.dto.auth.CurrentUserResponse;
import com.DatShop.dto.auth.ForgotPasswordRequest;
import com.DatShop.dto.auth.LoginRequest;
import com.DatShop.dto.auth.RegisterRequest;
import com.DatShop.dto.auth.ResetPasswordRequest;
import com.DatShop.dto.auth.TokenPasswordResetRequest;
import com.DatShop.exception.ApiError;
import com.DatShop.service.AuthService;
import com.DatShop.service.PasswordResetService;
import java.util.Map;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Stateless access tokens are not revoked on the server.
 * Logout means the client deletes the stored access token.
 */
@Tag(name = "Authentication")
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final PasswordResetService passwordResetService;
    private final com.DatShop.service.auth.PasswordResetService passwordResetLinkService;

    public AuthController(
            AuthService authService,
            PasswordResetService passwordResetService,
            com.DatShop.service.auth.PasswordResetService passwordResetLinkService) {
        this.authService = authService;
        this.passwordResetService = passwordResetService;
        this.passwordResetLinkService = passwordResetLinkService;
    }

    @Operation(summary = "Register a customer account")
    @SecurityRequirements
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "Customer created"),
            @ApiResponse(responseCode = "400", description = "Validation error or unknown field",
                    content = @Content(schema = @Schema(implementation = ApiError.class))),
            @ApiResponse(responseCode = "409", description = "Username or email already exists",
                    content = @Content(schema = @Schema(implementation = ApiError.class))),
            @ApiResponse(responseCode = "500", description = "Unexpected error",
                    content = @Content(schema = @Schema(implementation = ApiError.class)))
    })
    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public CurrentUserResponse register(@Valid @RequestBody RegisterRequest request) {
        return authService.register(request);
    }

    @Operation(summary = "Log in and receive a JWT access token")
    @SecurityRequirements
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Authenticated"),
            @ApiResponse(responseCode = "400", description = "Validation error or unknown field",
                    content = @Content(schema = @Schema(implementation = ApiError.class))),
            @ApiResponse(responseCode = "401", description = "Invalid username or password",
                    content = @Content(schema = @Schema(implementation = ApiError.class)))
    })
    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

    @Operation(summary = "Get the authenticated user")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Current user"),
            @ApiResponse(responseCode = "401", description = "Missing, invalid, or inactive token",
                    content = @Content(schema = @Schema(implementation = ApiError.class))),
            @ApiResponse(responseCode = "403", description = "Authenticated but not allowed",
                    content = @Content(schema = @Schema(implementation = ApiError.class)))
    })
    @GetMapping("/me")
    public CurrentUserResponse me(Authentication authentication) {
        return authService.currentUser(authentication.getName());
    }

    @Operation(summary = "Change password for the authenticated user")
    @PostMapping("/change-password")
    public Map<String, String> changePassword(
            Authentication authentication,
            @Valid @RequestBody ChangePasswordRequest request) {
        authService.changePassword(authentication.getName(), request);
        return Map.of("message", "Đổi mật khẩu thành công.");
    }

    @Operation(summary = "Request a password reset OTP email")
    @SecurityRequirements
    @PostMapping("/forgot-password")
    public Map<String, String> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        passwordResetService.sendResetOtp(request.email());
        return Map.of("message", "Nếu email tồn tại trong hệ thống, mã xác thực gồm 6 chữ số đã được gửi tới hộp thư của bạn.");
    }

    @Operation(summary = "Reset password with email OTP")
    @SecurityRequirements
    @PostMapping("/reset-password")
    public Map<String, String> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        passwordResetService.resetPassword(request.email(), request.otp(), request.newPassword());
        return Map.of("message", "Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.");
    }

    @Operation(
            summary = "Reset password with an emailed one-time link token",
            description = "Used by the link an ADMIN sends from account support. Separate from the OTP flow. "
                    + "The token works once; a successful reset revokes earlier JWTs.")
    @SecurityRequirements
    @ApiResponses({
            @ApiResponse(responseCode = "204", description = "Password changed"),
            @ApiResponse(responseCode = "400", description = "Invalid, used or expired token, or validation error",
                    content = @Content(schema = @Schema(implementation = ApiError.class)))
    })
    @PostMapping("/password/reset")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void resetPasswordWithToken(@Valid @RequestBody TokenPasswordResetRequest request) {
        passwordResetLinkService.resetPassword(request.token(), request.newPassword());
    }
}
