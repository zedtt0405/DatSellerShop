package com.DatShop.repository;

import com.DatShop.model.OrderItem;
import com.DatShop.model.OrderStatus;
import com.DatShop.model.RoleName;
import com.DatShop.model.UserStatus;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

/** Read-only queries the trend module needs from orders, stock and users (it never writes these tables). */
public interface TrendDataRepository extends Repository<OrderItem, Long> {

    /** [productId, orderCreatedAt, quantity] — one row per order line, so a status change never double counts. */
    @Query("""
            SELECT i.productId, o.createdAt, i.quantity
            FROM OrderItem i JOIN i.order o
            WHERE i.productId IN :productIds AND o.status IN :statuses AND o.createdAt >= :since
            """)
    List<Object[]> salesLines(@Param("productIds") Collection<Long> productIds,
            @Param("statuses") Collection<OrderStatus> statuses, @Param("since") LocalDateTime since);

    /** [productId, stock of active variants]. */
    @Query("""
            SELECT v.product.id, SUM(v.stockQuantity)
            FROM ProductVariant v
            WHERE v.product.id IN :productIds AND v.active = true
            GROUP BY v.product.id
            """)
    List<Object[]> activeStock(@Param("productIds") Collection<Long> productIds);

    @Query("""
            SELECT DISTINCT u.email FROM User u JOIN u.roles r
            WHERE r.name = :role AND u.status = :status AND u.email IS NOT NULL
            """)
    List<String> emailsByRole(@Param("role") RoleName role, @Param("status") UserStatus status);
}
