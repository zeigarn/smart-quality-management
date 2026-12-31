package com.demirkaan.quality.catalog;

import com.demirkaan.quality.shared.ApiException;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import org.jspecify.annotations.Nullable;

record CharacteristicInput(
        @NotBlank @Size(max = 100) String name,
        @NotNull CharacteristicKind kind,
        @Nullable @Size(max = 20) String unit,

        @Nullable @Digits(integer = 8, fraction = 4, message = "Use at most 4 decimals.")
        BigDecimal lowerLimit,

        @Nullable @Digits(integer = 8, fraction = 4, message = "Use at most 4 decimals.")
        BigDecimal upperLimit,

        @Min(1) @Max(200) int sampleSize) {

    /** Rules that look at more than one field. The table has the same ones. */
    CharacteristicInput checked(int index) {
        String field = "characteristics[" + index + "].";
        String cleanUnit = unit == null || unit.isBlank() ? null : unit.strip();
        if (kind == CharacteristicKind.ATTRIBUTE) {
            return new CharacteristicInput(name.strip(), kind, null, null, null, sampleSize);
        }
        if (cleanUnit == null) {
            throw ApiException.invalid(field + "unit", "A measured value needs a unit.");
        }
        if (lowerLimit == null && upperLimit == null) {
            throw ApiException.invalid(field + "lowerLimit", "Enter a lower limit, an upper limit or both.");
        }
        if (lowerLimit != null && upperLimit != null && lowerLimit.compareTo(upperLimit) > 0) {
            throw ApiException.invalid(field + "upperLimit", "The upper limit is below the lower limit.");
        }
        return new CharacteristicInput(name.strip(), kind, cleanUnit, lowerLimit, upperLimit, sampleSize);
    }
}
