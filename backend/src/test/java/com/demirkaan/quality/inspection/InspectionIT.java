package com.demirkaan.quality.inspection;

import static com.demirkaan.quality.support.Scenario.inspectionId;
import static com.demirkaan.quality.support.Scenario.version;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.demirkaan.quality.shared.Role;
import com.demirkaan.quality.support.ApiClient;
import com.demirkaan.quality.support.ApiClient.Answer;
import com.demirkaan.quality.support.Concurrently;
import com.demirkaan.quality.support.IntegrationTest;
import com.demirkaan.quality.support.Scenario;
import com.demirkaan.quality.support.TestUsers;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;

@IntegrationTest
class InspectionIT {

    @Autowired
    Scenario scenario;

    @Autowired
    TestUsers users;

    @Autowired
    JdbcClient jdbc;

    private Answer save(Answer inspection, Object body) {
        return scenario.operator().put("/api/inspections/" + inspectionId(inspection) + "/measurements", body);
    }

    private Answer complete(Answer inspection, Map<String, Object> body) {
        return scenario.operator().post("/api/inspections/" + inspectionId(inspection) + "/complete", body);
    }

    private long count(String sql, String id) {
        return jdbc.sql(sql).param(id).query(Long.class).single();
    }

    @Test
    void aGoodLotIsAcceptedAndThenReleased() {
        String lot = scenario.lot().id();
        Answer completed = scenario.accepted(lot);
        assertThat(completed.body().at("/summary/result").asString()).isEqualTo("ACCEPTED");
        assertThat(scenario.lotNow(lot).text("status")).isEqualTo("PENDING");

        scenario.release(scenario.operator(), lot).expect(403, "forbidden");
        scenario.release(scenario.engineer(), lot).expect(204);
        Answer released = scenario.lotNow(lot);
        assertThat(released.text("status")).isEqualTo("RELEASED");
        assertThat(released.text("decidedByName")).isEqualTo("Test ENGINEER");
        scenario.release(scenario.engineer(), lot).expect(409, "wrong-state");
        scenario.operator().post("/api/lots/" + lot + "/inspections", null).expect(409, "wrong-state");
    }

    @Test
    void aFailedMeasurementHoldsTheLotAndOpensANonconformity() {
        String lot = scenario.lot().id();
        Answer measured = scenario.measured(lot, false);
        assertThat(measured.body()
                        .at("/measurements")
                        .valueStream()
                        .filter(m -> !m.path("conforming").asBoolean())
                        .count())
                .isEqualTo(1);
        complete(measured, Map.of("version", version(measured))).expect(409, "nonconformity-required");
        assertThat(scenario.lotNow(lot).text("status")).isEqualTo("PENDING");

        Answer completed = complete(measured, Map.of("version", version(measured), "nonconformity", scenario.report()))
                .expect(200);
        assertThat(completed.body().at("/summary/result").asString()).isEqualTo("REJECTED");
        assertThat(scenario.lotNow(lot).text("status")).isEqualTo("ON_HOLD");
        scenario.release(scenario.manager(), lot).expect(409, "not-ready");
    }

    @Test
    void everySampleHasToBeMeasured() {
        Answer started = scenario.start(scenario.lot().id());
        complete(started, Map.of("version", version(started))).expect(409, "incomplete");
    }

    /** The samples of a characteristic are different parts. A plan for two of them cannot be carried out on one. */
    @Test
    void aLotWithFewerPartsThanSamplesIsMeasuredCompletely() {
        String lot = scenario.lotOf(1).id();
        Answer started = scenario.start(lot);
        assertThat(started.body().at("/everyPart").asBoolean()).isTrue();
        assertThat(started.body().at("/plan/characteristics/0/sampleSize").asInt())
                .isEqualTo(1);
        save(started, scenario.values(started, 20.0, 20.0, true)).expect(400, "invalid");

        String diameter = started.body().at("/plan/characteristics/0/id").asString();
        String surface = started.body().at("/plan/characteristics/1/id").asString();
        Answer measured = save(
                        started,
                        Map.of(
                                "measurements",
                                List.of(
                                        Map.of("characteristicId", diameter, "sampleNo", 1, "numericValue", 20),
                                        Map.of("characteristicId", surface, "sampleNo", 1, "attributeOk", true)),
                                "version",
                                version(started)))
                .expect(200);
        Answer completed =
                complete(measured, Map.of("version", version(measured))).expect(200);
        assertThat(completed.body().at("/plan/characteristics/0/sampleSize").asInt())
                .isEqualTo(1);
        scenario.release(scenario.engineer(), lot).expect(204);
    }

