package com.demirkaan.quality.correctiveaction;

import com.demirkaan.quality.shared.ApiException;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

@Entity
class ActionTask {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "corrective_action_id")
    private CorrectiveAction action;

    private String description;
    private UUID assigneeId;
    private LocalDate dueOn;
    private @Nullable UUID completedBy;
    private @Nullable Instant completedAt;
    private @Nullable String completionNote;

    protected ActionTask() {}

    ActionTask(CorrectiveAction action, String description, UUID assigneeId, LocalDate dueOn) {
        this.action = action;
        this.description = description;
        this.assigneeId = assigneeId;
        this.dueOn = dueOn;
    }

    void complete(UUID by, Instant now, @Nullable String note) {
        if (isCompleted()) {
            throw ApiException.conflict("wrong-state", "This task is already completed.");
        }
        completedBy = by;
        completedAt = now;
        completionNote = note;
    }

    boolean isCompleted() {
        return completedAt != null;
    }

    UUID id() {
        return id;
    }

    UUID assigneeId() {
        return assigneeId;
    }
}
