package com.DatShop.service.trend;

import com.DatShop.dto.trend.TrendIntelDtos.NotificationListResponse;
import com.DatShop.dto.trend.TrendIntelDtos.NotificationResponse;
import com.DatShop.exception.ResourceNotFoundException;
import com.DatShop.model.TrendNotification;
import com.DatShop.model.TrendNotificationRead;
import com.DatShop.repository.TrendNotificationReadRepository;
import com.DatShop.repository.TrendNotificationRepository;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** ADMIN-only trend notifications. One event = one notification (unique dedup key). */
@Service
public class TrendNotificationService {

    static final int LIST_LIMIT = 50;

    private final TrendNotificationRepository repository;
    private final TrendNotificationReadRepository readRepository;

    public TrendNotificationService(TrendNotificationRepository repository, TrendNotificationReadRepository readRepository) {
        this.repository = repository;
        this.readRepository = readRepository;
    }

    /** Creates the notification unless one with the same dedup key exists. Returns true when created. */
    public boolean notifyOnce(String dedupKey, String type, String severity, String title, String body, String link,
            boolean demo) {
        if (repository.existsByDedupKey(dedupKey)) {
            return false;
        }
        TrendNotification n = new TrendNotification();
        n.setDedupKey(dedupKey);
        n.setType(type);
        n.setSeverity(severity);
        n.setTitle(truncate((demo ? "[DEMO] " : "") + title, 200));
        n.setBody(truncate(body, 2000));
        n.setLink(link);
        n.setDemo(demo);
        try {
            repository.saveAndFlush(n);
            return true;
        } catch (DataIntegrityViolationException ex) {
            return false; // another instance created it at the same moment
        }
    }

    public boolean exists(String dedupKey) {
        return repository.existsByDedupKey(dedupKey);
    }

    @Transactional(readOnly = true)
    public NotificationListResponse list(Long userId) {
        List<TrendNotification> items = repository.findAllByOrderByCreatedAtDescIdDesc(PageRequest.of(0, LIST_LIMIT));
        Set<Long> read = new HashSet<>();
        if (!items.isEmpty()) {
            readRepository.findByUserIdAndNotificationIdIn(userId, items.stream().map(TrendNotification::getId).toList())
                    .forEach(r -> read.add(r.getNotificationId()));
        }
        return new NotificationListResponse(repository.countUnread(userId), items.stream()
                .map(n -> new NotificationResponse(n.getId(), n.getType(), n.getSeverity(), n.getTitle(), n.getBody(),
                        n.getLink(), Boolean.TRUE.equals(n.getDemo()), read.contains(n.getId()), n.getCreatedAt()))
                .toList());
    }

    @Transactional(readOnly = true)
    public long unread(Long userId) {
        return repository.countUnread(userId);
    }

    @Transactional
    public void markRead(Long userId, Long notificationId) {
        if (!repository.existsById(notificationId)) {
            throw new ResourceNotFoundException("Notification not found");
        }
        if (readRepository.findByUserIdAndNotificationIdIn(userId, List.of(notificationId)).isEmpty()) {
            saveRead(userId, notificationId);
        }
    }

    @Transactional
    public void markAllRead(Long userId) {
        for (Long id : repository.findUnreadIds(userId)) {
            saveRead(userId, id);
        }
    }

    private void saveRead(Long userId, Long notificationId) {
        TrendNotificationRead read = new TrendNotificationRead();
        read.setUserId(userId);
        read.setNotificationId(notificationId);
        read.setReadAt(LocalDateTime.now());
        readRepository.save(read);
    }

    static String truncate(String value, int max) {
        if (value == null) {
            return null;
        }
        return value.length() <= max ? value : value.substring(0, max - 1) + "…";
    }
}