    @Test
    void aLotWithEnoughPartsIsMeasuredAsThePlanSays() {
        Answer started = scenario.start(scenario.lotOf(2).id());
        assertThat(started.body().at("/everyPart").asBoolean()).isFalse();
        assertThat(started.body().at("/plan/characteristics/0/sampleSize").asInt())
                .isEqualTo(2);
    }

    /** Version 1.1.0 did not count the parts, and its inspections may already have more values than that. */
    @Test
    void anInspectionFromAnOlderVersionKeepsTheSamplesOfItsPlan() {
        Answer started = scenario.start(scenario.lotOf(1).id());
        jdbc.sql("update inspection set parts_available = null where id = ?::uuid")
                .param(inspectionId(started))
                .update();
        Answer measured =
                save(started, scenario.values(started, 20.05, 20.05, true)).expect(200);
        assertThat(measured.body().at("/plan/characteristics/0/sampleSize").asInt())
                .isEqualTo(2);
        complete(measured, Map.of("version", version(measured), "nonconformity", scenario.report(1)))
                .expect(200);
    }

    @Test
    void partsThatLeftTheLotAreNoSamples() {
        String lot = scenario.lot().id();
        scenario.settled(scenario.reported(lot, 99), "SCRAP");
        Answer started = scenario.start(lot);
        assertThat(started.body().at("/plan/characteristics/0/sampleSize").asInt())
                .isEqualTo(1);

        String empty = scenario.lot().id();
        scenario.settled(scenario.reported(empty, 100), "SCRAP");
        scenario.operator().post("/api/lots/" + empty + "/inspections", null).expect(409, "no-parts-left");
    }

    /** Two samples outside the limits are two parts, whatever else is wrong with the lot. */
    @Test
    void aNonconformityHasAtLeastTheSamplesThatFailed() {
        Answer started = scenario.start(scenario.lot().id());
        Answer measured =
                save(started, scenario.values(started, 20.05, 20.05, false)).expect(200);
        complete(measured, Map.of("version", version(measured), "nonconformity", scenario.report(1)))
                .expect(400, "invalid");
        assertThat(scenario.lotNow(measured.body().at("/summary/lotId").asString())
                        .text("status"))
                .isEqualTo("PENDING");
        complete(measured, Map.of("version", version(measured), "nonconformity", scenario.report(2)))
                .expect(200);
    }

    /** "20.00" says more than "20": how exactly it was measured. */
    @Test
    void aValueKeepsTheDecimalsItWasMeasuredWith() {
        Answer started = scenario.start(scenario.lot().id());
        String diameter = started.body().at("/plan/characteristics/0/id").asString();
        Map<String, Object> exact =
                Map.of("characteristicId", diameter, "sampleNo", 1, "numericValue", 20, "decimals", 3);
        Map<String, Object> unknown = Map.of("characteristicId", diameter, "sampleNo", 2, "numericValue", 20);
        Answer saved = save(started, Map.of("measurements", List.of(exact, unknown), "version", version(started)))
                .expect(200);
        assertThat(saved.body().at("/measurements/0/decimals").asInt()).isEqualTo(3);
        assertThat(saved.body().at("/measurements/1/decimals").isNull()).isTrue();

        Map<String, Object> lessExact =
                Map.of("characteristicId", diameter, "sampleNo", 1, "numericValue", 20, "decimals", 1);
        save(saved, Map.of("measurements", List.of(lessExact, unknown), "version", version(saved)))
                .expect(200);
        List<String> log =
                jdbc.sql("""
                        select coalesce(details ->> 'values', details ->> 'changes') from audit_event
                        where entity_id = ?::uuid and action <> 'inspection.started' order by id
                        """).param(inspectionId(started)).query(String.class).list();
        assertThat(log).containsExactly("Diameter (1: 20.000, 2: 20)", "Diameter, sample 1: 20.000, now 20.0");
    }

