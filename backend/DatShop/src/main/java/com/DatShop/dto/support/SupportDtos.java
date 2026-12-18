package com.DatShop.dto.support;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;
import java.util.List;

/** Request/response shapes of the support chat. Message text is plain text; clients render it as text. */
public final class SupportDtos {

    private SupportDtos() {
    }

    public static final int MAX_MESSAGE_LENGTH = 2000;

    public record SendMessageRequest(@NotBlank @Size(max = MAX_MESSAGE_LENGTH) String content) {
    }

    public record AssignRequest(@NotNull Long staffId) {
    }

    public record Person(Long id, String username, String fullName) {
    }

    public record ConversationSummary(
            Long id,
            String status,
            Person customer,
            Person assignedStaff,
            LocalDateTime createdAt,
            LocalDateTime lastMessageAt,
            LocalDateTime closedAt,
            String lastMessagePreview,
            long unreadCount) {
    }

    public record MessageResponse(
            Long id, String senderRole, String senderName, boolean mine, String content, LocalDateTime createdAt) {
    }

    /** otherLastReadAt: when the other side last read the chat (drives "Đã xem"). */
    public record ConversationDetail(
            ConversationSummary conversation,
            List<MessageResponse> messages,
            LocalDateTime otherLastReadAt,
            boolean canReply) {
    }

    public record StaffSummary(long waitingCount, long myOpenCount, long myUnreadCount) {
    }
}
