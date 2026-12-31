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

    /** A lot of 100 parts of a product with a released plan. */
    public Answer lot() {
        String product = product().id();
        releasedPlan(product);
        return lot(product);
    }

    public Answer lot(String productId) {
        return lot(productId, "2026-12-01");
    }

    public Answer lot(String productId, String producedOn) {
        return lot(productId, producedOn, 100);
    }

    /** A lot of a product with a released plan. */
    public Answer lotOf(int quantity) {
        String product = product().id();
        releasedPlan(product);
        return lot(product, "2026-12-01", quantity);
    }

    private Answer lot(String productId, String producedOn, int quantity) {
        return operator()
                .post(
                        "/api/lots",
                        Map.of(
                                "lotNumber",
                                "L-" + TestUsers.unique(),
                                "productId",
                                productId,
                                "quantity",
                                quantity,
                                "producedOn",
                                producedOn))
                .expect(201);
    }

    public Answer start(String lotId) {
        return operator().post("/api/lots/" + lotId + "/inspections", null).expect(201);
    }

    /** @param inspection an answer with "summary" and "plan" */
    public Map<String, Object> values(Answer inspection, double first, double second, boolean surface) {
        String diameter = inspection.body().at("/plan/characteristics/0/id").asString();
        String scratches = inspection.body().at("/plan/characteristics/1/id").asString();
        return Map.of(
                "measurements",
                List.of(
                        Map.of("characteristicId", diameter, "sampleNo", 1, "numericValue", first),
                        Map.of("characteristicId", diameter, "sampleNo", 2, "numericValue", second),
                        Map.of("characteristicId", scratches, "sampleNo", 1, "attributeOk", surface)),
                "version",
                version(inspection));
    }

    public static int version(Answer inspection) {
        return inspection.body().at("/summary/version").asInt();
    }

    public static String inspectionId(Answer inspection) {
        return inspection.body().at("/summary/id").asString();
    }

    /** Started and measured, but not completed. */
    public Answer measured(String lotId, boolean good) {
        Answer started = start(lotId);
        return operator()
                .put(
                        "/api/inspections/" + inspectionId(started) + "/measurements",
                        values(started, 20.0, good ? 20.02 : 20.05, true))
                .expect(200);
    }

    public Map<String, Object> report() {
        return report(4);
    }

    public Map<String, Object> report(int quantityAffected) {
        return Map.of(
                "defectTypeId",
                defectType().id(),
                "severity",
                "MAJOR",
                "quantityAffected",
                quantityAffected,
                "description",
                "Diameter too large");
    }

    public Answer accepted(String lotId) {
        Answer measured = measured(lotId, true);
        return operator()
                .post("/api/inspections/" + inspectionId(measured) + "/complete", Map.of("version", version(measured)))
                .expect(200);
    }

    /** @return the nonconformity of a rejected inspection */
    public Answer rejected(String lotId) {
        Answer measured = measured(lotId, false);
        Answer completed = operator()
                .post(
                        "/api/inspections/" + inspectionId(measured) + "/complete",
                        Map.of("version", version(measured), "nonconformity", report()))
                .expect(200);
        return operator()
                .get("/api/nonconformities/"
                        + completed.body().at("/summary/nonconformityId").asString())
                .expect(200);
    }

    public Answer reported(String lotId) {
        return reported(lotId, 4);
    }

    public Answer reported(String lotId, int quantityAffected) {
        return operator()
                .post("/api/nonconformities", Map.of("lotId", lotId, "report", report(quantityAffected)))
                .expect(201);
    }

    public Answer decide(ApiClient by, Answer nonconformity, String disposition) {
        return by.post(
                "/api/nonconformities/" + nonconformity.id() + "/disposition",
                Map.of("disposition", disposition, "reason", "Because", "version", nonconformity.version()));
    }

    public Answer approve(ApiClient by, Answer nonconformity) {
        return by.post(
                "/api/nonconformities/" + nonconformity.id() + "/approval",
                Map.of("approved", true, "version", nonconformity.version()));
    }

    public Answer close(ApiClient by, Answer nonconformity) {
        return by.post(
                "/api/nonconformities/" + nonconformity.id() + "/close",
                Map.of("note", "Done", "version", nonconformity.version()));
    }

    /** @param alreadyRemoved how many of these parts another nonconformity has taken out of the lot before */
    public Answer close(ApiClient by, Answer nonconformity, int alreadyRemoved) {
        return by.post(
                "/api/nonconformities/" + nonconformity.id() + "/close",
                Map.of("note", "Done", "alreadyRemoved", alreadyRemoved, "version", nonconformity.version()));
    }

    /** Decided and carried out by the engineer, with approval where it is needed. */
    public Answer settled(Answer nonconformity, String disposition) {
        Answer decided = decide(engineer(), nonconformity, disposition).expect(200);
        if (disposition.equals("USE_AS_IS")) {
            decided = approve(manager(), decided).expect(200);
        }
        return close(engineer(), decided).expect(200);
    }

    public Answer lotNow(String lotId) {
        return operator().get("/api/lots/" + lotId).expect(200);
    }

    public Answer release(ApiClient by, String lotId) {
        return by.post(
                "/api/lots/" + lotId + "/release",
                Map.of("version", lotNow(lotId).version()));
    }

    public Answer reject(ApiClient by, String lotId) {
        return by.post(
                "/api/lots/" + lotId + "/reject",
                Map.of("note", "Nothing left to use", "version", lotNow(lotId).version()));
    }
}