    @Test
    void theDecimalsCannotContradictTheValue() {
        Answer started = scenario.start(scenario.lot().id());
        String diameter = started.body().at("/plan/characteristics/0/id").asString();
        String surface = started.body().at("/plan/characteristics/1/id").asString();
        for (Map<String, Object> wrong : List.<Map<String, Object>>of(
                Map.of("characteristicId", diameter, "sampleNo", 1, "numericValue", 20.01, "decimals", 1),
                Map.of("characteristicId", diameter, "sampleNo", 1, "numericValue", 20, "decimals", 5),
                Map.of("characteristicId", diameter, "sampleNo", 1, "numericValue", 20, "decimals", -1),
                Map.of("characteristicId", surface, "sampleNo", 1, "attributeOk", true, "decimals", 0))) {
            save(started, Map.of("measurements", List.of(wrong), "version", version(started)))
                    .expect(400, "invalid");
        }
    }

    @Test
    void onlyValuesThatFitThePlanAreSaved() {
        Answer started = scenario.start(scenario.lot().id());
        String diameter = started.body().at("/plan/characteristics/0/id").asString();
        String surface = started.body().at("/plan/characteristics/1/id").asString();
        List<Map<String, Object>> wrong = List.of(
                Map.of("characteristicId", diameter, "sampleNo", 3, "numericValue", 20),
                Map.of("characteristicId", diameter, "sampleNo", 0, "numericValue", 20),
                Map.of("characteristicId", diameter, "sampleNo", 1, "attributeOk", true),
                Map.of("characteristicId", diameter, "sampleNo", 1),
                Map.of("characteristicId", diameter, "sampleNo", 1, "numericValue", 20.00001),
                Map.of("characteristicId", surface, "sampleNo", 1, "numericValue", 1),
                Map.of(
                        "characteristicId",
                        diameter.replace(diameter.charAt(35), diameter.charAt(35) == 'a' ? 'b' : 'a'),
                        "sampleNo",
                        1,
                        "numericValue",
                        20));
        for (Map<String, Object> value : wrong) {
            save(started, Map.of("measurements", List.of(value), "version", version(started)))
                    .expect(400, "invalid");
        }
        Map<String, Object> one = Map.of("characteristicId", diameter, "sampleNo", 1, "numericValue", 20);
        save(started, Map.of("measurements", List.of(one, one), "version", version(started)))
                .expect(400, "invalid");
        assertThat(count("select count(*) from measurement where inspection_id = ?::uuid", inspectionId(started)))
                .isZero();
    }

    @Test
    void savingAgainReplacesTheValuesAndKeepsTheAuthorOfUnchangedOnes() {
        Answer started = scenario.start(scenario.lot().id());
        Answer first =
                save(started, scenario.values(started, 20.0, 20.01, true)).expect(200);
        ApiClient colleague = users.another(Role.MANAGER);
        Answer second = colleague
                .put(
                        "/api/inspections/" + inspectionId(started) + "/measurements",
                        scenario.values(first, 20.0, 19.99, true))
                .expect(200);
        List<String> authors = second.body()
                .at("/measurements")
                .valueStream()
                .map(m -> m.path("numericValue").asString() + " "
                        + m.path("recordedByName").asString())
                .toList();
        assertThat(authors).anyMatch(a -> a.startsWith("20") && a.endsWith("Test OPERATOR"));
        assertThat(authors).anyMatch(a -> a.startsWith("19.99") && a.endsWith("Test MANAGER"));

        Answer empty = save(second, Map.of("measurements", List.of(), "version", version(second)))
                .expect(200);
        assertThat(empty.body().at("/measurements").size()).isZero();
    }

