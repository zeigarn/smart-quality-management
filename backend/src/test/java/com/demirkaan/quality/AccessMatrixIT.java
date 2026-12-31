package com.demirkaan.quality;

import static org.assertj.core.api.Assertions.assertThat;

import com.demirkaan.quality.shared.Role;
import com.demirkaan.quality.support.ApiClient;
import com.demirkaan.quality.support.IntegrationTest;
import com.demirkaan.quality.support.TestUsers;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

/**
 * Every endpoint for every role. The second test fails when someone adds an endpoint and forgets it here.
 *
 * <p>The requests are about records that do not exist. A role that is allowed gets another error than 403.
 */
@IntegrationTest
class AccessMatrixIT {

    static final Set<Role> EVERYONE = EnumSet.allOf(Role.class);
    static final Set<Role> STAFF = EnumSet.of(Role.OPERATOR, Role.ENGINEER, Role.MANAGER);
    static final Set<Role> ENGINEERS = EnumSet.of(Role.ENGINEER, Role.MANAGER);
    static final Set<Role> MANAGER = EnumSet.of(Role.MANAGER);
    static final Set<Role> ADMIN = EnumSet.of(Role.ADMIN);

    static final String ID = "00000000-0000-7000-8000-000000000000";
    static final Map<String, Object> NOTE = Map.of("note", "x", "reason", "x", "version", 0);

    record Rule(String method, String path, Object body, Set<Role> roles) {
        String endpoint() {
            return method + " " + path.replaceAll("\\?.*", "");
        }
    }

    static final Map<String, Object> ITEM = Map.of("code", " ", "name", " ");
    static final Map<String, Object> ITEM_UPDATE = Map.of("name", "x", "active", true, "version", 0);
    static final Map<String, Object> ACTION = Map.of("title", "x", "ownerId", ID, "version", 0);

    static final List<Rule> RULES = List.of(
            new Rule("GET", "/api/me", null, EVERYONE),
            new Rule("GET", "/api/users", null, ADMIN),
            new Rule("POST", "/api/users", Map.of("email", "no", "fullName", "x", "role", "ADMIN"), Set.of()),
            new Rule(
                    "PUT",
                    "/api/users/{id}",
                    Map.of("fullName", "x", "role", "ADMIN", "active", true, "version", 0),
                    ADMIN),
            new Rule("POST", "/api/users/{id}/password-reset", NOTE, ADMIN),
            new Rule("GET", "/api/people", null, ENGINEERS),
            new Rule("GET", "/api/audit-events", null, EnumSet.of(Role.MANAGER, Role.ADMIN)),
            new Rule("GET", "/api/products", null, STAFF),
            new Rule("GET", "/api/products/{id}", null, STAFF),
            new Rule("POST", "/api/products", ITEM, Set.of()),
            new Rule("PUT", "/api/products/{id}", ITEM_UPDATE, ENGINEERS),
            new Rule("GET", "/api/products/{id}/plans", null, STAFF),
            new Rule("POST", "/api/products/{id}/plans", null, ENGINEERS),
            new Rule("PUT", "/api/plans/{id}", Map.of("characteristics", List.of(), "version", 0), ENGINEERS),
            new Rule("POST", "/api/plans/{id}/release", NOTE, MANAGER),
            new Rule("GET", "/api/defect-types", null, STAFF),
            new Rule("POST", "/api/defect-types", ITEM, Set.of()),
            new Rule("PUT", "/api/defect-types/{id}", ITEM_UPDATE, ENGINEERS),
            new Rule("GET", "/api/lots", null, STAFF),
            new Rule("GET", "/api/lots/{id}", null, STAFF),
            new Rule(
                    "POST",
                    "/api/lots",
                    Map.of("lotNumber", "x", "productId", ID, "quantity", 1, "producedOn", "2026-01-01"),
                    STAFF),
            new Rule("GET", "/api/lots/{lotId}/inspections", null, STAFF),
            new Rule("POST", "/api/lots/{lotId}/inspections", null, STAFF),
            new Rule("GET", "/api/lots/{lotId}/decision-check", null, STAFF),
            new Rule("POST", "/api/lots/{lotId}/release", NOTE, ENGINEERS),
            new Rule("POST", "/api/lots/{lotId}/reject", NOTE, ENGINEERS),
            new Rule("GET", "/api/inspections/{id}", null, STAFF),
            new Rule(
                    "PUT",
                    "/api/inspections/{id}/measurements",
                    Map.of("measurements", List.of(), "version", 0),
                    STAFF),
            new Rule("POST", "/api/inspections/{id}/complete", NOTE, STAFF),
            new Rule("POST", "/api/inspections/{id}/cancel", NOTE, ENGINEERS),
            new Rule("GET", "/api/nonconformities", null, STAFF),
            new Rule("GET", "/api/nonconformities/{id}", null, STAFF),
            new Rule(
                    "POST",
                    "/api/nonconformities",
                    Map.of(
                            "lotId",
                            ID,
                            "report",
                            Map.of("defectTypeId", ID, "severity", "MINOR", "quantityAffected", 1, "description", "x")),
                    STAFF),
            new Rule(
                    "POST",
                    "/api/nonconformities/{id}/disposition",
                    Map.of("disposition", "SCRAP", "reason", "x", "version", 0),
                    ENGINEERS),
            new Rule("POST", "/api/nonconformities/{id}/approval", Map.of("approved", true, "version", 0), MANAGER),
            new Rule(
                    "POST",
                    "/api/nonconformities/{id}/approval",
                    Map.of("approved", false, "note", "x", "version", 0),
                    MANAGER),
            new Rule("POST", "/api/nonconformities/{id}/close", NOTE, ENGINEERS),
            new Rule("POST", "/api/nonconformities/{id}/cancel", NOTE, ENGINEERS),
            new Rule("PUT", "/api/nonconformities/{id}/corrective-action", NOTE, ENGINEERS),
            new Rule("POST", "/api/nonconformities/{id}/corrective-action", ACTION, ENGINEERS),
            new Rule("GET", "/api/corrective-actions", null, STAFF),
            new Rule("GET", "/api/corrective-actions/{id}", null, STAFF),
            new Rule("POST", "/api/corrective-actions", ACTION, ENGINEERS),
            new Rule(
                    "PUT",
                    "/api/corrective-actions/{id}/root-cause",
                    Map.of("rootCause", "x", "version", 0),
                    ENGINEERS),
            new Rule(
                    "POST",
                    "/api/corrective-actions/{id}/tasks",
                    Map.of("description", "x", "assigneeId", ID, "dueOn", "2099-01-01", "version", 0),
                    ENGINEERS),
            new Rule(
                    "POST",
                    "/api/corrective-actions/{id}/verification",
                    Map.of("effective", true, "note", "x", "version", 0),
                    ENGINEERS),
            new Rule("GET", "/api/my-tasks", null, STAFF),
            new Rule("POST", "/api/tasks/{id}/complete", NOTE, STAFF),
            new Rule("GET", "/api/reports/summary", null, ENGINEERS),
            new Rule("GET", "/api/reports/defects?from=2026-01-01&to=2026-01-31", null, ENGINEERS),
            new Rule("GET", "/api/reports/inspections?from=2026-01-01&to=2026-01-31", null, ENGINEERS),
            new Rule("GET", "/api/reports/months?from=2026-01-01&to=2026-01-31", null, ENGINEERS));

