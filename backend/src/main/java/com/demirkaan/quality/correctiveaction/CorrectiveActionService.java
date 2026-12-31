package com.demirkaan.quality.correctiveaction;

import com.demirkaan.quality.audit.AuditLog;
import com.demirkaan.quality.identity.People;
import com.demirkaan.quality.shared.Access;
import com.demirkaan.quality.shared.ApiException;
import com.demirkaan.quality.shared.CurrentUser;
import com.demirkaan.quality.shared.Role;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Every method locks the action first. Otherwise two people completing the last two tasks would miss each other. */
@Service
@Transactional
class CorrectiveActionService {

    private final CorrectiveActionRepository actions;
    private final CorrectiveActions module;
    private final People people;
    private final AuditLog audit;
    private final EntityManager entities;
    private final Clock clock;

    CorrectiveActionService(
            CorrectiveActionRepository actions,
            CorrectiveActions module,
            People people,
            AuditLog audit,
            EntityManager entities,
            Clock clock) {
        this.actions = actions;
        this.module = module;
        this.people = people;
        this.audit = audit;
        this.entities = entities;
        this.clock = clock;
    }

    @Access.EngineerOrManager
    public UUID open(CurrentUser user, String title, UUID ownerId) {
        return module.open(user, title, ownerId);
    }

    @Access.EngineerOrManager
    public void setRootCause(CurrentUser user, UUID id, String rootCause, int version) {
        lock(id, version).setRootCause(rootCause);
        audit.record(user, "action.root-cause-set", "corrective-action", id, Map.of("rootCause", rootCause));
    }

    @Access.EngineerOrManager
    public void addTask(CurrentUser user, UUID id, String description, UUID assigneeId, LocalDate dueOn, int version) {
        CorrectiveAction action = lock(id, version);
        people.requireActive(assigneeId, "assigneeId", Set.of(Role.OPERATOR, Role.ENGINEER, Role.MANAGER));
        if (dueOn.isBefore(LocalDate.now(clock))) {
            throw ApiException.invalid("dueOn", "The due date is in the past.");
        }
        action.addTask(description, assigneeId, dueOn);
        // The row of the action may not change. With a new version, a second click does not add the task again.
        entities.lock(action, LockModeType.PESSIMISTIC_FORCE_INCREMENT);
        audit.record(
                user,
                "action.task-added",
                "corrective-action",
                id,
                Map.of("description", description, "assigneeId", assigneeId, "dueOn", dueOn));
    }

    /** The assignee completes a task. A manager can do it too, for example when the assignee has left. */
    @Access.Staff
    public UUID completeTask(CurrentUser user, UUID taskId, @Nullable String note) {
        UUID id = actions.findIdByTask(taskId).orElseThrow(() -> ApiException.notFound("The task"));
        CorrectiveAction action = actions.lock(id).orElseThrow();
        ActionTask task = action.tasks().stream()
                .filter(candidate -> candidate.id().equals(taskId))
                .findFirst()
                .orElseThrow();
        if (!task.assigneeId().equals(user.id()) && user.role() != Role.MANAGER) {
            throw ApiException.forbidden("not-your-task", "This task is assigned to someone else.");
        }
        action.completeTask(task, user.id(), clock.instant(), note);
        audit.record(
                user,
                "action.task-completed",
                "corrective-action",
                id,
                note == null ? Map.of("taskId", taskId) : Map.of("taskId", taskId, "note", note));
        return id;
    }

    @Access.EngineerOrManager
    public void verify(CurrentUser user, UUID id, boolean effective, String note, int version) {
        lock(id, version).verify(effective, note, user.id(), clock.instant());
        audit.record(
                user,
                effective ? "action.closed" : "action.not-effective",
                "corrective-action",
                id,
                Map.of("note", note));
    }

    private CorrectiveAction lock(UUID id, int version) {
        CorrectiveAction action = actions.lock(id).orElseThrow(() -> ApiException.notFound("The corrective action"));
        if (action.version() != version) {
            throw ApiException.stale();
        }
        return action;
    }
}