    @Test
    void twoPeopleMeasuringTheSameLotDoNotOverwriteEachOther() {
        Answer started = scenario.start(scenario.lot().id());
        save(started, scenario.values(started, 20.0, 20.0, true)).expect(200);
        save(started, scenario.values(started, 19.99, 19.99, true)).expect(409, "stale");
    }

    @Test
    void aFinishedInspectionCannotBeChangedByTheApiOrBySql() {
        Answer completed = scenario.accepted(scenario.lot().id());
        String id = inspectionId(completed);
        save(completed, scenario.values(completed, 1, 1, false)).expect(409, "wrong-state");
        complete(completed, Map.of("version", version(completed))).expect(409, "wrong-state");
        for (String sql : List.of(
                "update measurement set numeric_value = 1 where inspection_id = ?::uuid",
                "delete from measurement where inspection_id = ?::uuid",
                "update inspection set result = 'REJECTED' where id = ?::uuid",
                "delete from inspection where id = ?::uuid")) {
            assertThatThrownBy(() -> jdbc.sql(sql).param(id).update()).hasMessageContaining("cannot be changed");
        }
    }

    @Test
    void anInspectionStartedByMistakeCanBeCancelledAndCountsForNothing() {
        String lot = scenario.lot().id();
        Answer started = scenario.start(lot);
        String path = "/api/inspections/" + inspectionId(started) + "/cancel";
        Map<String, Object> body = Map.of("reason", "Wrong lot", "version", version(started));
        scenario.operator().post(path, body).expect(403);
        scenario.engineer().post(path, body).expect(200);
        scenario.release(scenario.engineer(), lot).expect(409, "not-ready");
        scenario.accepted(lot);
        scenario.release(scenario.engineer(), lot).expect(204);
    }

    @Test
    void aBadValueCannotDisappearByCancelling() {
        Answer measured = scenario.measured(scenario.lot().id(), false);
        scenario.manager()
                .post(
                        "/api/inspections/" + inspectionId(measured) + "/cancel",
                        Map.of("reason", "Changed my mind", "version", version(measured)))
                .expect(409, "nonconforming-values");
    }

    @Test
    void aCorrectedValueStaysInTheAuditLog() {
        Answer measured = scenario.measured(scenario.lot().id(), false);
        save(measured, scenario.values(measured, 20.0, 20.01, true)).expect(200);
        String changes =
                jdbc.sql("""
                        select details ->> 'changes' from audit_event
                        where entity_id = ?::uuid and action = 'inspection.corrected'
                        """).param(inspectionId(measured)).query(String.class).single();
        assertThat(changes).endsWith(", sample 2: 20.05, now 20.01").doesNotContain("sample 1");
    }

    /** The row of a value names only the last author. The first one and the time are in the log. */
    @Test
    void whoEnteredAValueFirstIsStillKnownAfterACorrection() {
        Answer started = scenario.start(scenario.lot().id());
        Answer first =
                save(started, scenario.values(started, 20.0, 20.05, true)).expect(200);
        users.another(Role.MANAGER)
                .put(
                        "/api/inspections/" + inspectionId(started) + "/measurements",
                        scenario.values(first, 20.0, 20.01, true))
                .expect(200);
        List<String> log =
                jdbc.sql("""
                        select u.full_name || ' ' || e.action || ' ' || coalesce(e.details ->> 'values', '')
                        from audit_event e join app_user u on u.id = e.actor_id
                        where e.entity_id = ?::uuid order by e.id
                        """).param(inspectionId(started)).query(String.class).list();
        assertThat(log)
                .containsExactly(
                        "Test OPERATOR inspection.started ",
                        "Test OPERATOR inspection.measured Diameter (1: 20, 2: 20.05); No scratches (1: OK)",
                        "Test MANAGER inspection.corrected ");
    }

