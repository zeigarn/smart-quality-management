package com.demirkaan.quality.reporting;

import static org.assertj.core.api.Assertions.assertThat;

import com.demirkaan.quality.support.ApiClient.Answer;
import com.demirkaan.quality.support.IntegrationTest;
import com.demirkaan.quality.support.Scenario;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

@IntegrationTest
class ReportIT {

    @Autowired
    Scenario scenario;

    @Autowired
    Clock clock;

    private JsonNode summary() {
        return scenario.engineer().get("/api/reports/summary").expect(200).body();
    }

    @Test
    void theSummaryCountsWhatNeedsAttention() {
        JsonNode before = summary();
        Answer found = scenario.rejected(scenario.lot().id());
        JsonNode after = summary();
        assertThat(after.path("lotsOnHold").asInt())
                .isEqualTo(before.path("lotsOnHold").asInt() + 1);
        assertThat(after.path("decisionsNeeded").asInt())
                .isEqualTo(before.path("decisionsNeeded").asInt() + 1);
        scenario.decide(scenario.engineer(), found, "USE_AS_IS").expect(200);
        assertThat(summary().path("awaitingApproval").asInt())
                .isEqualTo(before.path("awaitingApproval").asInt() + 1);
    }

    @Test
    void theReportsCountOneProductWithinTheDays() {
        LocalDate today = LocalDate.now(clock);
        String product = scenario.product().id();
        scenario.releasedPlan(product);
        String lot = scenario.lot(product).id();
        scenario.settled(scenario.rejected(lot), "REWORK");
        scenario.accepted(lot);
        Answer mistake = scenario.reported(lot);
        scenario.manager()
                .post(
                        "/api/nonconformities/" + mistake.id() + "/cancel",
                        Map.of("note", "Mistake", "version", mistake.version()))
                .expect(200);

        JsonNode defects = scenario.engineer()
                .get("/api/reports/defects?productId=%s&from=%s&to=%s".formatted(product, today, today))
                .expect(200)
                .body();
        assertThat(defects.size()).isEqualTo(1);
        assertThat(defects.at("/0/nonconformities").asInt()).isEqualTo(1);
        assertThat(defects.at("/0/quantityAffected").asInt()).isEqualTo(4);

        List<JsonNode> inspections = scenario.engineer()
                .get("/api/reports/inspections?from=%s&to=%s".formatted(today, today))
                .expect(200)
                .body()
                .valueStream()
                .filter(row -> row.path("productId").asString().equals(product))
                .toList();
        assertThat(inspections).hasSize(1);
        assertThat(inspections.getFirst().path("completed").asInt()).isEqualTo(2);
        assertThat(inspections.getFirst().path("rejected").asInt()).isEqualTo(1);

        LocalDate yesterday = today.minusDays(1);
        assertThat(scenario.engineer()
                        .get("/api/reports/defects?productId=%s&from=%s&to=%s".formatted(product, yesterday, yesterday))
                        .body()
                        .size())
                .isZero();
        scenario.engineer()
                .get("/api/reports/defects?from=%s&to=%s".formatted(today, yesterday))
                .expect(400, "invalid");
    }

    @Test
    void theMonthsCountEachInspectedLotOnceWhereItWasProduced() {
        String product = scenario.product().id();
        scenario.releasedPlan(product);
        // Rejected, reworked and accepted: one lot with two inspections.
        String reworked = scenario.lot(product, "2025-03-31").id();
        scenario.settled(scenario.rejected(reworked), "REWORK");
        scenario.accepted(reworked);
        scenario.accepted(scenario.lot(product, "2025-03-01").id());
        scenario.accepted(scenario.lot(product, "2025-05-10").id());
        // Not inspected, not completed, and outside the days.
        scenario.lot(product, "2025-04-10");
        scenario.measured(scenario.lot(product, "2025-04-11").id(), false);
        scenario.accepted(scenario.lot(product, "2025-05-11").id());

        String address = "/api/reports/months?productId=%s&from=%s&to=%s";
        JsonNode months = scenario.engineer()
                .get(address.formatted(product, "2025-03-01", "2025-05-10"))
                .expect(200)
                .body();
        assertThat(months.valueStream()
                        .map(row -> "%s %s %s"
                                .formatted(
                                        row.path("month").asString(),
                                        row.path("inspected").asInt(),
                                        row.path("rejected").asInt())))
                .containsExactly("2025-03-01 2 1", "2025-05-01 1 0");

        scenario.engineer()
                .get(address.formatted(product, "2025-05-10", "2025-03-01"))
                .expect(400, "invalid");
    }
}
