package com.demirkaan.quality.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.demirkaan.quality.support.ApiClient.Answer;
import com.demirkaan.quality.support.Concurrently;
import com.demirkaan.quality.support.IntegrationTest;
import com.demirkaan.quality.support.Scenario;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;

@IntegrationTest
class CatalogIT {

    @Autowired
    Scenario scenario;

    @Autowired
    JdbcClient jdbc;

    private Answer putPlan(Answer plan, List<?> characteristics) {
        return scenario.engineer()
                .put("/api/plans/" + plan.id(), Map.of("characteristics", characteristics, "version", plan.version()));
    }

    private static Map<String, Object> diameter(String field, Object value) {
        Map<String, Object> characteristic = new HashMap<>(Scenario.CHARACTERISTICS.getFirst());
        characteristic.put(field, value);
        return characteristic;
    }

    @Test
    void aCodeIsUsedOnlyOnceInAnyCase() {
        String code = scenario.product().text("code");
        scenario.engineer()
                .post("/api/products", Map.of("code", code.toLowerCase(java.util.Locale.ROOT), "name", "Another"))
                .expect(409, "duplicate");
    }

    @Test
    void theSecondOfTwoEditsIsRefused() {
        Answer product = scenario.product();
        Map<String, Object> edit = Map.of("name", "Renamed", "active", true, "version", product.version());
        scenario.engineer().put("/api/products/" + product.id(), edit).expect(200);
        scenario.engineer().put("/api/products/" + product.id(), edit).expect(409, "stale");
    }

    @Test
    void aRevisionReplacesTheReleasedPlanAndStartsAsItsCopy() {
        String product = scenario.product().id();
        Answer first = scenario.releasedPlan(product);
        Answer second = scenario.engineer()
                .post("/api/products/" + product + "/plans", null)
                .expect(201);
        assertThat(second.body().path("revision").asInt()).isEqualTo(2);
        assertThat(second.body().path("characteristics").size()).isEqualTo(2);
        scenario.engineer().post("/api/products/" + product + "/plans", null).expect(409, "duplicate");

        scenario.manager()
                .post("/api/plans/" + second.id() + "/release", Map.of("version", second.version()))
                .expect(200);
        Answer plans =
                scenario.operator().get("/api/products/" + product + "/plans").expect(200);
        assertThat(plans.body().path(0).path("status").asString()).isEqualTo("RELEASED");
        assertThat(plans.body().path(1).path("status").asString()).isEqualTo("RETIRED");
        assertThat(plans.body().path(1).path("id").asString()).isEqualTo(first.id());
    }

    @Test
    void aReleasedPlanCannotBeChangedByTheApiOrBySql() {
        Answer plan = scenario.releasedPlan(scenario.product().id());
        putPlan(plan, List.of()).expect(409, "wrong-state");
        for (String sql : List.of(
                "update characteristic set upper_limit = 99 where plan_id = ?::uuid",
                "delete from characteristic where plan_id = ?::uuid",
                "update inspection_plan set status = 'DRAFT', released_at = null, released_by = null where id = ?::uuid",
                "delete from inspection_plan where id = ?::uuid")) {
            assertThatThrownBy(() -> jdbc.sql(sql).param(plan.id()).update()).hasMessageContaining("cannot be changed");
        }
    }

    @Test
    void anEmptyPlanCannotBeReleased() {
        Answer draft = scenario.engineer()
                .post("/api/products/" + scenario.product().id() + "/plans", null)
                .expect(201);
        scenario.manager()
                .post("/api/plans/" + draft.id() + "/release", Map.of("version", draft.version()))
                .expect(409, "empty-plan");
    }

    @Test
    void twoPeopleEditingTheLinesOfOnePlanNoticeEachOther() {
        Answer draft = scenario.draft(scenario.product().id());
        putPlan(draft, Scenario.CHARACTERISTICS).expect(200);
        putPlan(draft, Scenario.CHARACTERISTICS).expect(409, "stale");
    }

    @RepeatedTest(10)
    void savingTheSameDraftTwiceAtTheSameMomentIsNoticedToo() {
        String product = scenario.product().id();
        Answer draft = scenario.engineer()
                .post("/api/products/" + product + "/plans", null)
                .expect(201);
        Map<String, Object> body = Map.of("characteristics", Scenario.CHARACTERISTICS, "version", draft.version());
        List<Integer> answers = Concurrently.run(
                () -> scenario.engineer().put("/api/plans/" + draft.id(), body).status(),
                () -> scenario.manager().put("/api/plans/" + draft.id(), body).status());
        assertThat(answers).containsExactlyInAnyOrder(200, 409);
    }

    @Test
    void theLinesOfAPlanAreChecked() {
        Answer draft = scenario.draft(scenario.product().id());
        putPlan(draft, List.of(diameter("upperLimit", 1))).expect(400, "invalid");
        putPlan(draft, List.of(diameter("unit", " "))).expect(400, "invalid");
        putPlan(draft, List.of(diameter("lowerLimit", 19.98001))).expect(400, "invalid");
        putPlan(draft, List.of(diameter("sampleSize", 0))).expect(400, "invalid");
        putPlan(draft, List.of(diameter("kind", "GUESS"))).expect(400);
        putPlan(draft, List.of(Map.of("name", "x", "kind", "NUMERIC", "unit", "mm", "sampleSize", 1)))
                .expect(400, "invalid");
    }

    @RepeatedTest(3)
    void onlyOneOfTwoReleasesAtTheSameMomentSucceeds() {
        Answer draft = scenario.draft(scenario.product().id());
        String path = "/api/plans/" + draft.id() + "/release";
        Map<String, Object> body = Map.of("version", draft.version());
        List<Integer> answers = Concurrently.run(
                () -> scenario.manager().post(path, body).status(),
                () -> scenario.manager().post(path, body).status());
        assertThat(answers).containsExactlyInAnyOrder(200, 409);
    }

    @RepeatedTest(3)
    void onlyOneOfTwoNewDraftsAtTheSameMomentSucceeds() {
        String path = "/api/products/" + scenario.product().id() + "/plans";
        List<Integer> answers = Concurrently.run(
                () -> scenario.engineer().post(path, null).status(),
                () -> scenario.engineer().post(path, null).status());
        assertThat(answers).containsExactlyInAnyOrder(201, 409);
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/products/not-an-id", "/api/plans/1/release"})
    void aBrokenIdIsABadRequest(String path) {
        if (path.endsWith("release")) {
            scenario.manager().post(path, Map.of("version", 0)).expect(400);
        } else {
            scenario.engineer().get(path).expect(400);
        }
    }
}
