package com.DatShop.service.support;

import jakarta.annotation.PreDestroy;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Server-Sent Events for the support chat (no extra dependency). Events only carry ids and status, never message
 * text: clients refetch over HTTP, where access is checked again.
 */
@Component
public class SupportEventHub {

    static final long TIMEOUT_MS = 30L * 60 * 1000;

    private record Client(Long userId, boolean staff, SseEmitter emitter) {
    }

    private final Map<Long, List<Client>> byUser = new ConcurrentHashMap<>();
    private final Set<Client> staffClients = ConcurrentHashMap.newKeySet();
    private final ScheduledExecutorService heartbeat = Executors.newSingleThreadScheduledExecutor(runnable -> {
        Thread thread = new Thread(runnable, "support-sse-heartbeat");
        thread.setDaemon(true);
        return thread;
    });

    public SupportEventHub() {
        heartbeat.scheduleAtFixedRate(this::ping, 20, 20, TimeUnit.SECONDS);
    }

    public SseEmitter register(Long userId, boolean staff) {
        SseEmitter emitter = new SseEmitter(TIMEOUT_MS);
        Client client = new Client(userId, staff, emitter);
        byUser.computeIfAbsent(userId, ignored -> new CopyOnWriteArrayList<>()).add(client);
        if (staff) {
            staffClients.add(client);
        }
        Runnable remove = () -> remove(client);
        emitter.onCompletion(remove);
        emitter.onTimeout(remove);
        emitter.onError(error -> remove.run());
        send(client, "ready", Map.of("ok", true));
        return emitter;
    }

    /** Notifies the customer, the assigned staff member and every connected STAFF/ADMIN (queue view). */
    public void publish(String type, Long conversationId, String status, Long customerId, Long assignedStaffId) {
        Map<String, Object> data = new java.util.HashMap<>();
        data.put("type", type);
        data.put("conversationId", conversationId);
        data.put("status", status);
        data.put("assignedStaffId", assignedStaffId);
        Set<Client> targets = ConcurrentHashMap.newKeySet();
        targets.addAll(staffClients);
        targets.addAll(byUser.getOrDefault(customerId, List.of()));
        if (assignedStaffId != null) {
            targets.addAll(byUser.getOrDefault(assignedStaffId, List.of()));
        }
        targets.forEach(client -> send(client, "support", data));
    }

    int connectionCount() {
        return byUser.values().stream().mapToInt(List::size).sum();
    }

    private void ping() {
        byUser.values().forEach(list -> list.forEach(client -> {
            try {
                client.emitter().send(SseEmitter.event().comment("ping"));
            } catch (IOException | IllegalStateException ex) {
                remove(client);
            }
        }));
    }

    private void send(Client client, String name, Object data) {
        try {
            client.emitter().send(SseEmitter.event().name(name).data(data, MediaType.APPLICATION_JSON));
        } catch (IOException | IllegalStateException ex) {
            remove(client);
        }
    }

    private void remove(Client client) {
        staffClients.remove(client);
        List<Client> list = byUser.get(client.userId());
        if (list != null) {
            list.remove(client);
            if (list.isEmpty()) {
                byUser.remove(client.userId(), list);
            }
        }
    }

    @PreDestroy
    void shutdown() {
        heartbeat.shutdownNow();
        byUser.values().forEach(list -> list.forEach(client -> client.emitter().complete()));
        byUser.clear();
        staffClients.clear();
    }
}
