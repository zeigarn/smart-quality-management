package com.demirkaan.quality.inspection;

import com.demirkaan.quality.nonconformity.LotFindings;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/** When a lot may leave the factory, and when it may be given up. No database and no framework here. */
final class ReleaseRules {

    /** The last inspection that was completed. */
    record LastInspection(UUID id, InspectionResult result, Instant startedAt) {}

    private ReleaseRules() {}

    /** @return what stands in the way. Empty if the lot can be released */
    static List<String> againstRelease(
            int quantity, boolean inspectionInProgress, @Nullable LastInspection last, LotFindings findings) {
        List<String> reasons = unfinished(inspectionInProgress, findings);
        if (findings.partsRemoved() >= quantity) {
            reasons.add("All parts were scrapped or returned, so nothing is left to release. Reject the lot.");
            return reasons;
        }
        if (last == null) {
            reasons.add("The lot has not been inspected yet.");
            return reasons;
        }
        boolean usedAsIs = findings.inspectionsUsedAsIs().contains(last.id());
        if (last.result() == InspectionResult.REJECTED && !usedAsIs) {
            reasons.add(
                    findings.anyOpen()
                            ? "The last inspection rejected the lot. Unless the parts are used as they are, it has to be inspected again."
                            : "The last inspection rejected the lot. Inspect it again.");
        }
        Instant rework = findings.lastReworkAt();
        if (rework != null && !last.startedAt().isAfter(rework)) {
            reasons.add("Parts were reworked after the last inspection. Inspect the lot again.");
        }
        return reasons;
    }

    /** @return what stands in the way. Empty if the lot can be rejected */
    static List<String> againstRejection(boolean inspectionInProgress, LotFindings findings) {
        List<String> reasons = unfinished(inspectionInProgress, findings);
        if (findings.partsRemoved() == 0) {
            reasons.add("There is no closed nonconformity with the decision to scrap or return parts.");
        }
        return reasons;
    }

    private static List<String> unfinished(boolean inspectionInProgress, LotFindings findings) {
        List<String> reasons = new ArrayList<>();
        if (inspectionInProgress) {
            reasons.add("An inspection is still in progress.");
        }
        if (findings.anyOpen()) {
            reasons.add("A nonconformity is still open.");
        }
        return reasons;
    }
}
