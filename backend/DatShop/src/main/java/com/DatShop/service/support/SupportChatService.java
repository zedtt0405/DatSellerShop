package com.DatShop.service.support;

import com.DatShop.dto.catalog.PageResponse;
import com.DatShop.dto.support.SupportDtos;
import com.DatShop.dto.support.SupportDtos.ConversationDetail;
import com.DatShop.dto.support.SupportDtos.ConversationSummary;
import com.DatShop.dto.support.SupportDtos.MessageResponse;
import com.DatShop.dto.support.SupportDtos.Person;
import com.DatShop.dto.support.SupportDtos.StaffSummary;
import com.DatShop.exception.BusinessRuleException;
import com.DatShop.exception.ConflictException;
import com.DatShop.exception.ResourceNotFoundException;
import com.DatShop.exception.TooManyRequestsException;
import com.DatShop.model.RoleName;
import com.DatShop.model.SupportConversation;
import com.DatShop.model.SupportMessage;
import com.DatShop.model.SupportStatus;
import com.DatShop.model.User;
import com.DatShop.model.UserStatus;
import com.DatShop.repository.SupportConversationRepository;
import com.DatShop.repository.SupportMessageRepository;
import com.DatShop.repository.UserRepository;
import com.DatShop.service.auth.RequestRateLimiter;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumSet;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Customer support chat. Every read/write checks access here, not in the client:
 * CUSTOMER sees only own chats; STAFF sees the waiting queue and chats assigned to them; ADMIN sees all.
 * Claiming is a single conditional UPDATE so two staff members can never both win.
 */
@Service
@Transactional(readOnly = true)
public class SupportChatService {

    static final String NOT_FOUND = "Conversation not found";
    static final String ALREADY_TAKEN = "Conversation was already taken by another staff member";
    static final String CLOSED = "Conversation is closed";
    static final String CANNOT_REPLY = "You cannot reply to this conversation";
    static final String EMPTY = "Message must not be empty";
    static final String TOO_LONG = "Message is too long";
    static final String TOO_MANY = "Too many messages. Slow down.";
    static final String BAD_STAFF = "Target must be an active STAFF or ADMIN account";
    static final int HISTORY_LIMIT = 200;
    static final int MESSAGES_PER_MINUTE = 20;

    private final SupportConversationRepository conversations;
    private final SupportMessageRepository messages;
    private final UserRepository users;
    private final SupportEventHub hub;
    private final Clock clock;
    private final RequestRateLimiter limiter;

    public SupportChatService(
            SupportConversationRepository conversations,
            SupportMessageRepository messages,
            UserRepository users,
            SupportEventHub hub,
            Clock clock) {
        this.conversations = conversations;
        this.messages = messages;
        this.users = users;
        this.hub = hub;
        this.clock = clock;
        this.limiter = new RequestRateLimiter(clock);
    }

    // ---------------- customer ----------------

    /** Latest conversation of the customer (open or closed), or null when there is none. */
    public ConversationDetail current(User customer) {
        List<SupportConversation> mine = conversations.findTop20ByCustomer_IdOrderByIdDesc(customer.getId());
        return mine.isEmpty() ? null : detail(customer, mine.get(0));
    }

    public List<ConversationSummary> mine(User customer) {
        return conversations.findTop20ByCustomer_IdOrderByIdDesc(customer.getId()).stream()
                .map(c -> summary(customer, c))
                .toList();
    }

    /** Returns the open conversation or starts a new WAITING one. One open conversation per customer. */
    @Transactional
    public ConversationDetail openOrCreate(User customer) {
        users.findByIdForUpdate(customer.getId()).orElseThrow(() -> new ResourceNotFoundException(NOT_FOUND));
        SupportConversation conversation = conversations
                .findFirstByCustomer_IdAndStatusInOrderByIdDesc(
                        customer.getId(), EnumSet.of(SupportStatus.WAITING, SupportStatus.ASSIGNED))
                .orElse(null);
        if (conversation == null) {
            conversation = new SupportConversation();
            conversation.setCustomer(customer);
            conversation.setStatus(SupportStatus.WAITING);
            conversation.setLastMessageAt(now());
            conversation.setCustomerLastReadAt(now());
            conversation = conversations.save(conversation);
            publishAfterCommit("created", conversation);
        }
        return detail(customer, conversation);
    }

