package com.demirkaan.quality.inspection;

import com.demirkaan.quality.inspection.InspectionQueries.InspectionSummary;
import com.demirkaan.quality.inspection.InspectionQueries.InspectionView;
import com.demirkaan.quality.nonconformity.NonconformityReport;
import com.demirkaan.quality.shared.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
class InspectionController {

    record SaveMeasurements(
            @NotNull @Size(max = 10_000, message = "Send at most 10000 values.")
            List<@Valid @NotNull MeasurementInput> measurements,

            int version) {}

    record Complete(@Nullable @Valid NonconformityReport nonconformity, int version) {}

    record Cancel(@NotBlank @Size(max = 1000) String reason, int version) {}

    record ReleaseLot(@Nullable @Size(max = 1000) String note, int version) {}

    record RejectLot(@NotBlank @Size(max = 1000) String note, int version) {}

    private final InspectionService inspections;
    private final InspectionQueries queries;
    private final LotDecisionService decisions;

    InspectionController(InspectionService inspections, InspectionQueries queries, LotDecisionService decisions) {
        this.inspections = inspections;
        this.queries = queries;
        this.decisions = decisions;
    }

    @GetMapping("/lots/{lotId}/inspections")
    List<InspectionSummary> ofLot(@PathVariable UUID lotId) {
        return queries.ofLot(lotId);
    }

    @PostMapping("/lots/{lotId}/inspections")
    @ResponseStatus(HttpStatus.CREATED)
    InspectionView start(@PathVariable UUID lotId, @AuthenticationPrincipal CurrentUser user) {
        return queries.get(inspections.start(user, lotId));
    }

    @GetMapping("/inspections/{id}")
    InspectionView get(@PathVariable UUID id) {
        return queries.get(id);
    }

    @PutMapping("/inspections/{id}/measurements")
    InspectionView save(
            @PathVariable UUID id,
            @Valid @RequestBody SaveMeasurements body,
            @AuthenticationPrincipal CurrentUser user) {
        inspections.saveMeasurements(user, id, body.measurements(), body.version());
        return queries.get(id);
    }

    @PostMapping("/inspections/{id}/complete")
    InspectionView complete(
            @PathVariable UUID id, @Valid @RequestBody Complete body, @AuthenticationPrincipal CurrentUser user) {
        inspections.complete(user, id, body.nonconformity(), body.version());
        return queries.get(id);
    }

    @PostMapping("/inspections/{id}/cancel")
    InspectionView cancel(
            @PathVariable UUID id, @Valid @RequestBody Cancel body, @AuthenticationPrincipal CurrentUser user) {
        inspections.cancel(user, id, body.reason().strip(), body.version());
        return queries.get(id);
    }

    /** What still stands in the way of a release or a rejection. */
    @GetMapping("/lots/{lotId}/decision-check")
    LotDecisionService.Check check(@PathVariable UUID lotId) {
        return decisions.check(lotId);
    }

    @PostMapping("/lots/{lotId}/release")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void release(
            @PathVariable UUID lotId, @Valid @RequestBody ReleaseLot body, @AuthenticationPrincipal CurrentUser user) {
        String note = body.note() == null || body.note().isBlank()
                ? null
                : body.note().strip();
        decisions.release(user, lotId, note, body.version());
    }

    @PostMapping("/lots/{lotId}/reject")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reject(
            @PathVariable UUID lotId, @Valid @RequestBody RejectLot body, @AuthenticationPrincipal CurrentUser user) {
        decisions.reject(user, lotId, body.note().strip(), body.version());
    }
}
