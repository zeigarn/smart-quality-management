package com.demirkaan.quality.correctiveaction;

import com.demirkaan.quality.shared.ApiException;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Version;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.Generated;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

@Entity
class CorrectiveAction {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Generated
    private Long number;

    private String title;

    @Enumerated(EnumType.STRING)
    private ActionStatus status = ActionStatus.ANALYSIS;

    private @Nullable String rootCause;
    private UUID ownerId;
    private UUID openedBy;
    private Instant openedAt;
    private @Nullable UUID verifiedBy;
    private @Nullable Instant verifiedAt;
    private @Nullable String verificationNote;

    @OneToMany(mappedBy = "action", cascade = CascadeType.ALL)
    @OrderBy("dueOn, id")
    private List<ActionTask> tasks = new ArrayList<>();

    @Version
    private int version;

    protected CorrectiveAction() {}

    CorrectiveAction(String title, UUID ownerId, UUID openedBy, Instant now) {
        this.title = title;
        this.ownerId = ownerId;
        this.openedBy = openedBy;
        this.openedAt = now;
    }

    void setRootCause(String rootCause) {
        requireStatus("The cause can no longer be changed.", ActionStatus.ANALYSIS, ActionStatus.IN_PROGRESS);
        this.rootCause = rootCause;
        startWhenPlanned();
    }

    ActionTask addTask(String description, UUID assigneeId, LocalDate dueOn) {
        requireStatus("Tasks can no longer be added.", ActionStatus.ANALYSIS, ActionStatus.IN_PROGRESS);
        ActionTask task = new ActionTask(this, description, assigneeId, dueOn);
        tasks.add(task);
        startWhenPlanned();
        return task;
    }

    private void startWhenPlanned() {
        if (status == ActionStatus.ANALYSIS && rootCause != null && !tasks.isEmpty()) {
            status = ActionStatus.IN_PROGRESS;
        }
    }

    void completeTask(ActionTask task, UUID by, Instant now, @Nullable String note) {
        requireStatus("Record the cause before you complete a task.", ActionStatus.IN_PROGRESS);
        task.complete(by, now, note);
        if (tasks.stream().allMatch(ActionTask::isCompleted)) {
            status = ActionStatus.VERIFICATION;
        }
    }

    /** If the tasks did not help, the work goes on with a new task. */
    void verify(boolean effective, String note, UUID by, Instant now) {
        requireStatus("Not all tasks are completed yet.", ActionStatus.VERIFICATION);
        if (by.equals(ownerId)) {
            throw ApiException.forbidden("own-work", "You own this action, so someone else has to verify it.");
        }
        verificationNote = note;
        if (effective) {
            status = ActionStatus.CLOSED;
            verifiedBy = by;
            verifiedAt = now;
        } else {
            status = ActionStatus.IN_PROGRESS;
        }
    }

    private void requireStatus(String message, ActionStatus... allowed) {
        if (!List.of(allowed).contains(status)) {
            throw ApiException.conflict("wrong-state", message);
        }
    }

    UUID id() {
        return id;
    }

    long number() {
        return number;
    }

    ActionStatus status() {
        return status;
    }

    List<ActionTask> tasks() {
        return tasks;
    }

    int version() {
        return version;
    }
}
