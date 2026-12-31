package com.demirkaan.quality.correctiveaction;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.demirkaan.quality.shared.Role;
import com.demirkaan.quality.support.ApiClient;
import com.demirkaan.quality.support.ApiClient.Answer;
import com.demirkaan.quality.support.Concurrently;
import com.demirkaan.quality.support.IntegrationTest;
import com.demirkaan.quality.support.Scenario;
import com.demirkaan.quality.support.TestUsers;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;

@IntegrationTest
class CorrectiveActionIT {

    static final String LATER = "2099-01-01";

    @Autowired
    Scenario scenario;

    @Autowired
    TestUsers users;

    @Autowired
    JdbcClient jdbc;

    private String id(ApiClient person) {
        return person.get("/api/me").id();
    }

    private Answer open(ApiClient owner) {
        return scenario.engineer()
                .post("/api/corrective-actions", Map.of("title", "Tool wear", "ownerId", id(owner)))
                .expect(201);
    }

    private Answer cause(Answer action) {
        return scenario.engineer()
                .put(
                        "/api/corrective-actions/" + action.id() + "/root-cause",
                        Map.of("rootCause", "The tool is changed too late", "version", action.version()))
                .expect(200);
    }

    private Answer task(Answer action, ApiClient assignee) {
        return scenario.engineer()
                .post(
                        "/api/corrective-actions/" + action.id() + "/tasks",
                        Map.of(
                                "description",
                                "Replace the tool",
                                "assigneeId",
                                id(assignee),
                                "dueOn",
                                LATER,
                                "version",
                                action.version()))
                .expect(201);
    }

    private Answer complete(ApiClient by, Answer action, int index) {
        return by.post(
                "/api/tasks/" + action.body().at("/tasks/" + index + "/id").asString() + "/complete",
                Map.of("note", "Done"));
    }

    private Answer verify(ApiClient by, Answer action, boolean effective) {
        return by.post(
                "/api/corrective-actions/" + action.id() + "/verification",
                Map.of("effective", effective, "note", "Three lots without the defect", "version", action.version()));
    }

    @Test
    void fromTheCauseToAnIndependentVerification() {
        ApiClient owner = users.another(Role.ENGINEER);
        ApiClient assignee = users.another(Role.OPERATOR);
        Answer action = task(cause(open(owner)), assignee);
        assertThat(action.text("status")).isEqualTo("IN_PROGRESS");
        assertThat(assignee.get("/api/my-tasks").body().size()).isEqualTo(1);

        complete(scenario.operator(), action, 0).expect(403, "not-your-task");
        Answer done = complete(assignee, action, 0).expect(200);
        assertThat(done.text("status")).isEqualTo("VERIFICATION");
        assertThat(assignee.get("/api/my-tasks").body().size()).isZero();

        verify(owner, done, true).expect(403, "own-work");
        Answer notYet = verify(scenario.manager(), done, false).expect(200);
        assertThat(notYet.text("status")).isEqualTo("IN_PROGRESS");
        Answer again = complete(assignee, task(notYet, assignee), 1).expect(200);
        assertThat(verify(scenario.manager(), again, true).expect(200).text("status"))
                .isEqualTo("CLOSED");
        assertThatThrownBy(() -> jdbc.sql("update corrective_action set title = 'x' where id = ?::uuid")
                        .param(action.id())
                        .update())
                .hasMessageContaining("cannot be changed");
    }

    @Test
    void aManagerCanCompleteTheTaskOfSomeoneWhoLeft() {
        Answer action = task(cause(open(scenario.engineer())), users.another(Role.OPERATOR));
        complete(scenario.manager(), action, 0).expect(200);
    }

    @Test
    void severalNonconformitiesShareOneAction() {
        Answer first = scenario.reported(scenario.lot().id());
        Answer opened = scenario.engineer()
                .post(
                        "/api/nonconformities/" + first.id() + "/corrective-action",
                        Map.of("title", "Tool wear", "ownerId", id(scenario.engineer()), "version", first.version()))
                .expect(201);
        String action = opened.text("correctiveActionId");
        Answer second = scenario.settled(scenario.reported(scenario.lot().id()), "SCRAP");
        scenario.engineer()
                .put(
                        "/api/nonconformities/" + second.id() + "/corrective-action",
                        Map.of("correctiveActionId", action, "version", second.version()))
                .expect(200);
        assertThat(scenario.operator()
                        .get("/api/nonconformities?correctiveActionId=" + action)
                        .body()
                        .path("total")
                        .asInt())
                .isEqualTo(2);
    }

    @Test
    void theInputIsChecked() {
        String operator = id(scenario.operator());
        scenario.engineer()
                .post("/api/corrective-actions", Map.of("title", "x", "ownerId", operator))
                .expect(400, "invalid");
        Answer action = open(scenario.engineer());
        scenario.engineer()
                .post(
                        "/api/corrective-actions/" + action.id() + "/tasks",
                        Map.of("description", "x", "assigneeId", operator, "dueOn", "2020-01-01", "version", 0))
                .expect(400, "invalid");
        scenario.operator()
                .put("/api/corrective-actions/" + action.id() + "/root-cause", Map.of("rootCause", "x", "version", 0))
                .expect(403);
    }

    @Test
    void clickingTwiceAddsATaskOnce() {
        ApiClient assignee = users.another(Role.OPERATOR);
        Answer action = task(cause(open(scenario.engineer())), assignee);
        task(action, assignee);
        assertThatThrownBy(() -> task(action, assignee)).hasMessageContaining("stale");
        assertThat(scenario.operator()
                        .get("/api/corrective-actions/" + action.id())
                        .body()
                        .at("/tasks")
                        .size())
                .isEqualTo(2);
    }

    /** Without the lock, each would see the other task as open, and the action would never reach its verification. */
    @RepeatedTest(10)
    void completingTheLastTwoTasksAtTheSameMomentStartsTheVerification() {
        ApiClient other = users.another(Role.OPERATOR);
        Answer action = task(task(cause(open(scenario.engineer())), other), other);
        List<Integer> answers = Concurrently.run(
                () -> complete(other, action, 0).status(),
                () -> complete(scenario.manager(), action, 1).status());
        assertThat(answers).containsExactly(200, 200);
        assertThat(scenario.operator()
                        .get("/api/corrective-actions/" + action.id())
                        .text("status"))
                .isEqualTo("VERIFICATION");
    }

    /**
     * A page with the newest version but without the newest task would let a manager decide about work they have not
     * seen. Every answer has to be a state that really existed.
     */
    @Test
    void anAnswerNeverMixesTheVersionOfOneStateWithTheTasksOfAnother() {
        Answer action = open(scenario.engineer());
        Set<String> real = ConcurrentHashMap.newKeySet();
        real.add(state(action));
        AtomicBoolean done = new AtomicBoolean();
        Callable<Set<String>> reader = () -> {
            Set<String> seen = new HashSet<>();
            while (!done.get()) {
                seen.add(state(scenario.manager().get("/api/corrective-actions/" + action.id())));
            }
            return seen;
        };
        Callable<Set<String>> writer = () -> {
            try {
                Answer now = action;
                for (int i = 0; i < 60; i++) {
                    now = task(now, scenario.operator());
                    real.add(state(now));
                }
            } finally {
                done.set(true);
            }
            return Set.of();
        };
        List<Set<String>> seen = Concurrently.run(writer, reader, reader, reader);
        seen.forEach(states -> assertThat(real).containsAll(states));
    }

    private static String state(Answer action) {
        return "version " + action.version() + ", tasks "
                + action.body().path("tasks").size();
    }
}
