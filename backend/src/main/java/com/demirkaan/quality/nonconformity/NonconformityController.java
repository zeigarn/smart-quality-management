package com.demirkaan.quality.nonconformity;

import com.demirkaan.quality.nonconformity.NonconformityQueries.NonconformityView;
import com.demirkaan.quality.shared.ApiException;
import com.demirkaan.quality.shared.CurrentUser;
import com.demirkaan.quality.shared.Page;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/nonconformities")
class NonconformityController {

    record ReportNonconformity(
            @NotNull UUID lotId, @NotNull @Valid NonconformityReport report) {}

    record Decide(
            @NotNull Disposition disposition,
            @NotBlank @Size(max = 2000) String reason,
            int version) {}

    /** @param note why, if the decision is not approved */
    record Approval(
            boolean approved, @Nullable @Size(max = 2000) String note, int version) {}

    record WithNote(@NotBlank @Size(max = 2000) String note, int version) {}

    /**
     * @param alreadyRemoved how many of the affected parts were scrapped or returned before, because of another
     *     nonconformity. Needed only if there were such parts
     */
    record Close(
            @NotBlank @Size(max = 2000) String note,
            @Nullable @Min(0) Integer alreadyRemoved,
            int version) {}

    record LinkAction(@Nullable UUID correctiveActionId, int version) {}

    record OpenLinkedAction(
            @NotBlank @Size(max = 200) String title,
            @NotNull UUID ownerId,
            int version) {}

    private final NonconformityService service;
    private final NonconformityQueries queries;

    NonconformityController(NonconformityService service, NonconformityQueries queries) {
        this.service = service;
        this.queries = queries;
    }

    @GetMapping
    Page<NonconformityView> list(
            @RequestParam(required = false) @Nullable String q,
            @RequestParam(required = false) @Nullable NonconformityStatus status,
            @RequestParam(defaultValue = "false") boolean open,
            @RequestParam(required = false) @Nullable Severity severity,
            @RequestParam(required = false) @Nullable UUID defectTypeId,
            @RequestParam(required = false) @Nullable UUID lotId,
            @RequestParam(required = false) @Nullable UUID correctiveActionId,
            @RequestParam(defaultValue = "0") int page) {
        return queries.list(
                new NonconformityQueries.Filter(q, status, open, severity, defectTypeId, lotId, correctiveActionId),
                page);
    }

    @GetMapping("/{id}")
    NonconformityView get(@PathVariable UUID id) {
        return queries.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    NonconformityView report(@Valid @RequestBody ReportNonconformity body, @AuthenticationPrincipal CurrentUser user) {
        return queries.get(service.report(user, body.lotId(), body.report()));
    }

    @PostMapping("/{id}/disposition")
    NonconformityView decide(
            @PathVariable UUID id, @Valid @RequestBody Decide body, @AuthenticationPrincipal CurrentUser user) {
        service.decide(user, id, body.disposition(), body.reason().strip(), body.version());
        return queries.get(id);
    }

    @PostMapping("/{id}/approval")
    NonconformityView approve(
            @PathVariable UUID id, @Valid @RequestBody Approval body, @AuthenticationPrincipal CurrentUser user) {
        if (body.approved()) {
            service.approve(user, id, body.version());
        } else if (body.note() == null || body.note().isBlank()) {
            throw ApiException.invalid("note", "Explain why you do not approve the decision.");
        } else {
            service.refuse(user, id, body.note().strip(), body.version());
        }
        return queries.get(id);
    }

    @PostMapping("/{id}/close")
    NonconformityView close(
            @PathVariable UUID id, @Valid @RequestBody Close body, @AuthenticationPrincipal CurrentUser user) {
        service.close(user, id, body.note().strip(), body.alreadyRemoved(), body.version());
        return queries.get(id);
    }

    @PostMapping("/{id}/cancel")
    NonconformityView cancel(
            @PathVariable UUID id, @Valid @RequestBody WithNote body, @AuthenticationPrincipal CurrentUser user) {
        service.cancel(user, id, body.note().strip(), body.version());
        return queries.get(id);
    }

    @PutMapping("/{id}/corrective-action")
    NonconformityView link(
            @PathVariable UUID id, @Valid @RequestBody LinkAction body, @AuthenticationPrincipal CurrentUser user) {
        service.link(user, id, body.correctiveActionId(), body.version());
        return queries.get(id);
    }

    @PostMapping("/{id}/corrective-action")
    @ResponseStatus(HttpStatus.CREATED)
    NonconformityView openAction(
            @PathVariable UUID id,
            @Valid @RequestBody OpenLinkedAction body,
            @AuthenticationPrincipal CurrentUser user) {
        service.openAction(user, id, body.title().strip(), body.ownerId(), body.version());
        return queries.get(id);
    }
}
