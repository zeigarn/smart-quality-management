package com.demirkaan.quality.nonconformity;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;

/** What someone found. */
public record NonconformityReport(
        @NotNull UUID defectTypeId,
        @NotNull Severity severity,
        @Min(1) int quantityAffected,
        @NotBlank @Size(max = 2000) String description) {}
