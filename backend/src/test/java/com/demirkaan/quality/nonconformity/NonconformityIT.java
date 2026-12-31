package com.demirkaan.quality.nonconformity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.demirkaan.quality.shared.Role;
import com.demirkaan.quality.support.ApiClient;
import com.demirkaan.quality.support.ApiClient.Answer;
import com.demirkaan.quality.support.Concurrently;
import com.demirkaan.quality.support.IntegrationTest;
import com.demirkaan.quality.support.Scenario;
import com.demirkaan.quality.support.TestUsers;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;

@IntegrationTest
class NonconformityIT {

    @Autowired
    Scenario scenario;

    @Autowired
    TestUsers users;

    @Autowired
    JdbcClient jdbc;

    private Answer again(Answer nonconformity) {
        return scenario.operator()
                .get("/api/nonconformities/" + nonconformity.id())
                .expect(200);
    }

    @Test
    void aReworkedLotIsInspectedAgainBeforeItsRelease() {
        String lot = scenario.lot().id();
        Answer found = scenario.rejected(lot);
        scenario.operator().post("/api/lots/" + lot + "/inspections", null).expect(409, "open-nonconformity");
        scenario.settled(found, "REWORK");
        scenario.release(scenario.manager(), lot).expect(409, "not-ready");
        scenario.accepted(lot);
        scenario.release(scenario.manager(), lot).expect(204);
    }

    @Test
    void useAsIsNeedsASecondPersonAndThenAllowsTheRelease() {
        String lot = scenario.lot().id();
        ApiClient decider = users.another(Role.MANAGER);
        Answer decided =
                scenario.decide(decider, scenario.rejected(lot), "USE_AS_IS").expect(200);
        assertThat(decided.text("status")).isEqualTo("AWAITING_APPROVAL");
        scenario.close(scenario.engineer(), decided).expect(409, "wrong-state");
        scenario.approve(scenario.engineer(), decided).expect(403, "forbidden");
        scenario.approve(decider, decided).expect(403, "own-decision");
        Answer approved = scenario.approve(scenario.manager(), decided).expect(200);
        scenario.release(scenario.engineer(), lot).expect(409, "not-ready");
        scenario.close(scenario.engineer(), approved).expect(200);
        scenario.release(scenario.engineer(), lot).expect(204);
    }

    @Test
    void aRefusedDecisionIsMadeAgainAndStaysInTheAuditLog() {
        Answer decided = scenario.decide(
                        scenario.engineer(), scenario.rejected(scenario.lot().id()), "USE_AS_IS")
                .expect(200);
        String path = "/api/nonconformities/" + decided.id() + "/approval";
        scenario.manager()
                .post(path, Map.of("approved", false, "version", decided.version()))
                .expect(400, "invalid");
        Answer refused = scenario.manager()
                .post(path, Map.of("approved", false, "note", "Too risky", "version", decided.version()))
                .expect(200);
        assertThat(refused.text("status")).isEqualTo("OPEN");
        assertThat(refused.body().path("disposition").isNull()).isTrue();
        String log = scenario.manager()
                .get("/api/audit-events?entityId=" + decided.id())
                .body()
                .toString();
        assertThat(log).contains("nonconformity.refused", "Too risky", "Because");
        scenario.decide(scenario.engineer(), refused, "SCRAP").expect(200);
    }

    @Test
    void aScrappedLotIsRejected() {
        String lot = scenario.lot().id();
        Answer found = scenario.rejected(lot);
        scenario.reject(scenario.engineer(), lot).expect(409, "not-ready");
        scenario.settled(found, "SCRAP");
        scenario.reject(scenario.operator(), lot).expect(403);
        scenario.reject(scenario.engineer(), lot).expect(204);
        assertThat(scenario.lotNow(lot).text("status")).isEqualTo("REJECTED");
        scenario.operator()
                .post("/api/nonconformities", Map.of("lotId", lot, "report", scenario.report()))
                .expect(409, "wrong-state");
    }

