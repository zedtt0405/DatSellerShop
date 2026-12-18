package com.DatShop.security;

import com.DatShop.exception.ApiErrorWriter;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(JwtAuthenticationFilter.class);
    private static final String BEARER_PREFIX = "Bearer ";

    /** Returned while an ADMIN-assigned temporary password has not been changed. */
    static final String PASSWORD_CHANGE_REQUIRED = "Password change required";

    private final JwtService jwtService;
    private final CustomUserDetailsService userDetailsService;
    private final ApiErrorWriter errorWriter;

    public JwtAuthenticationFilter(
            JwtService jwtService, CustomUserDetailsService userDetailsService, ApiErrorWriter errorWriter) {
        this.jwtService = jwtService;
        this.userDetailsService = userDetailsService;
        this.errorWriter = errorWriter;
    }

    /** The only calls allowed while a temporary password is pending: read self and the two change-password APIs. */
    static boolean allowedWhilePasswordChangeRequired(String method, String path) {
        return ("GET".equals(method) && "/api/auth/me".equals(path))
                || ("POST".equals(method) && "/api/auth/change-password".equals(path))
                || ("PUT".equals(method) && "/api/profile/password".equals(path));
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header == null || !header.startsWith(BEARER_PREFIX)) {
            filterChain.doFilter(request, response);
            return;
        }

        String token = header.substring(BEARER_PREFIX.length()).trim();
        if (token.isEmpty()) {
            filterChain.doFilter(request, response);
            return;
        }

        try {
            String username = jwtService.extractUsername(token);
            if (username != null && SecurityContextHolder.getContext().getAuthentication() == null) {
                UserDetails userDetails = userDetailsService.loadUserByUsername(username);
                if (userDetails.isEnabled() && jwtService.isTokenValid(token, userDetails)) {
                    if (userDetails instanceof CustomUserDetails custom
                            && Boolean.TRUE.equals(custom.getUser().getMustChangePassword())
                            && !allowedWhilePasswordChangeRequired(request.getMethod(), request.getRequestURI())) {
                        errorWriter.write(response, HttpStatus.FORBIDDEN, PASSWORD_CHANGE_REQUIRED, request);
                        return;
                    }
                    UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
                            userDetails, null, userDetails.getAuthorities());
                    authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                    SecurityContextHolder.getContext().setAuthentication(authentication);
                }
            }
        } catch (JwtException | IllegalArgumentException | UsernameNotFoundException ex) {
            log.debug("JWT authentication skipped: {}", ex.getClass().getSimpleName());
        }

        filterChain.doFilter(request, response);
    }
}
