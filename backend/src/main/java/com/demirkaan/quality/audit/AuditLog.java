package com.demirkaan.quality.audit;

import com.demirkaan.quality.shared.CurrentUser;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/** Records who did what. An entry is saved together with the change it describes, or not at all. */
@Component
public class AuditLog {

    private final JdbcClient jdbc;
    private final JsonMapper json;

    AuditLog(JdbcClient jdbc, JsonMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    /** MANDATORY: a call outside a transaction is a mistake and fails. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void record(CurrentUser actor, String action, String entityType, UUID entityId, Map<String, ?> details) {
        record(actor.id(), action, entityType, entityId, details);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void record(UUID actorId, String action, String entityType, UUID entityId, Map<String, ?> details) {
        jdbc.sql("""
                insert into audit_event (actor_id, action, entity_type, entity_id, details)
                values (:actor, :action, :type, :entity, :details::jsonb)
                """)
                .param("actor", actorId)
                .param("action", action)
                .param("type", entityType)
                .param("entity", entityId)
                .param("details", json.writeValueAsString(details))
                .update();
    }
}
