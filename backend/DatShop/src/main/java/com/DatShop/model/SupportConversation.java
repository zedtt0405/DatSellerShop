package com.DatShop.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import lombok.Getter;
import lombok.Setter;

/** One customer support chat. assigned_staff_id is set atomically by a conditional UPDATE (see claim). */
@Entity
@Table(
        name = "support_conversations",
        indexes = {
                @Index(name = "idx_support_conversations_status", columnList = "status, last_message_at"),
                @Index(name = "idx_support_conversations_customer", columnList = "customer_id"),
                @Index(name = "idx_support_conversations_staff", columnList = "assigned_staff_id, status")
        })
@Getter
@Setter
public class SupportConversation extends AuditableEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "customer_id", nullable = false)
    private User customer;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assigned_staff_id")
    private User assignedStaff;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private SupportStatus status = SupportStatus.WAITING;

    @Column(name = "last_message_at", nullable = false)
    private LocalDateTime lastMessageAt;

    @Column(name = "customer_last_read_at")
    private LocalDateTime customerLastReadAt;

    @Column(name = "staff_last_read_at")
    private LocalDateTime staffLastReadAt;

    @Column(name = "closed_at")
    private LocalDateTime closedAt;
}
