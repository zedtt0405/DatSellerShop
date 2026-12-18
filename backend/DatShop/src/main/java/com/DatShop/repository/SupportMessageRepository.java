package com.DatShop.repository;

import com.DatShop.model.SupportMessage;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SupportMessageRepository extends JpaRepository<SupportMessage, Long> {

    @EntityGraph(attributePaths = "sender")
    List<SupportMessage> findByConversation_IdOrderByIdDesc(Long conversationId, Pageable pageable);

    /** Messages written by staff/admin after the given time (unread for the customer). */
    @Query("SELECT COUNT(m) FROM SupportMessage m WHERE m.conversation.id = :id AND m.senderRole <> 'CUSTOMER' "
            + "AND m.createdAt > :since")
    long countStaffMessagesAfter(@Param("id") Long conversationId, @Param("since") LocalDateTime since);

    /** Messages written by the customer after the given time (unread for staff). */
    @Query("SELECT COUNT(m) FROM SupportMessage m WHERE m.conversation.id = :id AND m.senderRole = 'CUSTOMER' "
            + "AND m.createdAt > :since")
    long countCustomerMessagesAfter(@Param("id") Long conversationId, @Param("since") LocalDateTime since);

    SupportMessage findTopByConversation_IdOrderByIdDesc(Long conversationId);
}
