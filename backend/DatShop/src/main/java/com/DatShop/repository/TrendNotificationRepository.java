package com.DatShop.repository;

import com.DatShop.model.TrendNotification;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TrendNotificationRepository extends JpaRepository<TrendNotification, Long> {

    boolean existsByDedupKey(String dedupKey);

    List<TrendNotification> findAllByOrderByCreatedAtDescIdDesc(Pageable pageable);

    @Query("""
            SELECT COUNT(n) FROM TrendNotification n
            WHERE NOT EXISTS (SELECT 1 FROM TrendNotificationRead r WHERE r.notificationId = n.id AND r.userId = :userId)
            """)
    long countUnread(@Param("userId") Long userId);

    @Query("""
            SELECT n.id FROM TrendNotification n
            WHERE NOT EXISTS (SELECT 1 FROM TrendNotificationRead r WHERE r.notificationId = n.id AND r.userId = :userId)
            """)
    List<Long> findUnreadIds(@Param("userId") Long userId);
}
