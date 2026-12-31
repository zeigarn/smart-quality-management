package com.demirkaan.quality.nonconformity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

import com.demirkaan.quality.shared.ApiException;
import java.time.Instant;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.stream.Stream;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

/** Tries every action in every status. What is not listed as allowed has to be refused. */
class NonconformityTest {

    static final Instant NOW = Instant.parse("2027-01-04T08:00:00Z");
    static final UUID ENGINEER = UUID.randomUUID();
    static final UUID MANAGER = UUID.randomUUID();

    enum Action {
        DECIDE_REWORK(n -> n.decide(Disposition.REWORK, "why", ENGINEER, NOW)),
        DECIDE_USE_AS_IS(n -> n.decide(Disposition.USE_AS_IS, "why", ENGINEER, NOW)),
        APPROVE(n -> n.approve(MANAGER, NOW)),
        REFUSE(Nonconformity::refuse),
        CLOSE(n -> n.close("done", ENGINEER, NOW)),
        CANCEL(n -> n.cancel("mistake", ENGINEER, NOW)),
        LINK(n -> n.link(UUID.randomUUID()));

        final Consumer<Nonconformity> step;

        Action(Consumer<Nonconformity> step) {
            this.step = step;
        }
    }

    static final Map<NonconformityStatus, List<Action>> WAY_TO = new EnumMap<>(Map.of(
            NonconformityStatus.OPEN, List.of(),
            NonconformityStatus.AWAITING_APPROVAL, List.of(Action.DECIDE_USE_AS_IS),
            NonconformityStatus.IN_PROGRESS, List.of(Action.DECIDE_REWORK),
            NonconformityStatus.CLOSED, List.of(Action.DECIDE_REWORK, Action.CLOSE),
            NonconformityStatus.CANCELLED, List.of(Action.CANCEL)));

    static final Map<NonconformityStatus, Map<Action, NonconformityStatus>> ALLOWED = Map.of(
            NonconformityStatus.OPEN,
            Map.of(
                    Action.DECIDE_REWORK, NonconformityStatus.IN_PROGRESS,
                    Action.DECIDE_USE_AS_IS, NonconformityStatus.AWAITING_APPROVAL,
                    Action.CANCEL, NonconformityStatus.CANCELLED,
                    Action.LINK, NonconformityStatus.OPEN),
            NonconformityStatus.AWAITING_APPROVAL,
            Map.of(
                    Action.APPROVE, NonconformityStatus.IN_PROGRESS,
                    Action.REFUSE, NonconformityStatus.OPEN,
                    Action.LINK, NonconformityStatus.AWAITING_APPROVAL),
            NonconformityStatus.IN_PROGRESS,
            Map.of(
                    Action.CLOSE, NonconformityStatus.CLOSED,
                    Action.LINK, NonconformityStatus.IN_PROGRESS),
            NonconformityStatus.CLOSED,
            Map.of(Action.LINK, NonconformityStatus.CLOSED),
            NonconformityStatus.CANCELLED,
            Map.of());

    static Nonconformity in(NonconformityStatus status, @Nullable UUID inspectionId) {
        Nonconformity n = new Nonconformity(
                UUID.randomUUID(),
                inspectionId,
                new NonconformityReport(UUID.randomUUID(), Severity.MAJOR, 3, "Too large"),
                ENGINEER,
                NOW);
        WAY_TO.get(status).forEach(action -> action.step.accept(n));
        assertThat(n.status()).isEqualTo(status);
        return n;
    }

    static Stream<Arguments> everyActionInEveryStatus() {
        return Stream.of(NonconformityStatus.values())
                .flatMap(status -> Stream.of(Action.values()).map(action -> Arguments.of(status, action)));
    }

    @ParameterizedTest
    @MethodSource("everyActionInEveryStatus")
    void onlyTheListedTransitionsArePossible(NonconformityStatus status, Action action) {
        Nonconformity n = in(status, null);
        NonconformityStatus next = ALLOWED.get(status).get(action);
        if (next == null) {
            assertThatExceptionOfType(ApiException.class)
                    .isThrownBy(() -> action.step.accept(n))
                    .matches(e -> e.code().equals("wrong-state"));
            assertThat(n.status()).isEqualTo(status);
        } else {
            action.step.accept(n);
            assertThat(n.status()).isEqualTo(next);
        }
    }

    @Test
    void nobodyApprovesTheirOwnDecision() {
        Nonconformity n = in(NonconformityStatus.AWAITING_APPROVAL, null);
        assertThatExceptionOfType(ApiException.class)
                .isThrownBy(() -> n.approve(ENGINEER, NOW))
                .matches(e -> e.code().equals("own-decision"));
        assertThat(n.status()).isEqualTo(NonconformityStatus.AWAITING_APPROVAL);
    }

    @Test
    void theFindingOfAnInspectionCannotBeCancelled() {
        Nonconformity n = in(NonconformityStatus.OPEN, UUID.randomUUID());
        assertThatExceptionOfType(ApiException.class).isThrownBy(() -> n.cancel("mistake", ENGINEER, NOW));
    }

    @Test
    void theFindingsOfALotAreSummedUpForItsRelease() {
        UUID inspection = UUID.randomUUID();
        Nonconformity usedAsIs = in(NonconformityStatus.AWAITING_APPROVAL, inspection);
        assertThat(LotFindings.of(List.of(usedAsIs))).isEqualTo(new LotFindings(true, Set.of(), null, false));
        usedAsIs.approve(MANAGER, NOW);
        usedAsIs.close("done", ENGINEER, NOW);
        assertThat(LotFindings.of(List.of(
                        usedAsIs, in(NonconformityStatus.CLOSED, null), in(NonconformityStatus.CANCELLED, null))))
                .isEqualTo(new LotFindings(false, Set.of(inspection), NOW, false));
    }
}
