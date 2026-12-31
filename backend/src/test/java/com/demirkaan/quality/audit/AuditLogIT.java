package com.demirkaan.quality.audit;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.demirkaan.quality.support.IntegrationTest;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.IllegalTransactionStateException;

@IntegrationTest
class AuditLogIT {

    @Autowired
    AuditLog audit;

    @Autowired
    JdbcClient jdbc;

    @Test
    void anEntryNeedsTheTransactionOfTheChange() {
        assertThatThrownBy(() -> audit.record(UUID.randomUUID(), "x", "y", UUID.randomUUID(), Map.of()))
                .isInstanceOf(IllegalTransactionStateException.class);
    }

    @Test
    void entriesCannotBeChangedOrDeletedEvenWithSql() {
        jdbc.sql("""
                insert into audit_event (actor_id, action, entity_type, entity_id)
                select id, 'test', 'test', id from app_user limit 1
                """).update();
        for (String sql : new String[] {
            "update audit_event set action = 'changed'", "delete from audit_event", "truncate audit_event"
        }) {
            assertThatThrownBy(() -> jdbc.sql(sql).update()).hasMessageContaining("cannot be changed");
        }
    }
}