    // ---------------- shared ----------------

    public ConversationDetail get(User actor, Long id) {
        return detail(actor, requireViewable(actor, id));
    }

    @Transactional
    public MessageResponse send(User actor, Long id, String rawContent) {
        String content = clean(rawContent);
        if (!limiter.tryAcquire("msg:" + actor.getId(), MESSAGES_PER_MINUTE, Duration.ofMinutes(1))) {
            throw new TooManyRequestsException(TOO_MANY);
        }
        SupportConversation conversation = requireViewable(actor, id);
        if (!canReply(actor, conversation)) {
            throw new BusinessRuleException(conversation.getStatus() == SupportStatus.CLOSED ? CLOSED : CANNOT_REPLY);
        }
        LocalDateTime now = now();
        SupportMessage message = new SupportMessage();
        message.setConversation(conversation);
        message.setSender(actor);
        message.setSenderRole(roleOf(actor, conversation));
        message.setContent(content);
        message.setCreatedAt(now);
        messages.save(message);
        conversation.setLastMessageAt(now);
        if (isOwner(actor, conversation)) {
            conversation.setCustomerLastReadAt(now);
        } else {
            conversation.setStaffLastReadAt(now);
        }
        publishAfterCommit("message", conversation);
        return toMessage(actor, message);
    }

    @Transactional
    public void markRead(User actor, Long id) {
        SupportConversation conversation = requireViewable(actor, id);
        if (isOwner(actor, conversation)) {
            conversation.setCustomerLastReadAt(now());
        } else if (isAdmin(actor) || isAssignedTo(actor, conversation)) {
            conversation.setStaffLastReadAt(now());
        } else {
            return;
        }
        publishAfterCommit("read", conversation);
    }

    // ---------------- staff / admin ----------------

    public List<ConversationSummary> queue(User staff) {
        return conversations.findByStatusOrderByLastMessageAtAsc(SupportStatus.WAITING).stream()
                .map(c -> summary(staff, c))
                .toList();
    }

    public List<ConversationSummary> assignedTo(User staff) {
        return conversations.findByAssignedStaff_IdAndStatusOrderByLastMessageAtDesc(staff.getId(), SupportStatus.ASSIGNED)
                .stream()
                .map(c -> summary(staff, c))
                .toList();
    }

    public StaffSummary staffSummary(User staff) {
        List<ConversationSummary> mine = assignedTo(staff);
        long unread = mine.stream().mapToLong(ConversationSummary::unreadCount).sum();
        return new StaffSummary(conversations.countByStatus(SupportStatus.WAITING), mine.size(), unread);
    }

    @Transactional
    public ConversationDetail claim(User staff, Long id) {
        conversations.findById(id).orElseThrow(() -> new ResourceNotFoundException(NOT_FOUND));
        if (conversations.claim(id, staff.getId(), now()) != 1) {
            throw new ConflictException(ALREADY_TAKEN);
        }
        SupportConversation conversation = conversations.findDetailedById(id).orElseThrow();
        conversation.setStaffLastReadAt(now());
        publishAfterCommit("claimed", conversation);
        return detail(staff, conversation);
    }

    @Transactional
    public ConversationDetail release(User actor, Long id) {
        SupportConversation conversation = requireManageable(actor, id);
        conversation.setAssignedStaff(null);
        conversation.setStatus(SupportStatus.WAITING);
        publishAfterCommit("released", conversation);
        return detail(actor, conversation);
    }

