package com.demirkaan.quality.correctiveaction;

import com.demirkaan.quality.correctiveaction.CorrectiveActionQueries.ActionListItem;
import com.demirkaan.quality.correctiveaction.CorrectiveActionQueries.ActionView;
import com.demirkaan.quality.correctiveaction.CorrectiveActionQueries.TaskView;
import com.demirkaan.quality.shared.CurrentUser;
import com.demirkaan.quality.shared.Page;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
class CorrectiveActionController {

    record OpenAction(
            @NotBlank @Size(max = 200) String title,
            @NotNull UUID ownerId) {}

    record SetRootCause(@NotBlank @Size(max = 2000) String rootCause, int version) {}

    record AddTask(
            @NotBlank @Size(max = 500) String description,
            @NotNull UUID assigneeId,
            @NotNull LocalDate dueOn,
            int version) {}

    record CompleteTask(@Nullable @Size(max = 1000) String note) {}

    record Verify(
            boolean effective, @NotBlank @Size(max = 2000) String note, int version) {}

    private final CorrectiveActionService service;
    private final CorrectiveActionQueries queries;

    CorrectiveActionController(CorrectiveActionService service, CorrectiveActionQueries queries) {
        this.service = service;
        this.queries = queries;
    }

    @GetMapping("/corrective-actions")
    Page<ActionListItem> list(
            @RequestParam(required = false) @Nullable String q,
            @RequestParam(required = false) @Nullable ActionStatus status,
            @RequestParam(defaultValue = "false") boolean open,
            @RequestParam(defaultValue = "0") int page) {
        return queries.list(q, status, open, page);
    }

    @GetMapping("/corrective-actions/{id}")
    ActionView get(@PathVariable UUID id) {
        return queries.get(id);
    }

    @PostMapping("/corrective-actions")
    @ResponseStatus(HttpStatus.CREATED)
    ActionView open(@Valid @RequestBody OpenAction body, @AuthenticationPrincipal CurrentUser user) {
        return queries.get(service.open(user, body.title().strip(), body.ownerId()));
    }

    @PutMapping("/corrective-actions/{id}/root-cause")
    ActionView setRootCause(
            @PathVariable UUID id, @Valid @RequestBody SetRootCause body, @AuthenticationPrincipal CurrentUser user) {
        service.setRootCause(user, id, body.rootCause().strip(), body.version());
        return queries.get(id);
    }

    @PostMapping("/corrective-actions/{id}/tasks")
    @ResponseStatus(HttpStatus.CREATED)
    ActionView addTask(
            @PathVariable UUID id, @Valid @RequestBody AddTask body, @AuthenticationPrincipal CurrentUser user) {
        service.addTask(user, id, body.description().strip(), body.assigneeId(), body.dueOn(), body.version());
        return queries.get(id);
    }

    @PostMapping("/corrective-actions/{id}/verification")
    ActionView verify(
            @PathVariable UUID id, @Valid @RequestBody Verify body, @AuthenticationPrincipal CurrentUser user) {
        service.verify(user, id, body.effective(), body.note().strip(), body.version());
        return queries.get(id);
    }

    @GetMapping("/my-tasks")
    List<TaskView> myTasks(@AuthenticationPrincipal CurrentUser user) {
        return queries.openTasksOf(user.id());
    }

    @PostMapping("/tasks/{id}/complete")
    ActionView completeTask(
            @PathVariable UUID id, @Valid @RequestBody CompleteTask body, @AuthenticationPrincipal CurrentUser user) {
        String note = body.note() == null || body.note().isBlank()
                ? null
                : body.note().strip();
        return queries.get(service.completeTask(user, id, note));
    }
}
