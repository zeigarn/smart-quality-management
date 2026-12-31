package com.demirkaan.quality.lot;

import com.demirkaan.quality.audit.AuditLog;
import com.demirkaan.quality.shared.ApiException;
import com.demirkaan.quality.shared.CurrentUser;
import java.time.Clock;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * What the other modules may do with a lot, always as a part of their own transaction.
 *
 * <p>Everything that depends on the whole history of a lot starts with {@link #lock}. So "is there an open
 * nonconformity?" and "release the lot" cannot be separated by a new nonconformity.
 */
@Component
@Transactional(propagation = Propagation.MANDATORY)
public class Lots {

    private final LotRepository lots;
    private final AuditLog audit;
    private final Clock clock;

    Lots(LotRepository lots, AuditLog audit, Clock clock) {
        this.lots = lots;
        this.audit = audit;
        this.clock = clock;
    }

    /** For reading only: the lot can change right after this. */
    public LotInfo get(UUID id) {
        return lots.findById(id)
                .orElseThrow(() -> ApiException.notFound("The lot"))
                .info();
    }

    /** Waits until no other transaction works on this lot, and keeps the others waiting until the end of this one. */
    public LotInfo lock(UUID id) {
        return find(id).info();
    }

    /** @return the locked lot, if it is neither released nor rejected */
    public LotInfo lockUndecided(UUID id) {
        Lot lot = find(id);
        lot.requireUndecided();
        return lot.info();
    }

    public void hold(CurrentUser user, UUID id, String reason) {
        Lot lot = find(id);
        if (lot.info().status() != LotStatus.ON_HOLD) {
            lot.hold();
            audit.record(user, "lot.held", "lot", id, Map.of("reason", reason));
        }
    }

    public void release(CurrentUser user, UUID id, @Nullable String note) {
        find(id).decide(LotStatus.RELEASED, user.id(), clock.instant(), note);
        audit.record(user, "lot.released", "lot", id, note == null ? Map.of() : Map.of("note", note));
    }

    public void reject(CurrentUser user, UUID id, String note) {
        find(id).decide(LotStatus.REJECTED, user.id(), clock.instant(), note);
        audit.record(user, "lot.rejected", "lot", id, Map.of("note", note));
    }

    private Lot find(UUID id) {
        return lots.lock(id).orElseThrow(() -> ApiException.notFound("The lot"));
    }
}
