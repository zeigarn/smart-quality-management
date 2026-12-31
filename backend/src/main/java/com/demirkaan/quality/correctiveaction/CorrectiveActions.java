package com.demirkaan.quality.correctiveaction;

import com.demirkaan.quality.audit.AuditLog;
import com.demirkaan.quality.identity.People;
import com.demirkaan.quality.shared.ApiException;
import com.demirkaan.quality.shared.CurrentUser;
import com.demirkaan.quality.shared.Role;
import java.time.Clock;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** What the other modules may do with corrective actions, as a part of their own transaction. */
@Component
@Transactional(propagation = Propagation.MANDATORY)
public class CorrectiveActions {

    private final CorrectiveActionRepository actions;
    private final People people;
    private final AuditLog audit;
    private final Clock clock;

    CorrectiveActions(CorrectiveActionRepository actions, People people, AuditLog audit, Clock clock) {
        this.actions = actions;
        this.people = people;
        this.audit = audit;
        this.clock = clock;
    }

    public UUID open(CurrentUser user, String title, UUID ownerId) {
        people.requireActive(ownerId, "ownerId", Set.of(Role.ENGINEER, Role.MANAGER));
        CorrectiveAction action =
                actions.saveAndFlush(new CorrectiveAction(title, ownerId, user.id(), clock.instant()));
        audit.record(user, "action.opened", "corrective-action", action.id(), Map.of("title", title));
        return action.id();
    }

    /** Locks the action, so it cannot be closed while something is being linked to it. */
    public void requireOpen(UUID id) {
        CorrectiveAction action =
                actions.lock(id).orElseThrow(() -> ApiException.invalid("correctiveActionId", "Choose an action."));
        if (action.status() == ActionStatus.CLOSED) {
            throw ApiException.conflict("wrong-state", "This corrective action is closed. Open a new one.");
        }
    }
}
