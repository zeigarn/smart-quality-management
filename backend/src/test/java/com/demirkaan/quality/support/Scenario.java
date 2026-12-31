package com.demirkaan.quality.support;

import com.demirkaan.quality.shared.Role;
import com.demirkaan.quality.support.ApiClient.Answer;
import java.util.List;
import java.util.Map;
import org.springframework.boot.test.context.TestComponent;
import org.springframework.context.annotation.Lazy;

/** Brings records into the state that a test needs, through the API like a user. */
@TestComponent
@Lazy
public class Scenario {

    /** Two samples of a diameter from 19.98 to 20.02 mm, and one look at the surface. */
    public static final List<Map<String, Object>> CHARACTERISTICS = List.of(
            Map.of(
                    "name",
                    "Diameter",
                    "kind",
                    "NUMERIC",
                    "unit",
                    "mm",
                    "lowerLimit",
                    19.98,
                    "upperLimit",
                    20.02,
                    "sampleSize",
                    2),
            Map.of("name", "No scratches", "kind", "ATTRIBUTE", "sampleSize", 1));

    private final TestUsers users;

    Scenario(TestUsers users) {
        this.users = users;
    }

    public ApiClient operator() {
        return users.the(Role.OPERATOR);
    }

    public ApiClient engineer() {
        return users.the(Role.ENGINEER);
    }

    public ApiClient manager() {
        return users.the(Role.MANAGER);
    }

    public Answer product() {
        return engineer()
                .post("/api/products", Map.of("code", "P-" + TestUsers.unique(), "name", "Shaft"))
                .expect(201);
    }

    public Answer draft(String productId) {
        Answer draft =
                engineer().post("/api/products/" + productId + "/plans", null).expect(201);
        return engineer()
                .put("/api/plans/" + draft.id(), Map.of("characteristics", CHARACTERISTICS, "version", draft.version()))
                .expect(200);
    }

    public Answer releasedPlan(String productId) {
        Answer draft = draft(productId);
        return manager()
                .post("/api/plans/" + draft.id() + "/release", Map.of("version", draft.version()))
                .expect(200);
    }

    public Answer defectType() {
        return engineer()
                .post("/api/defect-types", Map.of("code", "D-" + TestUsers.unique(), "name", "Out of tolerance"))
                .expect(201);
    }
}
