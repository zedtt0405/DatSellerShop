package com.DatShop.service.support;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.DatShop.exception.BusinessRuleException;
import com.DatShop.exception.ConflictException;
import com.DatShop.exception.ResourceNotFoundException;
import com.DatShop.model.Role;
import com.DatShop.model.RoleName;
import com.DatShop.model.SupportConversation;
import com.DatShop.model.SupportStatus;
import com.DatShop.model.User;
import com.DatShop.model.UserStatus;
import com.DatShop.repository.SupportConversationRepository;
import com.DatShop.repository.SupportMessageRepository;
import com.DatShop.repository.UserRepository;
import java.time.Clock;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.Test;

class SupportChatRulesTest {

    private final User customerA = user(1L, RoleName.CUSTOMER);
    private final User customerB = user(2L, RoleName.CUSTOMER);
    private final User staffA = user(3L, RoleName.STAFF);
    private final User staffB = user(4L, RoleName.STAFF);
    private final User admin = user(5L, RoleName.ADMIN);

    @Test
    void customerSeesOnlyOwnChat() {
        SupportConversation chat = chat(customerA, null, SupportStatus.WAITING);
        assertThat(SupportChatService.canView(customerA, chat)).isTrue();
        assertThat(SupportChatService.canView(customerB, chat)).isFalse();
    }

    @Test
    void staffSeesQueueAndOwnChatsButNotChatsOfOtherStaff() {
        assertThat(SupportChatService.canView(staffB, chat(customerA, null, SupportStatus.WAITING))).isTrue();
        SupportConversation taken = chat(customerA, staffA, SupportStatus.ASSIGNED);
        assertThat(SupportChatService.canView(staffA, taken)).isTrue();
        assertThat(SupportChatService.canView(staffB, taken)).isFalse();
        assertThat(SupportChatService.canReply(staffB, taken)).isFalse();
        assertThat(SupportChatService.canReply(staffA, taken)).isTrue();
    }

    @Test
    void adminSeesAndRepliesToChatsOwnedByStaff() {
        SupportConversation taken = chat(customerA, staffA, SupportStatus.ASSIGNED);
        assertThat(SupportChatService.canView(admin, taken)).isTrue();
        assertThat(SupportChatService.canReply(admin, taken)).isTrue();
        assertThat(SupportChatService.canReply(admin, chat(customerA, staffA, SupportStatus.CLOSED))).isFalse();
    }

    @Test
    void staffCannotReplyToWaitingChatBeforeClaiming() {
        assertThat(SupportChatService.canReply(staffA, chat(customerA, null, SupportStatus.WAITING))).isFalse();
        assertThat(SupportChatService.canReply(customerA, chat(customerA, null, SupportStatus.WAITING))).isTrue();
    }

    @Test
    void messageTextIsCleanedAndLimited() {
        assertThat(SupportChatService.clean("  xin chào\u0000\u0007 <b>shop</b>  ")).isEqualTo("xin chào <b>shop</b>");
        assertThat(SupportChatService.clean("a\r\n\r\n\r\n\r\n\r\nb")).isEqualTo("a\n\n\nb");
        assertThatThrownBy(() -> SupportChatService.clean("   \u0000 ")).isInstanceOf(BusinessRuleException.class);
        assertThatThrownBy(() -> SupportChatService.clean("x".repeat(2001))).isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void secondClaimLosesWith409() {
        SupportConversationRepository conversations = mock(SupportConversationRepository.class);
        SupportChatService service = new SupportChatService(conversations, mock(SupportMessageRepository.class),
                mock(UserRepository.class), mock(SupportEventHub.class), Clock.systemUTC());
        SupportConversation waiting = chat(customerA, null, SupportStatus.WAITING);
        when(conversations.findById(10L)).thenReturn(Optional.of(waiting));
        // The conditional UPDATE matched no row: someone else already claimed it.
        when(conversations.claim(eq(10L), anyLong(), any())).thenReturn(0);
        assertThatThrownBy(() -> service.claim(staffB, 10L)).isInstanceOf(ConflictException.class);
    }

    @Test
    void otherCustomersChatIsReportedAsNotFound() {
        SupportConversationRepository conversations = mock(SupportConversationRepository.class);
        SupportMessageRepository messages = mock(SupportMessageRepository.class);
        when(messages.findByConversation_IdOrderByIdDesc(anyLong(), any())).thenReturn(List.of());
        SupportChatService service = new SupportChatService(conversations, messages,
                mock(UserRepository.class), mock(SupportEventHub.class), Clock.systemUTC());
        when(conversations.findDetailedById(10L)).thenReturn(Optional.of(chat(customerA, null, SupportStatus.WAITING)));
        assertThatThrownBy(() -> service.get(customerB, 10L)).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.send(customerB, 10L, "hello")).isInstanceOf(ResourceNotFoundException.class);
    }

    private static SupportConversation chat(User customer, User staff, SupportStatus status) {
        SupportConversation conversation = new SupportConversation();
        conversation.setId(10L);
        conversation.setCustomer(customer);
        conversation.setAssignedStaff(staff);
        conversation.setStatus(status);
        return conversation;
    }

    private static User user(Long id, RoleName roleName) {
        Role role = new Role();
        role.setName(roleName);
        User user = new User();
        user.setId(id);
        user.setUsername("u" + id);
        user.setFullName("U" + id);
        user.setStatus(UserStatus.ACTIVE);
        user.setRoles(new HashSet<>(Set.of(role)));
        return user;
    }
}
