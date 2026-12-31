package com.demirkaan.quality.lot;

import static org.assertj.core.api.Assertions.assertThat;

import com.demirkaan.quality.support.ApiClient.Answer;
import com.demirkaan.quality.support.IntegrationTest;
import com.demirkaan.quality.support.Scenario;
import com.demirkaan.quality.support.TestUsers;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

@IntegrationTest
class LotIT {

    @Autowired
    Scenario scenario;

    @Autowired
    Clock clock;

    private Answer create(String number, String product, int quantity, LocalDate producedOn) {
        return scenario.operator()
                .post(
                        "/api/lots",
                        Map.of(
                                "lotNumber",
                                number,
                                "productId",
                                product,
                                "quantity",
                                quantity,
                                "producedOn",
                                producedOn));
    }

    @Test
    void theInputIsChecked() {
        String product = scenario.product().id();
        LocalDate today = LocalDate.now(clock);
        String number = "L-" + TestUsers.unique();
        create(number, product, 0, today).expect(400, "invalid");
        create(" ", product, 1, today).expect(400, "invalid");
        create(number, product, 1, today.plusDays(1)).expect(400, "invalid");
        create(number, number, 1, today).expect(400);
        create(number, product, 1, today).expect(201);
        create(number.toUpperCase(java.util.Locale.ROOT), product, 1, today).expect(409, "duplicate");
    }

    @Test
    void halfAPartIsRefused() {
        String product = scenario.product().id();
        scenario.operator()
                .post(
                        "/api/lots",
                        Map.of(
                                "lotNumber",
                                "L-half",
                                "productId",
                                product,
                                "quantity",
                                2.5,
                                "producedOn",
                                "2026-12-01"))
                .expect(400);
    }

    @Test
    void aProductOutOfUseGetsNoNewLots() {
        Answer product = scenario.product();
        scenario.engineer()
                .put(
                        "/api/products/" + product.id(),
                        Map.of("name", "Old", "active", false, "version", product.version()))
                .expect(200);
        create("L-" + TestUsers.unique(), product.id(), 1, LocalDate.now(clock)).expect(400, "invalid");
    }

    @Test
    void theListIsSearchedFilteredAndPaged() {
        Answer product = scenario.product();
        for (int i = 0; i < 26; i++) {
            scenario.lot(product.id());
        }
        String search = "/api/lots?productId=" + product.id();
        Answer first = scenario.operator().get(search).expect(200);
        assertThat(first.body().path("total").asInt()).isEqualTo(26);
        assertThat(first.body().path("items").size()).isEqualTo(25);
        assertThat(scenario.operator()
                        .get(search + "&page=1")
                        .body()
                        .path("items")
                        .size())
                .isEqualTo(1);
        assertThat(scenario.operator()
                        .get("/api/lots?status=PENDING&q=" + product.text("code"))
                        .body()
                        .path("total")
                        .asInt())
                .isEqualTo(26);
        assertThat(scenario.operator()
                        .get(search + "&status=RELEASED")
                        .body()
                        .path("total")
                        .asInt())
                .isZero();
        scenario.operator().get(search + "&page=-1").expect(400, "invalid");
    }
}
