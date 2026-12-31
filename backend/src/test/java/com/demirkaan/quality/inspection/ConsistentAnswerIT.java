package com.demirkaan.quality.inspection;

import static com.demirkaan.quality.support.Scenario.inspectionId;
import static com.demirkaan.quality.support.Scenario.version;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;

import com.demirkaan.quality.shared.Role;
import com.demirkaan.quality.support.ApiClient;
import com.demirkaan.quality.support.ApiClient.Answer;
import com.demirkaan.quality.support.IntegrationTest;
import com.demirkaan.quality.support.Scenario;
import com.demirkaan.quality.support.TestUsers;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.mockito.invocation.InvocationOnMock;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.util.AopTestUtils;

/**
 * An answer shows one state of an inspection: the version and the values that belong to it. Here a colleague saves at
 * the worst moment, which the test can choose exactly.
 */
@IntegrationTest
class ConsistentAnswerIT {

    @Autowired
    Scenario scenario;

    @Autowired
    TestUsers users;

    @MockitoSpyBean
    InspectionQueries queries;

    @MockitoSpyBean
    MeasurementRepository measurements;

    private Answer save(ApiClient by, Answer inspection, Object body) {
        return by.put("/api/inspections/" + inspectionId(inspection) + "/measurements", body);
    }

    /** Lets the colleague work before the real method runs, but goes on when they have to wait for this request. */
    private static Object interrupted(InvocationOnMock call, AtomicBoolean armed, Supplier<CompletableFuture<?>> work)
            throws Throwable {
        if (armed.compareAndSet(true, false)) {
            try {
                work.get().get(1500, TimeUnit.MILLISECONDS);
            } catch (TimeoutException e) {
                // The colleague waits for the lock on the lot, as it should be.
            }
        }
        return call.callRealMethod();
    }

    /**
     * Otherwise the page gets the version of the colleague together with a message of success. With that version, its
     * next save would remove what the colleague has measured, and nobody would notice.
     */
    @Test
    void aSaveAnswersWithItsOwnVersionAndValues() {
        Answer started = scenario.start(scenario.lot().id());
        ApiClient colleague = users.another(Role.OPERATOR);
        Map<String, Object> theirs = new HashMap<>(scenario.values(started, 20.0, 19.99, true));
        theirs.put("version", version(started) + 1);
        var later = new CompletableFuture<Answer>();
        AtomicBoolean armed = new AtomicBoolean(true);
        doAnswer(call -> interrupted(call, armed, () -> later.completeAsync(() -> save(colleague, started, theirs))))
                .when(behindTheProxy(queries))
                .get(any());

        Answer mine = save(scenario.operator(), started, scenario.values(started, 20.0, 20.01, true))
                .expect(200);
        later.join().expect(200);

        assertThat(version(mine)).isEqualTo(version(started) + 1);
        assertThat(numbers(mine)).containsExactly("20", "20.01");
        save(scenario.operator(), started, scenario.values(mine, 20.02, 20.01, true))
                .expect(409, "stale");
        assertThat(numbers(scenario.operator().get("/api/inspections/" + inspectionId(started))))
                .containsExactly("20", "19.99");
    }

    @Test
    void aReadDoesNotMixTheVersionOfOneStateWithTheValuesOfAnother() {
        Answer first = scenario.measured(scenario.lot().id(), true);
        ApiClient colleague = users.another(Role.OPERATOR);
        AtomicBoolean armed = new AtomicBoolean(true);
        // Between the row of the inspection and its values.
        doAnswer(call -> interrupted(
                        call,
                        armed,
                        () -> CompletableFuture.supplyAsync(
                                () -> save(colleague, first, scenario.values(first, 19.99, 19.99, true))
                                        .expect(200))))
                .when(behindTheProxy(measurements))
                .list(any());

        Answer read = scenario.operator()
                .get("/api/inspections/" + inspectionId(first))
                .expect(200);

        assertThat(version(read)).isEqualTo(version(first));
        assertThat(numbers(read)).containsExactly("20", "20.02");
    }

    /** Without the checks of permissions and transactions, which would refuse the call that sets up the test. */
    private static <T> T behindTheProxy(T bean) {
        return AopTestUtils.getUltimateTargetObject(bean);
    }

    private static List<String> numbers(Answer inspection) {
        return inspection
                .body()
                .path("measurements")
                .valueStream()
                .filter(m -> !m.path("numericValue").isNull())
                .map(m -> m.path("numericValue")
                        .decimalValue()
                        .stripTrailingZeros()
                        .toPlainString())
                .toList();
    }
}