    @Test
    void aDefectFoundLaterTakesTheReleaseBack() {
        String lot = scenario.lot().id();
        scenario.accepted(lot);
        scenario.release(scenario.engineer(), lot).expect(204);
        Answer reported = scenario.reported(lot);
        Answer held = scenario.lotNow(lot);
        assertThat(held.text("status")).isEqualTo("ON_HOLD");
        assertThat(held.body().path("decidedByName").isNull()).isTrue();

        String path = "/api/nonconformities/" + reported.id() + "/cancel";
        Map<String, Object> body = Map.of("note", "Wrong lot", "version", reported.version());
        scenario.operator().post(path, body).expect(403);
        scenario.engineer().post(path, body).expect(403, "not-your-report");
        scenario.manager().post(path, body).expect(200);
        scenario.release(scenario.engineer(), lot).expect(204);
    }

    @Test
    void theFindingOfAnInspectionCannotBeCancelled() {
        Answer found = scenario.rejected(scenario.lot().id());
        scenario.manager()
                .post(
                        "/api/nonconformities/" + found.id() + "/cancel",
                        Map.of("note", "I do not like it", "version", found.version()))
                .expect(409, "wrong-state");
    }

    @Test
    void anEngineerCanCancelTheOwnReport() {
        Answer own = scenario.engineer()
                .post("/api/nonconformities", Map.of("lotId", scenario.lot().id(), "report", scenario.report()))
                .expect(201);
        scenario.engineer()
                .post(
                        "/api/nonconformities/" + own.id() + "/cancel",
                        Map.of("note", "Dirt, not a scratch", "version", own.version()))
                .expect(200);
    }

    @Test
    void aLotWhosePartsAreAllScrappedCannotBeReleased() {
        String lot = scenario.lot().id();
        scenario.accepted(lot);
        Map<String, Object> report = new HashMap<>(scenario.report());
        report.put("quantityAffected", 100);
        Answer all = scenario.operator()
                .post("/api/nonconformities", Map.of("lotId", lot, "report", report))
                .expect(201);
        scenario.settled(all, "SCRAP");
        scenario.release(scenario.engineer(), lot).expect(409, "not-ready");
    }

    @Test
    void aNumberWithMoreThanFiveDigitsIsFound() {
        Answer reported = scenario.reported(scenario.lot().id());
        long number = 1_000_000 + System.nanoTime() % 1_000_000_000L;
        jdbc.sql("update nonconformity set number = ? where id = ?::uuid")
                .params(number, reported.id())
                .update();
        Answer found = scenario.engineer().get("/api/nonconformities?q=NC-" + number);
        assertThat(found.body().at("/total").asInt()).isEqualTo(1);
    }

    @Test
    void theReportIsChecked() {
        String lot = scenario.lot().id();
        Map<String, Object> report = new HashMap<>(scenario.report());
        report.put("quantityAffected", 101);
        scenario.operator()
                .post("/api/nonconformities", Map.of("lotId", lot, "report", report))
                .expect(400, "invalid");
        report.put("quantityAffected", 1);
        report.put("defectTypeId", lot);
        scenario.operator()
                .post("/api/nonconformities", Map.of("lotId", lot, "report", report))
                .expect(400, "invalid");
        scenario.operator().post("/api/nonconformities", Map.of("lotId", lot)).expect(400, "invalid");
        assertThat(scenario.lotNow(lot).text("status")).isEqualTo("PENDING");
    }

    @Test
    void theListIsSearchedAndFiltered() {
        String lot = scenario.lot().id();
        Answer found = scenario.reported(lot);
        String number = scenario.lotNow(lot).text("lotNumber");
        ApiClient reader = scenario.operator();
        assertThat(reader.get("/api/nonconformities?q=" + number)
                        .body()
                        .path("total")
                        .asInt())
                .isEqualTo(1);
        assertThat(reader.get("/api/nonconformities?open=true&severity=MAJOR&q=" + number)
                        .body()
                        .path("total")
                        .asInt())
                .isEqualTo(1);
        assertThat(reader.get("/api/nonconformities?severity=MINOR&q=" + number)
                        .body()
                        .path("total")
                        .asInt())
                .isZero();
        assertThat(reader.get("/api/nonconformities?q=%25").body().path("total").asInt())
                .isZero();
        assertThat(reader.get("/api/nonconformities?q=NC-%05d"
                                .formatted(found.body().path("number").asInt()))
                        .body()
                        .at("/items/0/id")
                        .asString())
                .isEqualTo(found.id());
        reader.get("/api/nonconformities?status=NONSENSE").expect(400);
    }

