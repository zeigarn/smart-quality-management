package com.demirkaan.quality.inspection;

import com.demirkaan.quality.audit.AuditLog;
import com.demirkaan.quality.catalog.Catalog;
import com.demirkaan.quality.catalog.CharacteristicDetails;
import com.demirkaan.quality.catalog.PlanDetails;
import com.demirkaan.quality.inspection.MeasurementRepository.Count;
import com.demirkaan.quality.lot.LotInfo;
import com.demirkaan.quality.lot.Lots;
import com.demirkaan.quality.nonconformity.Nonconformities;
import com.demirkaan.quality.nonconformity.NonconformityReport;
import com.demirkaan.quality.shared.Access;
import com.demirkaan.quality.shared.ApiException;
import com.demirkaan.quality.shared.CurrentUser;
import java.time.Clock;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Every method that changes something locks the lot first, so all of them take the locks in the same order. */
@Service
@Transactional
class InspectionService {

    private final InspectionRepository inspections;
    private final MeasurementRepository measurements;
    private final Lots lots;
    private final Catalog catalog;
    private final Nonconformities nonconformities;
    private final AuditLog audit;
    private final Clock clock;

    InspectionService(
            InspectionRepository inspections,
            MeasurementRepository measurements,
            Lots lots,
            Catalog catalog,
            Nonconformities nonconformities,
            AuditLog audit,
            Clock clock) {
        this.inspections = inspections;
        this.measurements = measurements;
        this.lots = lots;
        this.catalog = catalog;
        this.nonconformities = nonconformities;
        this.audit = audit;
        this.clock = clock;
    }

    @Access.Staff
    public UUID start(CurrentUser user, UUID lotId) {
        LotInfo lot = lots.lockUndecided(lotId);
        if (nonconformities.findings(lotId).anyOpen()) {
            throw ApiException.conflict(
                    "open-nonconformity", "Close the open nonconformity first. Then inspect the lot again.");
        }
        PlanDetails plan = catalog.releasedPlan(lot.productId());
        Inspection inspection =
                inspections.saveAndFlush(new Inspection(lotId, plan.id(), lot.productId(), user.id(), clock.instant()));
        audit.record(
                user,
                "inspection.started",
                "inspection",
                inspection.id(),
                Map.of("lotNumber", lot.lotNumber(), "planRevision", plan.revision()));
        return inspection.id();
    }

    @Access.Staff
    public void saveMeasurements(CurrentUser user, UUID id, List<MeasurementInput> values, int version) {
        Inspection inspection = lock(id, version);
        inspection.requireInProgress();
        Set<String> places = new HashSet<>();
        for (MeasurementInput value : values) {
            if (!places.add(value.characteristicId() + "/" + value.sampleNo())) {
                throw ApiException.invalid("measurements", "There are two values for the same sample.");
            }
        }
        measurements.replace(id, catalog.plan(inspection.planId()), values, user.id());
        inspections.touch(id);
    }

    /**
     * Result, nonconformity, hold and audit entry are one transaction: either all of them are saved or none.
     *
     * @param report what was found. Needed only if a value does not conform
     */
    @Access.Staff
    public void complete(CurrentUser user, UUID id, @Nullable NonconformityReport report, int version) {
        Inspection inspection = lock(id, version);
        inspection.requireInProgress();
        PlanDetails plan = catalog.plan(inspection.planId());
        int expected = plan.characteristics().stream()
                .mapToInt(CharacteristicDetails::sampleSize)
                .sum();
        Count count = measurements.count(id);
        if (count.total() < expected) {
            throw ApiException.conflict(
                    "incomplete", "%d of %d values are missing.".formatted(expected - count.total(), expected));
        }
        InspectionResult result = count.nonconforming() == 0 ? InspectionResult.ACCEPTED : InspectionResult.REJECTED;
        if (result == InspectionResult.REJECTED && report == null) {
            throw ApiException.conflict(
                    "nonconformity-required",
                    "%d values do not conform. Describe the nonconformity.".formatted(count.nonconforming()));
        }
        inspection.complete(result, user.id(), clock.instant());
        inspections.flush();
        audit.record(
                user,
                "inspection.completed",
                "inspection",
                id,
                Map.of("result", result, "nonconformingValues", count.nonconforming()));
        if (result == InspectionResult.REJECTED && report != null) {
            nonconformities.open(user, inspection.lotId(), id, report);
        }
    }

    @Access.EngineerOrManager
    public void cancel(CurrentUser user, UUID id, String reason, int version) {
        lock(id, version).cancel(reason, user.id(), clock.instant());
        audit.record(user, "inspection.cancelled", "inspection", id, Map.of("reason", reason));
    }

    private Inspection lock(UUID id, int version) {
        lots.lock(inspections.findLotId(id).orElseThrow(() -> ApiException.notFound("The inspection")));
        Inspection inspection = inspections.findById(id).orElseThrow();
        if (inspection.version() != version) {
            throw ApiException.stale();
        }
        return inspection;
    }
}
