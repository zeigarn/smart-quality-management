package com.demirkaan.quality.inspection;

import com.demirkaan.quality.inspection.ReleaseRules.LastInspection;
import com.demirkaan.quality.lot.LotInfo;
import com.demirkaan.quality.lot.Lots;
import com.demirkaan.quality.nonconformity.LotFindings;
import com.demirkaan.quality.nonconformity.Nonconformities;
import com.demirkaan.quality.shared.Access;
import com.demirkaan.quality.shared.ApiException;
import com.demirkaan.quality.shared.CurrentUser;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Releases or rejects a lot. The lock on the lot keeps a new nonconformity out until the decision is saved. */
@Service
@Transactional
class LotDecisionService {

    record Check(List<String> againstRelease, List<String> againstRejection) {}

    private final InspectionRepository inspections;
    private final Nonconformities nonconformities;
    private final Lots lots;

    LotDecisionService(InspectionRepository inspections, Nonconformities nonconformities, Lots lots) {
        this.inspections = inspections;
        this.nonconformities = nonconformities;
        this.lots = lots;
    }

    @Access.Staff
    @Transactional(readOnly = true)
    public Check check(UUID lotId) {
        return check(lots.get(lotId));
    }

    @Access.EngineerOrManager
    public void release(CurrentUser user, UUID lotId, @Nullable String note, int version) {
        refuseIfAny(check(lock(lotId, version)).againstRelease());
        lots.release(user, lotId, note);
    }

    @Access.EngineerOrManager
    public void reject(CurrentUser user, UUID lotId, String note, int version) {
        refuseIfAny(check(lock(lotId, version)).againstRejection());
        lots.reject(user, lotId, note);
    }

    private LotInfo lock(UUID lotId, int version) {
        LotInfo lot = lots.lockUndecided(lotId);
        if (lot.version() != version) {
            throw ApiException.stale();
        }
        return lot;
    }

    private Check check(LotInfo lot) {
        List<Inspection> all = inspections.findByLotIdOrderByStartedAtDesc(lot.id());
        boolean inProgress = all.stream().anyMatch(i -> i.status() == InspectionStatus.IN_PROGRESS);
        LastInspection last = all.stream()
                .filter(i -> i.status() == InspectionStatus.COMPLETED)
                .findFirst()
                .map(i -> new LastInspection(i.id(), Objects.requireNonNull(i.result()), i.startedAt()))
                .orElse(null);
        LotFindings findings = nonconformities.findings(lot.id());
        return new Check(
                ReleaseRules.againstRelease(lot.quantity(), inProgress, last, findings),
                ReleaseRules.againstRejection(inProgress, findings));
    }

    private static void refuseIfAny(List<String> reasons) {
        if (!reasons.isEmpty()) {
            throw ApiException.conflict("not-ready", String.join(" ", reasons));
        }
    }
}
