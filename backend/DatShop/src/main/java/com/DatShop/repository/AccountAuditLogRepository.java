package com.DatShop.repository;

import com.DatShop.model.AccountAuditLog;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AccountAuditLogRepository extends JpaRepository<AccountAuditLog, Long> {

    List<AccountAuditLog> findTop50ByTargetUserIdOrderByCreatedAtDescIdDesc(Long targetUserId);
}