    @Test
    void aReportWithoutABadValueIsRefused() {
        Answer measured = scenario.measured(scenario.lot().id(), true);
        complete(measured, Map.of("version", version(measured), "nonconformity", scenario.report()))
                .expect(409, "nothing-found");
    }

    @Test
    void aLotNeedsAReleasedPlanOfItsProduct() {
        String product = scenario.product().id();
        scenario.draft(product);
        String lot = scenario.lot(product).id();
        scenario.operator().post("/api/lots/" + lot + "/inspections", null).expect(409, "no-released-plan");
    }

    /** The rule of the database, without the application: a lot is not measured with the plan of another product. */
    @Test
    void theDatabaseRefusesThePlanOfAnotherProduct() {
        String lot = scenario.lot().id();
        String otherPlan = scenario.releasedPlan(scenario.product().id()).id();
        assertThatThrownBy(() -> jdbc.sql("""
                        insert into inspection (lot_id, product_id, plan_id, started_by)
                        select l.id, l.product_id, ?::uuid, l.created_by from lot l where l.id = ?::uuid
                        """).params(otherPlan, lot).update())
                .hasMessageContaining("violates foreign key constraint");
    }

    @RepeatedTest(5)
    void onlyOneOfTwoInspectionsStartedAtTheSameMomentSucceeds() {
        String path = "/api/lots/" + scenario.lot().id() + "/inspections";
        List<Integer> answers = Concurrently.run(
                () -> scenario.operator().post(path, null).status(),
                () -> scenario.engineer().post(path, null).status());
        assertThat(answers).containsExactlyInAnyOrder(201, 409);
    }

    @RepeatedTest(5)
    void completingTwiceAtTheSameMomentOpensOneNonconformity() {
        String lot = scenario.lot().id();
        Answer measured = scenario.measured(lot, false);
        Map<String, Object> body = Map.of("version", version(measured), "nonconformity", scenario.report());
        String path = "/api/inspections/" + inspectionId(measured) + "/complete";
        List<Integer> answers = Concurrently.run(
                () -> scenario.operator().post(path, body).status(),
                () -> scenario.engineer().post(path, body).status());
        assertThat(answers).containsExactlyInAnyOrder(200, 409);
        assertThat(count("select count(*) from nonconformity where lot_id = ?::uuid", lot))
                .isEqualTo(1);
    }

    /** A bad value may not end up in an inspection that has just been accepted. */
    @RepeatedTest(10)
    void savingAValueAndCompletingAtTheSameMomentDoNotBothSucceed() {
        String lot = scenario.lot().id();
        Answer measured = scenario.measured(lot, true);
        List<Integer> answers = Concurrently.run(
                () -> save(measured, scenario.values(measured, 20.0, 25.0, true))
                        .status(),
                () -> complete(measured, Map.of("version", version(measured))).status());
        assertThat(answers).containsExactlyInAnyOrder(200, 409);
        assertThat(count("""
                select count(*) from inspection i join measurement m on m.inspection_id = i.id
                where i.lot_id = ?::uuid and i.result = 'ACCEPTED' and not m.conforming
                """, lot)).isZero();
    }

    /** The lock on the lot decides who comes first. In no order may a released lot have an open nonconformity. */
    @RepeatedTest(10)
    void aReleaseAndANewNonconformityAtTheSameMomentDoNotMissEachOther() {
        String lot = scenario.lot().id();
        scenario.accepted(lot);
        Map<String, Object> report = Map.of("lotId", lot, "report", scenario.report());
        int version = scenario.lotNow(lot).version();
        List<Integer> answers = Concurrently.run(
                () -> scenario.engineer()
                        .post("/api/lots/" + lot + "/release", Map.of("version", version))
                        .status(),
                () -> scenario.operator().post("/api/nonconformities", report).status());
        assertThat(answers.get(1)).isEqualTo(201);
        assertThat(answers.get(0)).isIn(204, 409);
        assertThat(scenario.lotNow(lot).text("status")).isEqualTo("ON_HOLD");
    }
}
