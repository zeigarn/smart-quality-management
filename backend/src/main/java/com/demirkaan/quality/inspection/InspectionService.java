package com.demirkaan.quality.inspection;

import com.demirkaan.quality.audit.AuditLog;
import com.demirkaan.quality.catalog.Catalog;
import com.demirkaan.quality.catalog.CharacteristicDetails;
import com.demirkaan.quality.catalog.PlanDetails;
import com.demirkaan.quality.inspection.InspectionQueries.InspectionView;
import com.demirkaan.quality.inspection.MeasurementRepository.Count;
import com.demirkaan.quality.inspection.MeasurementRepository.MeasurementView;
import com.demirkaan.quality.lot.LotInfo;
import com.demirkaan.quality.lot.Lots;
import com.demirkaan.quality.nonconformity.LotFindings;
import com.demirkaan.quality.nonconformity.Nonconformities;
import com.demirkaan.quality.nonconformity.NonconformityReport;
import com.demirkaan.quality.shared.Access;
import com.demirkaan.quality.shared.ApiException;
import com.demirkaan.quality.shared.CurrentUser;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Every method that changes something locks the lot first, so all of them take the locks in the same order. The answer
 * is read before the lock ends. Otherwise it could already contain the version of the next person, and this one would
 * remove their values with the next save.
 */
@Service
@Transactional
class InspectionService {

    private final InspectionRepository inspections;
    private final MeasurementRepository measurements;
    private final InspectionQueries queries;
    private final Lots lots;
    private final Catalog catalog;
    private final Nonconformities nonconformities;
    private final AuditLog audit;
    private final Clock clock;

    InspectionService(
            InspectionRepository inspections,
            MeasurementRepository measurements,
            InspectionQueries queries,
            Lots lots,
            Catalog catalog,
            Nonconformities nonconformities,
            AuditLog audit,
            Clock clock) {
        this.inspections = inspections;
        this.measurements = measurements;
        this.queries = queries;
        this.lots = lots;
        this.catalog = catalog;
        this.nonconformities = nonconformities;
        this.audit = audit;
        this.clock = clock;
    }

    @Access.Staff
    public InspectionView start(CurrentUser user, UUID lotId) {
        LotInfo lot = lots.lockUndecided(lotId);
        LotFindings findings = nonconformities.findings(lotId);
        if (findings.anyOpen()) {
            throw ApiException.conflict(
                    "open-nonconformity", "Close the open nonconformity first. Then inspect the lot again.");
        }
        int parts = lot.quantity() - Math.toIntExact(findings.partsRemoved());
        if (parts <= 0) {
            throw ApiException.conflict(
                    "no-parts-left",
                    "All parts were scrapped or returned, so nothing is left to inspect. Reject the lot.");
        }
        PlanDetails plan = catalog.releasedPlan(lot.productId());
        Inspection inspection = inspections.saveAndFlush(
                new Inspection(lotId, plan.id(), lot.productId(), parts, user.id(), clock.instant()));
        audit.record(
                user,
                "inspection.started",
                "inspection",
                inspection.id(),
                Map.of("lotNumber", lot.lotNumber(), "planRevision", plan.revision()));
        return queries.get(inspection.id());
    }

    @Access.Staff
    public InspectionView saveMeasurements(CurrentUser user, UUID id, List<MeasurementInput> values, int version) {
        Inspection inspection = lock(id, version);
        inspection.requireInProgress();
        Set<String> places = new HashSet<>();
        for (MeasurementInput value : values) {
            if (!places.add(value.characteristicId() + "/" + value.sampleNo())) {
                throw ApiException.invalid("measurements", "There are two values for the same sample.");
            }
        }
        PlanDetails plan = inspection.toMeasure(catalog.plan(inspection.planId()));
        List<MeasurementView> before = measurements.list(id);
        // This checks the values, so it comes before they are put into words.
        measurements.replace(id, plan, values, user.id());
        List<String> corrections = corrections(plan, before, values);
        String entered = entered(plan, before, values);
        inspections.touch(id);
        if (!entered.isEmpty()) {
            audit.record(user, "inspection.measured", "inspection", id, Map.of("values", entered));
        }
        if (!corrections.isEmpty()) {
            audit.record(
                    user, "inspection.corrected", "inspection", id, Map.of("changes", String.join("; ", corrections)));
        }
        return queries.get(id);
    }

