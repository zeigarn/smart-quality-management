package com.demirkaan.quality.lot;

import com.demirkaan.quality.shared.CurrentUser;
import com.demirkaan.quality.shared.Page;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/lots")
class LotController {

    record LotView(
            UUID id,
            String lotNumber,
            UUID productId,
            String productCode,
            String productName,
            int quantity,
            LocalDate producedOn,
            LotStatus status,
            String createdByName,
            Instant createdAt,
            @Nullable String decidedByName,
            @Nullable Instant decidedAt,
            @Nullable String decisionNote,
            int version) {}

    record CreateLot(
            @NotBlank @Size(max = 40) String lotNumber,
            @NotNull UUID productId,
            @Min(1) @Max(10_000_000) int quantity,
            @NotNull LocalDate producedOn) {}

    private final LotService lots;

    LotController(LotService lots) {
        this.lots = lots;
    }

    @GetMapping
    Page<LotView> list(
            @RequestParam(required = false) @Nullable String q,
            @RequestParam(required = false) @Nullable LotStatus status,
            @RequestParam(required = false) @Nullable UUID productId,
            @RequestParam(defaultValue = "0") int page) {
        return lots.list(q, status, productId, page);
    }

    @GetMapping("/{id}")
    LotView get(@PathVariable UUID id) {
        return lots.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    LotView create(@Valid @RequestBody CreateLot body, @AuthenticationPrincipal CurrentUser user) {
        return lots.get(
                lots.create(user, body.lotNumber().strip(), body.productId(), body.quantity(), body.producedOn()));
    }
}
