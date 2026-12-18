package com.DatShop.repository;

import com.DatShop.model.SupportConversation;
import com.DatShop.model.SupportStatus;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SupportConversationRepository extends JpaRepository<SupportConversation, Long> {

    @EntityGraph(attributePaths = {"customer", "assignedStaff"})
    @Query("SELECT c FROM SupportConversation c WHERE c.id = :id")
    Optional<SupportConversation> findDetailedById(@Param("id") Long id);

    @EntityGraph(attributePaths = {"customer", "assignedStaff"})
    Optional<SupportConversation> findFirstByCustomer_IdAndStatusInOrderByIdDesc(
            Long customerId, Collection<SupportStatus> statuses);

    @EntityGraph(attributePaths = {"customer", "assignedStaff"})
    List<SupportConversation> findTop20ByCustomer_IdOrderByIdDesc(Long customerId);

    @EntityGraph(attributePaths = {"customer", "assignedStaff"})
    List<SupportConversation> findByStatusOrderByLastMessageAtAsc(SupportStatus status);

    @EntityGraph(attributePaths = {"customer", "assignedStaff"})
    List<SupportConversation> findByAssignedStaff_IdAndStatusOrderByLastMessageAtDesc(Long staffId, SupportStatus status);

    @EntityGraph(attributePaths = {"customer", "assignedStaff"})
    Page<SupportConversation> findByStatus(SupportStatus status, Pageable pageable);

    @EntityGraph(attributePaths = {"customer", "assignedStaff"})
    @Query(value = "SELECT c FROM SupportConversation c", countQuery = "SELECT COUNT(c) FROM SupportConversation c")
    Page<SupportConversation> findAllDetailed(Pageable pageable);

    long countByStatus(SupportStatus status);

    /**
     * Atomic claim: only one concurrent caller can match "WAITING and unassigned", so at most one gets 1 row.
     * The database row lock decides the winner; there is no read-then-write race.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = "UPDATE support_conversations SET assigned_staff_id = :staffId, status = 'ASSIGNED', "
            + "updated_at = :now WHERE id = :id AND status = 'WAITING' AND assigned_staff_id IS NULL",
            nativeQuery = true)
    int claim(@Param("id") Long id, @Param("staffId") Long staffId, @Param("now") LocalDateTime now);
}