    /** Values for samples that had none, for example "Length (1: 149.9, 2: 150.1)". Of these only the log knows later. */
    private static String entered(PlanDetails plan, List<MeasurementView> before, List<MeasurementInput> values) {
        Set<String> known = before.stream()
                .map(old -> old.characteristicId() + "/" + old.sampleNo())
                .collect(Collectors.toSet());
        return plan.characteristics().stream()
                .map(characteristic -> values.stream()
                        .filter(value -> value.characteristicId().equals(characteristic.id()))
                        .filter(value -> !known.contains(value.characteristicId() + "/" + value.sampleNo()))
                        .sorted(Comparator.comparingInt(MeasurementInput::sampleNo))
                        .map(value -> value.sampleNo() + ": " + value.inWords())
                        .collect(Collectors.collectingAndThen(
                                Collectors.joining(", "),
                                list -> list.isEmpty() ? "" : characteristic.name() + " (" + list + ")")))
                .filter(line -> !line.isEmpty())
                .collect(Collectors.joining("; "));
    }

    /** Values that were saved before and are different now. A first entry is no correction. */
    private static List<String> corrections(
            PlanDetails plan, List<MeasurementView> before, List<MeasurementInput> values) {
        Map<String, MeasurementInput> after = new HashMap<>();
        values.forEach(value -> after.put(value.characteristicId() + "/" + value.sampleNo(), value));
        List<String> corrections = new ArrayList<>();
        for (CharacteristicDetails characteristic : plan.characteristics()) {
            for (MeasurementView old : before) {
                if (old.characteristicId().equals(characteristic.id())) {
                    MeasurementInput now = after.get(old.characteristicId() + "/" + old.sampleNo());
                    String from = MeasurementInput.inWords(old.numericValue(), old.decimals(), old.attributeOk());
                    String to = now == null ? "removed" : now.inWords();
                    if (!from.equals(to)) {
                        corrections.add(
                                "%s, sample %d: %s, now %s".formatted(characteristic.name(), old.sampleNo(), from, to));
                    }
                }
            }
        }
        return corrections;
    }

    /**
     * Result, nonconformity, hold and audit entry are one transaction: either all of them are saved or none.
     *
     * @param report what was found. Needed only if a value does not conform
     */
    @Access.Staff
    public InspectionView complete(CurrentUser user, UUID id, @Nullable NonconformityReport report, int version) {
        Inspection inspection = lock(id, version);
        inspection.requireInProgress();
        PlanDetails plan = inspection.toMeasure(catalog.plan(inspection.planId()));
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
        if (result == InspectionResult.ACCEPTED && report != null) {
            throw ApiException.conflict("nothing-found", "All values conform, so there is no nonconformity to report.");
        }
        // An inspection from before version 1.2.0 can have more samples than the lot has parts.
        int failedParts =
                Math.min(count.failedParts(), lots.get(inspection.lotId()).quantity());
        if (report != null && report.quantityAffected() < failedParts) {
            throw ApiException.invalid(
                    "quantityAffected",
                    "%d samples do not conform, so at least %d parts are affected."
                            .formatted(failedParts, failedParts));
        }
        inspection.complete(result, user.id(), clock.instant());
        inspections.flush();
        audit.record(
                user,
                "inspection.completed",
                "inspection",
                id,
                Map.of("result", result, "nonconformingValues", count.nonconforming()));
        if (report != null) {
            nonconformities.open(user, inspection.lotId(), id, report);
        }
        return queries.get(id);
    }

    @Access.EngineerOrManager
    public InspectionView cancel(CurrentUser user, UUID id, String reason, int version) {
        Inspection inspection = lock(id, version);
        inspection.requireInProgress();
        // Otherwise cancelling would be a way around the nonconformity and its decision.
        long nonconforming = measurements.count(id).nonconforming();
        if (nonconforming > 0) {
            throw ApiException.conflict(
                    "nonconforming-values",
                    "%d saved values do not conform. Complete the inspection, so that they get a decision."
                            .formatted(nonconforming));
        }
        inspection.cancel(reason, user.id(), clock.instant());
        inspections.flush();
        audit.record(user, "inspection.cancelled", "inspection", id, Map.of("reason", reason));
        return queries.get(id);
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
