package com.demirkaan.quality.nonconformity;

import com.demirkaan.quality.audit.AuditLog;
import com.demirkaan.quality.correctiveaction.CorrectiveActions;
import com.demirkaan.quality.lot.Lots;
import com.demirkaan.quality.shared.Access;
import com.demirkaan.quality.shared.ApiException;
import com.demirkaan.quality.shared.CurrentUser;
import com.demirkaan.quality.shared.Role;
import java.time.Clock;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Two people deciding at once: both read the same version, and the second one to save gets a conflict. */
@Service
@Transactional
class NonconformityService {

    private static final String TYPE = "nonconformity";

    private final NonconformityRepository nonconformities;
    private final Nonconformities module;
    private final Lots lots;
    private final CorrectiveActions actions;
    private final AuditLog audit;
    private final Clock clock;

    NonconformityService(
            NonconformityRepository nonconformities,
            Nonconformities module,
            Lots lots,
            CorrectiveActions actions,
            AuditLog audit,
            Clock clock) {
        this.nonconformities = nonconformities;
        this.module = module;
        this.lots = lots;
        this.actions = actions;
        this.audit = audit;
        this.clock = clock;
    }

    @Access.Staff
    public UUID report(CurrentUser user, UUID lotId, NonconformityReport report) {
        return module.open(user, lotId, null, report);
    }

    @Access.EngineerOrManager
    public void decide(CurrentUser user, UUID id, Disposition disposition, String reason, int version) {
        find(id, version).decide(disposition, reason, user.id(), clock.instant());
        audit.record(user, "nonconformity.decided", TYPE, id, Map.of("disposition", disposition, "reason", reason));
    }

    @Access.Manager
    public void approve(CurrentUser user, UUID id, int version) {
        find(id, version).approve(user.id(), clock.instant());
        audit.record(user, "nonconformity.approved", TYPE, id, Map.of());
    }

    @Access.Manager
    public void refuse(CurrentUser user, UUID id, String note, int version) {
        Nonconformity nonconformity = find(id, version);
        String reason = String.valueOf(nonconformity.dispositionReason());
        nonconformity.refuse();
        audit.record(user, "nonconformity.refused", TYPE, id, Map.of("note", note, "refusedReason", reason));
    }

    /** Locks the lot, because two decisions together may not remove more parts than it has. */
    @Access.EngineerOrManager
    public void close(CurrentUser user, UUID id, String note, @Nullable Integer alreadyRemoved, int version) {
        UUID lotId = nonconformities.findLotId(id).orElseThrow(() -> ApiException.notFound("The nonconformity"));
        int quantity = lots.lock(lotId).quantity();
        long removedBefore = module.findings(lotId).partsRemoved();
        Nonconformity nonconformity = find(id, version);
        nonconformity.close(note, quantity, removedBefore, alreadyRemoved, user.id(), clock.instant());
        Integer removed = nonconformity.quantityRemoved();
        audit.record(
                user,
                "nonconformity.closed",
                TYPE,
                id,
                removed == null ? Map.of("note", note) : Map.of("note", note, "partsRemoved", removed));
    }

    /** A manager, or an engineer who reported it. Otherwise one engineer could cancel a finding and release the lot. */
    @Access.EngineerOrManager
    public void cancel(CurrentUser user, UUID id, String note, int version) {
        Nonconformity nonconformity = find(id, version);
        if (user.role() != Role.MANAGER && !user.id().equals(nonconformity.reportedBy())) {
            throw ApiException.forbidden("not-your-report", "Only a manager can cancel the report of someone else.");
        }
        nonconformity.cancel(note, user.id(), clock.instant());
        audit.record(user, "nonconformity.cancelled", TYPE, id, Map.of("note", note));
    }

    @Access.EngineerOrManager
    public void link(CurrentUser user, UUID id, @Nullable UUID actionId, int version) {
        Nonconformity nonconformity = find(id, version);
        if (actionId != null) {
            actions.requireOpen(actionId);
        }
        nonconformity.link(actionId);
        audit.record(
                user,
                actionId == null ? "nonconformity.unlinked" : "nonconformity.linked",
                TYPE,
                id,
                actionId == null ? Map.of() : Map.of("correctiveActionId", actionId));
    }

    /** Opens the action and links it in one transaction, so there is never an action without its reason. */
    @Access.EngineerOrManager
    public void openAction(CurrentUser user, UUID id, String title, UUID ownerId, int version) {
        Nonconformity nonconformity = find(id, version);
        UUID actionId = actions.open(user, title, ownerId);
        nonconformity.link(actionId);
        audit.record(user, "nonconformity.linked", TYPE, id, Map.of("correctiveActionId", actionId));
    }

    private Nonconformity find(UUID id, int version) {
        Nonconformity nonconformity =
                nonconformities.findById(id).orElseThrow(() -> ApiException.notFound("The nonconformity"));
        if (nonconformity.version() != version) {
            throw ApiException.stale();
        }
        return nonconformity;
    }
}