    @Transactional
    public ConversationDetail close(User actor, Long id) {
        SupportConversation conversation = requireViewable(actor, id);
        boolean allowed = isAdmin(actor)
                || (conversation.getStatus() == SupportStatus.ASSIGNED && isAssignedTo(actor, conversation));
        if (!allowed) {
            throw new BusinessRuleException(CANNOT_REPLY);
        }
        if (conversation.getStatus() != SupportStatus.CLOSED) {
            conversation.setStatus(SupportStatus.CLOSED);
            conversation.setClosedAt(now());
            publishAfterCommit("closed", conversation);
        }
        return detail(actor, conversation);
    }

    public PageResponse<ConversationSummary> adminList(User admin, SupportStatus status, int page, int size) {
        PageRequest pageable = PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 100),
                Sort.by(Sort.Direction.DESC, "lastMessageAt").and(Sort.by(Sort.Direction.DESC, "id")));
        Page<SupportConversation> result = status == null
                ? conversations.findAllDetailed(pageable)
                : conversations.findByStatus(status, pageable);
        List<ConversationSummary> content = result.getContent().stream().map(c -> summary(admin, c)).toList();
        return new PageResponse<>(content, result.getNumber(), result.getSize(), result.getTotalElements(),
                result.getTotalPages(), result.isFirst(), result.isLast());
    }

    /** ADMIN takes over or hands a chat to another STAFF/ADMIN (also from WAITING). */
    @Transactional
    public ConversationDetail assign(User admin, Long id, Long staffId) {
        SupportConversation conversation = conversations.findDetailedById(id)
                .orElseThrow(() -> new ResourceNotFoundException(NOT_FOUND));
        if (conversation.getStatus() == SupportStatus.CLOSED) {
            throw new BusinessRuleException(CLOSED);
        }
        User staff = users.findWithRolesById(staffId).orElseThrow(() -> new BusinessRuleException(BAD_STAFF));
        boolean eligible = staff.getStatus() == UserStatus.ACTIVE
                && staff.getRoles().stream().anyMatch(r -> r.getName() == RoleName.STAFF || r.getName() == RoleName.ADMIN);
        if (!eligible) {
            throw new BusinessRuleException(BAD_STAFF);
        }
        conversation.setAssignedStaff(staff);
        conversation.setStatus(SupportStatus.ASSIGNED);
        publishAfterCommit("assigned", conversation);
        return detail(admin, conversation);
    }

    // ---------------- access rules ----------------

    private SupportConversation requireViewable(User actor, Long id) {
        SupportConversation conversation = conversations.findDetailedById(id)
                .orElseThrow(() -> new ResourceNotFoundException(NOT_FOUND));
        if (!canView(actor, conversation)) {
            // 404, not 403: do not reveal that someone else's chat exists.
            throw new ResourceNotFoundException(NOT_FOUND);
        }
        return conversation;
    }

    private SupportConversation requireManageable(User actor, Long id) {
        SupportConversation conversation = requireViewable(actor, id);
        if (conversation.getStatus() != SupportStatus.ASSIGNED
                || !(isAdmin(actor) || isAssignedTo(actor, conversation))) {
            throw new BusinessRuleException(CANNOT_REPLY);
        }
        return conversation;
    }

    static boolean canView(User actor, SupportConversation conversation) {
        if (isAdmin(actor) || isOwner(actor, conversation)) {
            return true;
        }
        return isStaff(actor)
                && (conversation.getStatus() == SupportStatus.WAITING || isAssignedTo(actor, conversation));
    }

    static boolean canReply(User actor, SupportConversation conversation) {
        if (conversation.getStatus() == SupportStatus.CLOSED) {
            return false;
        }
        if (isOwner(actor, conversation)) {
            return true;
        }
        if (isAdmin(actor)) {
            return true;
        }
        return conversation.getStatus() == SupportStatus.ASSIGNED && isAssignedTo(actor, conversation);
    }

    private static boolean isOwner(User actor, SupportConversation conversation) {
        return conversation.getCustomer() != null && conversation.getCustomer().getId().equals(actor.getId());
    }

    private static boolean isAssignedTo(User actor, SupportConversation conversation) {
        return conversation.getAssignedStaff() != null && conversation.getAssignedStaff().getId().equals(actor.getId());
    }

    static boolean isAdmin(User user) {
        return user.getRoles().stream().anyMatch(r -> r.getName() == RoleName.ADMIN);
    }

    static boolean isStaff(User user) {
        return user.getRoles().stream().anyMatch(r -> r.getName() == RoleName.STAFF);
    }

    private static String roleOf(User actor, SupportConversation conversation) {
        if (isOwner(actor, conversation)) {
            return "CUSTOMER";
        }
        return isAdmin(actor) ? "ADMIN" : "STAFF";
    }

    /** Plain text only: drops control characters (keeps line breaks and tabs), trims, enforces the size limit. */
    static String clean(String raw) {
        if (raw == null) {
            throw new BusinessRuleException(EMPTY);
        }
        String text = raw.replace("\r\n", "\n").replace('\r', '\n')
                .replaceAll("[\\p{Cntrl}&&[^\n\t]]", "")
                .replaceAll("\n{4,}", "\n\n\n")
                .strip();
        if (text.isEmpty()) {
            throw new BusinessRuleException(EMPTY);
        }
        if (text.length() > SupportDtos.MAX_MESSAGE_LENGTH) {
            throw new BusinessRuleException(TOO_LONG);
        }
        return text;
    }

    // ---------------- mapping ----------------

    private ConversationDetail detail(User actor, SupportConversation conversation) {
        List<SupportMessage> latest = new ArrayList<>(
                messages.findByConversation_IdOrderByIdDesc(conversation.getId(), PageRequest.of(0, HISTORY_LIMIT)));
        Collections.reverse(latest);
        LocalDateTime otherRead = isOwner(actor, conversation)
                ? conversation.getStaffLastReadAt()
                : conversation.getCustomerLastReadAt();
        return new ConversationDetail(
                summary(actor, conversation),
                latest.stream().map(m -> toMessage(actor, m)).toList(),
                otherRead,
                canReply(actor, conversation));
    }

    private ConversationSummary summary(User actor, SupportConversation c) {
        boolean owner = isOwner(actor, c);
        LocalDateTime since = owner ? c.getCustomerLastReadAt() : c.getStaffLastReadAt();
        LocalDateTime from = since == null ? LocalDateTime.of(1970, 1, 1, 0, 0) : since;
        long unread = owner
                ? messages.countStaffMessagesAfter(c.getId(), from)
                : messages.countCustomerMessagesAfter(c.getId(), from);
        SupportMessage last = messages.findTopByConversation_IdOrderByIdDesc(c.getId());
        String preview = last == null ? null
                : (last.getContent().length() > 80 ? last.getContent().substring(0, 80) + "…" : last.getContent());
        return new ConversationSummary(
                c.getId(),
                c.getStatus().name(),
                person(c.getCustomer()),
                person(c.getAssignedStaff()),
                c.getCreatedAt(),
                c.getLastMessageAt(),
                c.getClosedAt(),
                preview,
                unread);
    }

    private static Person person(User user) {
        return user == null ? null : new Person(user.getId(), user.getUsername(), user.getFullName());
    }

    private static MessageResponse toMessage(User actor, SupportMessage message) {
        return new MessageResponse(
                message.getId(),
                message.getSenderRole(),
                message.getSender().getFullName(),
                message.getSender().getId().equals(actor.getId()),
                message.getContent(),
                message.getCreatedAt());
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock.withZone(ZoneId.systemDefault()));
    }

    private void publishAfterCommit(String type, SupportConversation conversation) {
        Long id = conversation.getId();
        String status = conversation.getStatus().name();
        Long customerId = conversation.getCustomer().getId();
        Long staffId = conversation.getAssignedStaff() == null ? null : conversation.getAssignedStaff().getId();
        Runnable publish = () -> hub.publish(type, id, status, customerId, staffId);
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    publish.run();
                }
            });
        } else {
            publish.run();
        }
    }
}
