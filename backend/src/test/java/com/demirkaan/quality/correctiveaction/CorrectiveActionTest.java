package com.demirkaan.quality.correctiveaction;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

import com.demirkaan.quality.shared.ApiException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

class CorrectiveActionTest {

    static final Instant NOW = Instant.parse("2027-01-04T08:00:00Z");
    static final LocalDate DUE = LocalDate.of(2027, 2, 1);
    static final UUID OWNER = UUID.randomUUID();
    static final UUID OTHER = UUID.randomUUID();

    enum Action {
        SET_CAUSE(a -> a.setRootCause("Worn tool")),
        ADD_TASK(a -> a.addTask("Replace the tool", OTHER, DUE)),
        COMPLETE_TASK(a -> a.completeTask(
                a.tasks().stream()
                        .filter(task -> !task.isCompleted())
                        .findFirst()
                        .orElse(
                                a.tasks().isEmpty()
                                        ? new ActionTask(a, "x", OTHER, DUE)
                                        : a.tasks().getFirst()),
                OTHER,
                NOW,
                null)),
        VERIFY_EFFECTIVE(a -> a.verify(true, "No defect in 3 lots", OTHER, NOW)),
        VERIFY_NOT_EFFECTIVE(a -> a.verify(false, "It came back", OTHER, NOW));

        final Consumer<CorrectiveAction> step;

        Action(Consumer<CorrectiveAction> step) {
            this.step = step;
        }
    }

    /** With one planned task. */
    static CorrectiveAction in(ActionStatus status) {
        CorrectiveAction action = new CorrectiveAction("Tool wear", OWNER, OWNER, NOW);
        if (status.compareTo(ActionStatus.IN_PROGRESS) >= 0) {
            Action.SET_CAUSE.step.accept(action);
            Action.ADD_TASK.step.accept(action);
        }
        if (status.compareTo(ActionStatus.VERIFICATION) >= 0) {
            Action.COMPLETE_TASK.step.accept(action);
        }
        if (status == ActionStatus.CLOSED) {
            Action.VERIFY_EFFECTIVE.step.accept(action);
        }
        assertThat(action.status()).isEqualTo(status);
        return action;
    }

    static final Map<ActionStatus, Map<Action, ActionStatus>> ALLOWED = Map.of(
            ActionStatus.ANALYSIS,
            Map.of(Action.SET_CAUSE, ActionStatus.ANALYSIS, Action.ADD_TASK, ActionStatus.ANALYSIS),
            ActionStatus.IN_PROGRESS,
            Map.of(
                    Action.SET_CAUSE, ActionStatus.IN_PROGRESS,
                    Action.ADD_TASK, ActionStatus.IN_PROGRESS,
                    Action.COMPLETE_TASK, ActionStatus.VERIFICATION),
            ActionStatus.VERIFICATION,
            Map.of(
                    Action.VERIFY_EFFECTIVE, ActionStatus.CLOSED,
                    Action.VERIFY_NOT_EFFECTIVE, ActionStatus.IN_PROGRESS),
            ActionStatus.CLOSED,
            Map.of());

    static Stream<Arguments> everyActionInEveryStatus() {
        return Stream.of(ActionStatus.values())
                .flatMap(status -> Stream.of(Action.values()).map(action -> Arguments.of(status, action)));
    }

    @ParameterizedTest
    @MethodSource("everyActionInEveryStatus")
    void onlyTheListedTransitionsArePossible(ActionStatus status, Action action) {
        CorrectiveAction subject = in(status);
        ActionStatus next = ALLOWED.get(status).get(action);
        if (next == null) {
            assertThatExceptionOfType(ApiException.class).isThrownBy(() -> action.step.accept(subject));
            assertThat(subject.status()).isEqualTo(status);
        } else {
            action.step.accept(subject);
            assertThat(subject.status()).isEqualTo(next);
        }
    }

    @Test
    void theWorkStartsWhenBothCauseAndTaskAreKnownInAnyOrder() {
        CorrectiveAction action = in(ActionStatus.ANALYSIS);
        Action.ADD_TASK.step.accept(action);
        assertThat(action.status()).isEqualTo(ActionStatus.ANALYSIS);
        Action.SET_CAUSE.step.accept(action);
        assertThat(action.status()).isEqualTo(ActionStatus.IN_PROGRESS);
    }

    @Test
    void allTasksHaveToBeCompleted() {
        CorrectiveAction action = in(ActionStatus.IN_PROGRESS);
        Action.ADD_TASK.step.accept(action);
        Action.COMPLETE_TASK.step.accept(action);
        assertThat(action.status()).isEqualTo(ActionStatus.IN_PROGRESS);
        Action.COMPLETE_TASK.step.accept(action);
        assertThat(action.status()).isEqualTo(ActionStatus.VERIFICATION);
    }

    @Test
    void theOwnerCannotVerifyTheirOwnAction() {
        CorrectiveAction action = in(ActionStatus.VERIFICATION);
        assertThatExceptionOfType(ApiException.class)
                .isThrownBy(() -> action.verify(true, "Looks fine", OWNER, NOW))
                .matches(e -> e.code().equals("own-work"));
        assertThat(action.status()).isEqualTo(ActionStatus.VERIFICATION);
    }
}
