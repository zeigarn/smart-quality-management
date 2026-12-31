package com.demirkaan.quality.identity;

import static org.assertj.core.api.Assertions.assertThat;

import com.demirkaan.quality.shared.Role;
import com.demirkaan.quality.support.ApiClient;
import com.demirkaan.quality.support.ApiClient.Answer;
import com.demirkaan.quality.support.Concurrently;
import com.demirkaan.quality.support.IntegrationTest;
import com.demirkaan.quality.support.TestUsers;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;

@IntegrationTest
class UserAdministrationIT {

    @Autowired
    TestUsers users;

    @Autowired
    JdbcClient jdbc;

    private Answer create(String email, Role role) {
        return users.the(Role.ADMIN).post("/api/users", Map.of("email", email, "fullName", "New Person", "role", role));
    }

    @Test
    void aNewUserHasToReplaceTheTemporaryPassword() {
        String email = "new-" + TestUsers.unique() + "@example.test";
        String temporary = create(email, Role.MANAGER).expect(201).text("temporaryPassword");

        ApiClient client = users.signedOut(email);
        assertThat(client.signIn(temporary)
                        .expect(200)
                        .body()
                        .path("mustChangePassword")
                        .asBoolean())
                .isTrue();
        client.get("/api/audit-events").expect(403, "password-change-required");
        client.put("/api/me/password", Map.of("currentPassword", temporary, "newPassword", "my own password 1"))
                .expect(200);
        client.get("/api/audit-events").expect(200);
    }

    @Test
    void anEmailAddressIsUsedOnlyOnce() {
        String email = "twice-" + TestUsers.unique() + "@example.test";
        create(email, Role.OPERATOR).expect(201);
        create(email.toUpperCase(java.util.Locale.ROOT), Role.OPERATOR).expect(409, "duplicate");
    }

    @Test
    void aResetEndsTheSessionsAndGivesANewTemporaryPassword() {
        ApiClient client = users.another(Role.OPERATOR);
        String id = client.get("/api/me").id();
        String temporary = users.the(Role.ADMIN)
                .post("/api/users/" + id + "/password-reset", Map.of("version", 0))
                .expect(200)
                .text("temporaryPassword");
        client.get("/api/me").expect(401);
        client.signIn(TestUsers.PASSWORD).expect(401);
        client.signIn(temporary).expect(200);
    }

    @Test
    void anAdministratorCannotResetTheOwnPassword() {
        ApiClient admin = users.the(Role.ADMIN);
        String id = admin.get("/api/me").id();
        admin.post("/api/users/" + id + "/password-reset", Map.of("version", 0)).expect(409);
        admin.get("/api/me").expect(200);
    }

    @Test
    void theSecondOfTwoEditsIsRefused() {
        String id = create("edit-" + TestUsers.unique() + "@example.test", Role.OPERATOR)
                .expect(201)
                .body()
                .path("user")
                .path("id")
                .asString();
        Map<String, Object> edit = Map.of("fullName", "First", "role", "OPERATOR", "active", true, "version", 0);
        users.the(Role.ADMIN).put("/api/users/" + id, edit).expect(200);
        users.the(Role.ADMIN).put("/api/users/" + id, edit).expect(409, "stale");
    }

    @Test
    void aMissingVersionIsNotTakenForZero() {
        ApiClient client = users.another(Role.OPERATOR);
        users.the(Role.ADMIN)
                .post("/api/users/" + client.get("/api/me").id() + "/password-reset", Map.of())
                .expect(400);
    }

    /** Both see two administrators. Without the lock, both would succeed and nobody could manage accounts. */
    @RepeatedTest(5)
    void twoAdministratorsCannotRemoveEachOtherAtTheSameMoment() {
        ApiClient ada = users.another(Role.ADMIN);
        ApiClient bob = users.another(Role.ADMIN);
        String adaId = ada.get("/api/me").id();
        String bobId = bob.get("/api/me").id();
        List<String> others = jdbc.sql(
                        "select id::text from app_user where role = 'ADMIN' and active and id::text not in (:ada, :bob)")
                .param("ada", adaId)
                .param("bob", bobId)
                .query(String.class)
                .list();
        jdbc.sql("update app_user set active = false where id::text in (:ids)")
                .param("ids", others)
                .update();
        try {
            Map<String, Object> close = Map.of("fullName", "X", "role", "ADMIN", "active", false, "version", 0);
            List<Integer> answers = Concurrently.run(
                    () -> ada.put("/api/users/" + bobId, close).status(),
                    () -> bob.put("/api/users/" + adaId, close).status());
            // The other one is refused, or is already signed out because the first request was a little faster.
            assertThat(answers).containsOnlyOnce(200).containsAnyOf(409, 401);
        } finally {
            jdbc.sql("update app_user set active = true where id::text in (:ids)")
                    .param("ids", others)
                    .update();
        }
    }

    @Test
    void theAuditLogTellsWhatHappenedAndHidesPasswords() {
        String email = "log-" + TestUsers.unique() + "@example.test";
        Answer created = create(email, Role.OPERATOR).expect(201);
        String id = created.body().path("user").path("id").asString();
        Answer log =
                users.the(Role.MANAGER).get("/api/audit-events?entityId=" + id).expect(200);
        assertThat(log.body().path("total").asInt()).isEqualTo(1);
        assertThat(log.body().path("items").path(0).path("action").asString()).isEqualTo("user.created");
        assertThat(log.body().toString()).contains(email).doesNotContain(created.text("temporaryPassword"));
    }
}