    @Autowired
    TestUsers users;

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    RequestMappingHandlerMapping mappings;

    /** Creating a product, a defect type or a user has no harmless request, so these have their own test below. */
    @ParameterizedTest
    @EnumSource(Role.class)
    void aRoleCanDoWhatTheTableSaysAndNothingElse(Role role) {
        ApiClient client = users.the(role);
        for (Rule rule : RULES) {
            if (rule.roles().isEmpty()) {
                continue;
            }
            int status = client.send(rule.method(), rule.path().replaceAll("\\{.*?}", ID), rule.body())
                    .status();
            assertThat(status != 403)
                    .as("%s: %s answered %d", role, rule.endpoint(), status)
                    .isEqualTo(rule.roles().contains(role));
            assertThat(status).as("%s: %s", role, rule.endpoint()).isLessThan(500);
        }
    }

    @ParameterizedTest
    @EnumSource(Role.class)
    void creatingMasterDataAndAccountsIsLimitedToo(Role role) {
        ApiClient client = users.the(role);
        Map<String, Object> item = Map.of("code", "M-" + TestUsers.unique(), "name", "x");
        int item201 = ENGINEERS.contains(role) ? 201 : 403;
        client.post("/api/products", item).expect(item201);
        client.post("/api/defect-types", item).expect(item201);
        client.post(
                        "/api/users",
                        Map.of("email", TestUsers.unique() + "@example.test", "fullName", "x", "role", "OPERATOR"))
                .expect(role == Role.ADMIN ? 201 : 403);
    }

    @Test
    void withoutASessionNothingIsPossible() {
        ApiClient visitor = users.signedOut("nobody@example.test");
        for (Rule rule : RULES) {
            assertThat(visitor.send(rule.method(), rule.path().replaceAll("\\{.*?}", ID), rule.body())
                            .status())
                    .as(rule.endpoint())
                    .isEqualTo(401);
        }
    }

    @Test
    void theTableIsComplete() {
        Set<String> open = Set.of("POST /api/session", "DELETE /api/session", "PUT /api/me/password");
        Set<String> actual = mappings.getHandlerMethods().keySet().stream()
                .flatMap(AccessMatrixIT::endpoints)
                .filter(endpoint -> endpoint.contains(" /api/") && !open.contains(endpoint))
                .collect(Collectors.toCollection(TreeSet::new));
        Set<String> listed = RULES.stream().map(Rule::endpoint).collect(Collectors.toCollection(TreeSet::new));
        assertThat(listed).isEqualTo(actual);
    }

    private static Stream<String> endpoints(RequestMappingInfo info) {
        return info.getPatternValues().stream()
                .flatMap(
                        path -> info.getMethodsCondition().getMethods().stream().map(method -> method + " " + path));
    }
}
