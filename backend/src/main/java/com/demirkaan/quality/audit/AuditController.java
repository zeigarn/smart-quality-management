package com.demirkaan.quality.audit;

import com.demirkaan.quality.shared.Access;
import com.demirkaan.quality.shared.Page;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

@RestController
class AuditController {

    record AuditEventView(
            long id,
            Instant occurredAt,
            String actorName,
            String action,
            String entityType,
            UUID entityId,
            Map<String, Object> details) {}

    private static final String FILTER = """
            from audit_event e join app_user u on u.id = e.actor_id
            where (cast(:entity as uuid) is null or e.entity_id = :entity)
            """;

    private final JdbcClient jdbc;
    private final JsonMapper json;

    AuditController(JdbcClient jdbc, JsonMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    @GetMapping("/api/audit-events")
    @Access.ManagerOrAdmin
    public Page<AuditEventView> list(
            @RequestParam(required = false) @Nullable UUID entityId, @RequestParam(defaultValue = "0") int page) {
        List<AuditEventView> items = jdbc.sql(
                        "select e.*, u.full_name " + FILTER + " order by e.id desc limit :size offset :offset")
                .param("entity", entityId)
                .param("size", Page.SIZE)
                .param("offset", Page.offset(page))
                .query((row, n) -> new AuditEventView(
                        row.getLong("id"),
                        row.getTimestamp("occurred_at").toInstant(),
                        row.getString("full_name"),
                        row.getString("action"),
                        row.getString("entity_type"),
                        row.getObject("entity_id", UUID.class),
                        json.readValue(row.getString("details"), new TypeReference<Map<String, Object>>() {})))
                .list();
        long total = jdbc.sql("select count(*) " + FILTER)
                .param("entity", entityId)
                .query(Long.class)
                .single();
        return Page.of(items, total, page);
    }
}
