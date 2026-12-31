package com.demirkaan.quality.inspection;

import static com.demirkaan.quality.support.Scenario.inspectionId;
import static com.demirkaan.quality.support.Scenario.version;
import static org.assertj.core.api.Assertions.assertThat;

import com.demirkaan.quality.support.ApiClient.Answer;
import com.demirkaan.quality.support.IntegrationTest;
import com.demirkaan.quality.support.Scenario;
import java.util.Map;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * Completing a rejected inspection writes to five tables. Here the audit log fails at different moments, and each time
 * nothing at all may remain.
 */
@IntegrationTest
class AtomicityIT {

    @Autowired
    Scenario scenario;

    @Autowired
    JdbcClient jdbc;

    @ParameterizedTest
    @ValueSource(strings = {"inspection.completed", "nonconformity.reported", "lot.held"})
    void ifOneStepFailsNothingIsSaved(String failingAction) {
        String lot = scenario.lot().id();
        Answer measured = scenario.measured(lot, false);
        String id = inspectionId(measured);
        Map<String, Object> body = Map.of("version", version(measured), "nonconformity", scenario.report());
        long auditBefore = auditEvents();
        jdbc.sql("""
                create function fail_for_test() returns trigger language plpgsql as
                $$ begin raise exception 'The disk is full'; end $$
                """).update();
        jdbc.sql("create trigger fail_for_test before insert on audit_event for each row when (new.action = '"
                        + failingAction + "') execute function fail_for_test()")
                .update();
        try {
            Answer answer = scenario.operator().post("/api/inspections/" + id + "/complete", body);
            assertThat(answer.status()).isEqualTo(500);
            assertThat(answer.raw().body()).doesNotContain("disk is full");
        } finally {
            jdbc.sql("drop function fail_for_test() cascade").update();
        }
        assertThat(scenario.operator()
                        .get("/api/inspections/" + id)
                        .body()
                        .at("/summary/status")
                        .asString())
                .isEqualTo("IN_PROGRESS");
        assertThat(scenario.lotNow(lot).text("status")).isEqualTo("PENDING");
        assertThat(scenario.operator()
                        .get("/api/nonconformities?lotId=" + lot)
                        .body()
                        .path("total")
                        .asInt())
                .isZero();
        assertThat(auditEvents()).isEqualTo(auditBefore);

        // And nothing is stuck: the same request works as soon as the cause is gone.
        scenario.operator().post("/api/inspections/" + id + "/complete", body).expect(200);
    }

    private long auditEvents() {
        return jdbc.sql("select count(*) from audit_event").query(Long.class).single();
    }
}