    /** SQL in a search is only text. */
    @Test
    void aSearchIsNeverRunAsSql() {
        assertThat(scenario.operator()
                        .get("/api/nonconformities?q=%27%29%20or%201%3D1%20--")
                        .expect(200)
                        .body()
                        .path("total")
                        .asInt())
                .isZero();
    }

    @RepeatedTest(5)
    void onlyOneOfTwoApprovalsAtTheSameMomentSucceeds() {
        ApiClient other = users.another(Role.MANAGER);
        Answer decided = scenario.decide(
                        scenario.engineer(), scenario.rejected(scenario.lot().id()), "USE_AS_IS")
                .expect(200);
        List<Integer> answers = Concurrently.run(
                () -> scenario.approve(scenario.manager(), decided).status(),
                () -> scenario.approve(other, decided).status());
        assertThat(answers).containsExactlyInAnyOrder(200, 409);
        long approvals = jdbc.sql("""
                select count(*) from audit_event where entity_id = ?::uuid and action = 'nonconformity.approved'
                """).param(decided.id()).query(Long.class).single();
        assertThat(approvals).isEqualTo(1);
    }

    @RepeatedTest(5)
    void anApprovalAndARefusalAtTheSameMomentDoNotBothCount() {
        Answer decided = scenario.decide(
                        scenario.engineer(), scenario.rejected(scenario.lot().id()), "USE_AS_IS")
                .expect(200);
        ApiClient other = users.another(Role.MANAGER);
        List<Integer> answers = Concurrently.run(
                () -> scenario.approve(scenario.manager(), decided).status(),
                () -> other.post(
                                "/api/nonconformities/" + decided.id() + "/approval",
                                Map.of("approved", false, "note", "No", "version", decided.version()))
                        .status());
        assertThat(answers).containsExactlyInAnyOrder(200, 409);
        assertThat(again(decided).text("status")).isEqualTo(answers.get(0) == 200 ? "IN_PROGRESS" : "OPEN");
    }

    private long removed(String lot) {
        return jdbc.sql("select coalesce(sum(quantity_removed), 0) from nonconformity where lot_id = ?::uuid")
                .param(lot)
                .query(Long.class)
                .single();
    }

    /** 60 of 100 parts are scratched, and the same 60 are too long. They leave the lot once, so 40 are left. */
    @Test
    void aPartWithTwoDefectsLeavesTheLotOnlyOnce() {
        String lot = scenario.lot().id();
        scenario.accepted(lot);
        Answer first = scenario.reported(lot, 60);
        Answer second = scenario.reported(lot, 60);
        scenario.settled(first, "SCRAP");
        Answer decided = scenario.decide(scenario.engineer(), second, "RETURN").expect(200);

        scenario.close(scenario.engineer(), decided).expect(409, "parts-already-removed");
        // 41 more parts would leave a lot that has 40.
        scenario.close(scenario.engineer(), decided, 19).expect(400, "invalid");
        scenario.close(scenario.engineer(), decided, 61).expect(400, "invalid");
        scenario.close(scenario.engineer(), decided, 60).expect(200);

        assertThat(removed(lot)).isEqualTo(60);
        scenario.release(scenario.engineer(), lot).expect(204);
    }

    @Test
    void aLotIsEmptyWhenTwoDecisionsTogetherRemoveAllItsParts() {
        String lot = scenario.lot().id();
        scenario.accepted(lot);
        Answer first = scenario.reported(lot, 60);
        Answer second = scenario.reported(lot, 50);
        scenario.settled(first, "SCRAP");
        Answer decided = scenario.decide(scenario.engineer(), second, "SCRAP").expect(200);
        scenario.close(scenario.engineer(), decided, 10).expect(200);

        assertThat(removed(lot)).isEqualTo(100);
        scenario.release(scenario.engineer(), lot).expect(409, "not-ready");
        scenario.reject(scenario.engineer(), lot).expect(204);
    }

