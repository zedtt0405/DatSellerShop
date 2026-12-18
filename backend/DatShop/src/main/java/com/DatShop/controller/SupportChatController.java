package com.DatShop.controller;

import com.DatShop.dto.catalog.PageResponse;
import com.DatShop.dto.support.SupportDtos.AssignRequest;
import com.DatShop.dto.support.SupportDtos.ConversationDetail;
import com.DatShop.dto.support.SupportDtos.ConversationSummary;
import com.DatShop.dto.support.SupportDtos.MessageResponse;
import com.DatShop.dto.support.SupportDtos.SendMessageRequest;
import com.DatShop.dto.support.SupportDtos.StaffSummary;
import com.DatShop.model.RoleName;
import com.DatShop.model.SupportStatus;
import com.DatShop.model.User;
import com.DatShop.service.CurrentUserService;
import com.DatShop.service.support.SupportChatService;
import com.DatShop.service.support.SupportEventHub;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Support chat API. Roles are enforced here and again per conversation in {@link SupportChatService}.
 *  /api/support/**        CUSTOMER (own chats)
 *  /api/staff/support/**  STAFF or ADMIN (queue, assigned chats)
 *  /api/admin/support/**  ADMIN (every chat, assign)
 *  /api/support/events    any signed-in user: Server-Sent Events carrying ids/status only.
 */
@Tag(name = "Support Chat")
@RestController
public class SupportChatController {

    private final SupportChatService chat;
    private final SupportEventHub hub;
    private final CurrentUserService currentUserService;

    public SupportChatController(SupportChatService chat, SupportEventHub hub, CurrentUserService currentUserService) {
        this.chat = chat;
        this.hub = hub;
        this.currentUserService = currentUserService;
    }

    private User me(Authentication authentication) {
        return currentUserService.requireUserWithRoles(authentication);
    }

    // ---------- events ----------

    @Operation(summary = "Support chat events (SSE)", description = "Signed-in users. Events: ready, support {type, conversationId, status, assignedStaffId}.")
    @GetMapping(path = "/api/support/events", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter events(Authentication authentication) {
        User user = me(authentication);
        boolean staff = user.getRoles().stream().anyMatch(r -> r.getName() == RoleName.STAFF || r.getName() == RoleName.ADMIN);
        return hub.register(user.getId(), staff);
    }

    // ---------- customer ----------

    @Operation(summary = "Latest own conversation (null when none)")
    @PreAuthorize("hasRole('CUSTOMER')")
    @GetMapping("/api/support/conversation")
    public ResponseEntity<ConversationDetail> current(Authentication authentication) {
        ConversationDetail detail = chat.current(me(authentication));
        return detail == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(detail);
    }

    @Operation(summary = "Open the current conversation or start a new one")
    @PreAuthorize("hasRole('CUSTOMER')")
    @PostMapping("/api/support/conversation")
    public ConversationDetail open(Authentication authentication) {
        return chat.openOrCreate(me(authentication));
    }

    @Operation(summary = "Own conversations, newest first")
    @PreAuthorize("hasRole('CUSTOMER')")
    @GetMapping("/api/support/conversations")
    public List<ConversationSummary> mine(Authentication authentication) {
        return chat.mine(me(authentication));
    }

    // ---------- shared (access checked per conversation) ----------

    @Operation(summary = "Conversation with its latest 200 messages")
    @GetMapping({"/api/support/conversations/{id}", "/api/staff/support/conversations/{id}"})
    @PreAuthorize("hasAnyRole('CUSTOMER','STAFF','ADMIN')")
    public ConversationDetail get(@PathVariable Long id, Authentication authentication) {
        return chat.get(me(authentication), id);
    }

    @Operation(summary = "Send a plain-text message (max 2000 chars, 20 per minute)")
    @PostMapping({"/api/support/conversations/{id}/messages", "/api/staff/support/conversations/{id}/messages"})
    @PreAuthorize("hasAnyRole('CUSTOMER','STAFF','ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    public MessageResponse send(
            @PathVariable Long id, @Valid @RequestBody SendMessageRequest request, Authentication authentication) {
        return chat.send(me(authentication), id, request.content());
    }

    @Operation(summary = "Mark the conversation as read")
    @PostMapping({"/api/support/conversations/{id}/read", "/api/staff/support/conversations/{id}/read"})
    @PreAuthorize("hasAnyRole('CUSTOMER','STAFF','ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void read(@PathVariable Long id, Authentication authentication) {
        chat.markRead(me(authentication), id);
    }

    // ---------- staff ----------

    @Operation(summary = "Waiting chats without an assignee")
    @PreAuthorize("hasAnyRole('STAFF','ADMIN')")
    @GetMapping("/api/staff/support/queue")
    public List<ConversationSummary> queue(Authentication authentication) {
        return chat.queue(me(authentication));
    }

    @Operation(summary = "Open chats assigned to me")
    @PreAuthorize("hasAnyRole('STAFF','ADMIN')")
    @GetMapping("/api/staff/support/mine")
    public List<ConversationSummary> assigned(Authentication authentication) {
        return chat.assignedTo(me(authentication));
    }

    @Operation(summary = "Badge counts: waiting chats, my open chats, my unread messages")
    @PreAuthorize("hasAnyRole('STAFF','ADMIN')")
    @GetMapping("/api/staff/support/summary")
    public StaffSummary summary(Authentication authentication) {
        return chat.staffSummary(me(authentication));
    }

    @Operation(summary = "Claim a waiting chat", description = "Atomic: exactly one concurrent caller wins, others get 409.")
    @PreAuthorize("hasAnyRole('STAFF','ADMIN')")
    @PostMapping("/api/staff/support/conversations/{id}/claim")
    public ConversationDetail claim(@PathVariable Long id, Authentication authentication) {
        return chat.claim(me(authentication), id);
    }

    @Operation(summary = "Return an assigned chat to the waiting queue")
    @PreAuthorize("hasAnyRole('STAFF','ADMIN')")
    @PostMapping("/api/staff/support/conversations/{id}/release")
    public ConversationDetail release(@PathVariable Long id, Authentication authentication) {
        return chat.release(me(authentication), id);
    }

    @Operation(summary = "Close a chat (assigned staff or ADMIN)")
    @PreAuthorize("hasAnyRole('STAFF','ADMIN')")
    @PostMapping("/api/staff/support/conversations/{id}/close")
    public ConversationDetail close(@PathVariable Long id, Authentication authentication) {
        return chat.close(me(authentication), id);
    }

    // ---------- admin ----------

    @Operation(summary = "All chats (optional status filter)")
    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/api/admin/support/conversations")
    public PageResponse<ConversationSummary> all(
            @RequestParam(required = false) SupportStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "30") int size,
            Authentication authentication) {
        return chat.adminList(me(authentication), status, page, size);
    }

    @Operation(summary = "Assign or transfer a chat to a STAFF/ADMIN account")
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/api/admin/support/conversations/{id}/assign")
    public ConversationDetail assign(
            @PathVariable Long id, @Valid @RequestBody AssignRequest request, Authentication authentication) {
        return chat.assign(me(authentication), id, request.staffId());
    }
}
