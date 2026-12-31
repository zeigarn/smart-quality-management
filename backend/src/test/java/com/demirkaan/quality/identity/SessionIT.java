package com.demirkaan.quality.identity;

import static org.assertj.core.api.Assertions.assertThat;

import com.demirkaan.quality.shared.Role;
import com.demirkaan.quality.support.ApiClient;
import com.demirkaan.quality.support.ApiClient.Answer;
import com.demirkaan.quality.support.IntegrationTest;
import com.demirkaan.quality.support.TestUsers;
import java.time.Clock;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;

@IntegrationTest
class SessionIT {

    @Autowired
    TestUsers users;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    Clock clock;

    private String userId(ApiClient client) {
        return client.get("/api/me").expect(200).id();
    }

    private Answer update(String id, Role role, boolean active) {
        ApiClient admin = users.the(Role.ADMIN);
        int version = jdbc.sql("select version from app_user where id = ?::uuid")
                .param(id)
                .query(Integer.class)
                .single();
        return admin.put(
                "/api/users/" + id, Map.of("fullName", "Changed", "role", role, "active", active, "version", version));
    }

    @Test
    void aSignedOutVisitorGetsNoData() {
        ApiClient visitor = users.signedOut("nobody@example.test");
        visitor.get("/api/me").expect(401, "signed-out");
        visitor.get("/api/users").expect(401, "signed-out");
    }

    @Test
    void signInAndSignOut() {
        ApiClient client = users.signedOut(users.create(Role.OPERATOR));
        assertThat(client.signIn(TestUsers.PASSWORD).expect(200).text("role")).isEqualTo("OPERATOR");
        client.get("/api/me").expect(200);
        client.delete("/api/session").expect(204);
        client.get("/api/me").expect(401);
    }

    /** Otherwise the pages would take "today" from the computer in front of them. */
    @Test
    void thePagesLearnTheTimeZoneOfTheFactory() {
        assertThat(users.the(Role.OPERATOR).get("/api/me").expect(200).text("timeZone"))
                .isEqualTo(clock.getZone().getId());
    }

    @Test
    void theEmailAddressMayBeTypedInAnotherCase() {
        String email = users.create(Role.OPERATOR);
        users.signedOut(email.toUpperCase(java.util.Locale.ROOT))
                .signIn(TestUsers.PASSWORD)
                .expect(200);
    }

    @Test
    void theAnswerDoesNotTellWhetherAnAccountExists() {
        Answer unknown = users.signedOut("unknown-" + TestUsers.unique() + "@example.test")
                .signIn("wrong password!")
                .expect(401, "bad-credentials");
        Answer known = users.signedOut(users.create(Role.OPERATOR))
                .signIn("wrong password!")
                .expect(401, "bad-credentials");
        assertThat(known.body()).isEqualTo(unknown.body());
    }

    @Test
    void theSessionCookieIsHiddenFromScriptsAndChangesAtSignIn() {
        ApiClient client = users.signedOut(users.create(Role.OPERATOR));
        String cookie = client.signIn(TestUsers.PASSWORD).raw().headers().allValues("Set-Cookie").stream()
                .filter(value -> value.startsWith("SESSION="))
                .findFirst()
                .orElseThrow();
        assertThat(cookie).contains("HttpOnly").contains("SameSite=Lax");
        String first = client.cookie("SESSION");
        client.signIn(TestUsers.PASSWORD).expect(200);
        assertThat(client.cookie("SESSION")).isNotEqualTo(first);
    }

    @Test
    void aChangeWithoutTheCsrfTokenIsRefused() {
        ApiClient client = users.another(Role.OPERATOR);
        client.send("DELETE", "/api/session", null, null).expect(403, "csrf");
        client.send("DELETE", "/api/session", null, "guessed").expect(403, "csrf");
        client.get("/api/me").expect(200);
    }

    @Test
    void aClosedAccountIsOutAtTheNextRequest() {
        ApiClient client = users.another(Role.OPERATOR);
        String id = userId(client);
        update(id, Role.OPERATOR, false).expect(200);
        client.get("/api/me").expect(401);
        client.signIn(TestUsers.PASSWORD).expect(401, "bad-credentials");

        // Opening the account again does not bring the old session back.
        update(id, Role.OPERATOR, true).expect(200);
        client.get("/api/me").expect(401);
    }

    @Test
    void aNewRoleCountsFromTheNextRequest() {
        ApiClient client = users.another(Role.ADMIN);
        client.get("/api/users").expect(200);
        update(userId(client), Role.OPERATOR, true).expect(200);
        client.get("/api/users").expect(403, "forbidden");
    }

    @Test
    void changingThePasswordEndsTheOtherSessions() {
        String email = users.create(Role.OPERATOR);
        ApiClient here = users.signedOut(email);
        ApiClient elsewhere = users.signedOut(email);
        here.signIn(TestUsers.PASSWORD).expect(200);
        elsewhere.signIn(TestUsers.PASSWORD).expect(200);

        here.put("/api/me/password", Map.of("currentPassword", "wrong", "newPassword", "a completely new one"))
                .expect(400);
        here.put("/api/me/password", Map.of("currentPassword", TestUsers.PASSWORD, "newPassword", "short"))
                .expect(400, "invalid");
        here.put(
                        "/api/me/password",
                        Map.of("currentPassword", TestUsers.PASSWORD, "newPassword", "a completely new one"))
                .expect(200);

        here.get("/api/me").expect(200);
        elsewhere.get("/api/me").expect(401);
        elsewhere.signIn(TestUsers.PASSWORD).expect(401);
        elsewhere.signIn("a completely new one").expect(200);
    }

    @Test
    void guessingIsStoppedAfterTenAttempts() {
        String email = users.create(Role.OPERATOR);
        ApiClient attacker = users.signedOut(email);
        for (int i = 0; i < LoginThrottle.PER_ACCOUNT; i++) {
            attacker.signIn("guess number " + i).expect(401);
        }
        attacker.signIn(TestUsers.PASSWORD).expect(429, "too-many-requests");
    }

    @Test
    void aBrokenRequestGetsAnAnswerThatNamesTheFields() {
        ApiClient client = users.signedOut("x@example.test");
        Answer answer = client.post("/api/session", Map.of("email", "", "password", "x"))
                .expect(400, "invalid");
        assertThat(answer.body().path("errors").path(0).path("field").asString())
                .isEqualTo("email");
        // In English, whatever language the computer that runs this has.
        assertThat(answer.body().path("errors").path(0).path("message").asString())
                .isEqualTo("Fill in this field.");
        client.post("/api/session", "{not json").expect(400);
    }

    @Test
    void unusableAndHugeRequestsAreRefusedWithoutAnError() {
        ApiClient visitor = users.signedOut("x@example.test");
        visitor.post("/api/session", Map.of("email", "a\u0000", "password", "x"))
                .expect(400, "invalid");
        String huge = "{\"email\": \"" + "a".repeat(3_000_000) + "\"}";
        assertThat(visitor.post("/api/session", huge).status()).isEqualTo(413);
        ApiClient engineer = users.the(Role.ENGINEER);
        engineer.get("/api/lots?q=%00").expect(400, "invalid");
        engineer.get("/api/reports/defects?from=2026-01-01&to=%2B999999999-12-31")
                .expect(400, "invalid");
    }
}
