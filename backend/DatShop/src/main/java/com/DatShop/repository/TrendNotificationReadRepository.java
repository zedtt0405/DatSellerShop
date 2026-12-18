package com.DatShop.repository;

import com.DatShop.model.TrendNotificationRead;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TrendNotificationReadRepository extends JpaRepository<TrendNotificationRead, Long> {

    List<TrendNotificationRead> findByUserIdAndNotificationIdIn(Long userId, Collection<Long> notificationIds);
}