    /** Neither knows of the other one. Without a lock on the lot, both would remove 60 of 100 parts. */
    @RepeatedTest(5)
    void scrappingAndReturningAtTheSameMomentDoNotRemoveMorePartsThanTheLotHas() {
        String lot = scenario.lot().id();
        Answer scrap = scenario.decide(scenario.engineer(), scenario.reported(lot, 60), "SCRAP")
                .expect(200);
        Answer back = scenario.decide(scenario.engineer(), scenario.reported(lot, 60), "RETURN")
                .expect(200);
        List<Integer> answers = Concurrently.run(
                () -> scenario.close(scenario.engineer(), scrap).status(),
                () -> scenario.close(scenario.manager(), back).status());
        assertThat(answers).containsExactlyInAnyOrder(200, 409);
        assertThat(removed(lot)).isEqualTo(60);
    }

    @RepeatedTest(5)
    void onlyOneOfTwoDecisionsAtTheSameMomentCounts() {
        Answer found = scenario.reported(scenario.lot().id(), 60);
        List<Integer> answers = Concurrently.run(
                () -> scenario.decide(scenario.engineer(), found, "SCRAP").status(),
                () -> scenario.decide(scenario.manager(), found, "RETURN").status());
        assertThat(answers).containsExactlyInAnyOrder(200, 409);
        assertThat(again(found).text("disposition")).isEqualTo(answers.get(0) == 200 ? "SCRAP" : "RETURN");
    }

    @Test
    void theDatabaseRefusesToRemoveMorePartsThanTheLotHas() {
        String lot = scenario.lot().id();
        scenario.settled(scenario.reported(lot, 60), "SCRAP");
        Answer second = scenario.decide(scenario.engineer(), scenario.reported(lot, 60), "SCRAP")
                .expect(200);
        assertThatThrownBy(() -> jdbc.sql("""
                        update nonconformity set status = 'CLOSED', quantity_removed = 41, closing_note = 'x',
                          closed_at = now(), closed_by = reported_by where id = ?::uuid
                        """).param(second.id()).update())
                .hasMessageContaining("more parts than the lot has");
    }

    /** Finding the cause can take weeks. The parts of this lot are already dealt with, so it does not wait for that. */
    @Test
    void anOpenCorrectiveActionDoesNotStopTheRelease() {
        String lot = scenario.lot().id();
        scenario.accepted(lot);
        Answer found = scenario.reported(lot);
        String owner = jdbc.sql("select id::text from app_user where email = ?")
                .param(scenario.engineer().email())
                .query(String.class)
                .single();
        Answer linked = scenario.engineer()
                .post(
                        "/api/nonconformities/" + found.id() + "/corrective-action",
                        Map.of("title", "Find the cause", "ownerId", owner, "version", found.version()))
                .expect(201);
        scenario.settled(linked, "SCRAP");
        scenario.release(scenario.engineer(), lot).expect(204);
        assertThat(scenario.engineer()
                        .get("/api/corrective-actions/" + linked.text("correctiveActionId"))
                        .text("status"))
                .isEqualTo("ANALYSIS");
    }

    /** Even a program with direct access to the database cannot do this. */
    @Test
    void theDatabaseRefusesSelfApprovalAndChangesAfterTheEnd() {
        Answer decided = scenario.decide(
                        scenario.engineer(), scenario.rejected(scenario.lot().id()), "USE_AS_IS")
                .expect(200);
        assertThatThrownBy(() -> jdbc.sql("""
                        update nonconformity set status = 'IN_PROGRESS', approved_by = decided_by, approved_at = now()
                        where id = ?::uuid
                        """).param(decided.id()).update())
                .hasMessageContaining("violates check constraint");
        assertThatThrownBy(() -> jdbc.sql("update nonconformity set status = 'IN_PROGRESS' where id = ?::uuid")
                        .param(decided.id())
                        .update())
                .hasMessageContaining("violates check constraint");

        Answer closed = scenario.settled(scenario.reported(scenario.lot().id()), "SCRAP");
        assertThatThrownBy(() -> jdbc.sql("update nonconformity set quantity_affected = 1 where id = ?::uuid")
                        .param(closed.id())
                        .update())
                .hasMessageContaining("cannot be changed");
    }
}
