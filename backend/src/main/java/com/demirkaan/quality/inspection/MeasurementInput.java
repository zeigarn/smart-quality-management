package com.demirkaan.quality.inspection;

import com.demirkaan.quality.catalog.CharacteristicDetails;
import com.demirkaan.quality.catalog.CharacteristicKind;
import com.demirkaan.quality.catalog.PlanDetails;
import com.demirkaan.quality.shared.ApiException;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/** One value: a number for a measured characteristic, yes or no for the others. */
record MeasurementInput(
        @NotNull UUID characteristicId,
        @Min(1) int sampleNo,

        @Nullable @Digits(integer = 8, fraction = 4, message = "Use at most 4 decimals.")
        BigDecimal numericValue,

        /** As many as were read from the instrument. 20 with two of them is "20.00". Null if that is not known. */
        @Nullable @Min(0) @Max(4) Integer decimals,

        @Nullable Boolean attributeOk) {

    /** The server decides, whatever the page has shown. */
    boolean conforms(PlanDetails plan) {
        CharacteristicDetails characteristic = plan.characteristics().stream()
                .filter(candidate -> candidate.id().equals(characteristicId))
                .findFirst()
                .orElseThrow(() -> ApiException.invalid("measurements", "This characteristic is not in the plan."));
        if (sampleNo > characteristic.sampleSize()) {
            throw ApiException.invalid(
                    "measurements",
                    "%s has only %d samples.".formatted(characteristic.name(), characteristic.sampleSize()));
        }
        if (characteristic.kind() == CharacteristicKind.NUMERIC) {
            if (numericValue == null || attributeOk != null) {
                throw ApiException.invalid("measurements", characteristic.name() + " needs a number.");
            }
            if (decimals != null && numericValue.stripTrailingZeros().scale() > decimals) {
                throw ApiException.invalid("measurements", characteristic.name() + " has more decimals than stated.");
            }
            return characteristic.accepts(numericValue);
        }
        if (attributeOk == null || numericValue != null || decimals != null) {
            throw ApiException.invalid("measurements", characteristic.name() + " needs yes or no.");
        }
        return attributeOk;
    }

    /** As in the audit log. */
    String inWords() {
        return inWords(numericValue, decimals, attributeOk);
    }

    static String inWords(@Nullable BigDecimal number, @Nullable Integer decimals, @Nullable Boolean ok) {
        if (number != null) {
            BigDecimal shortest = number.stripTrailingZeros();
            return (decimals == null ? shortest : shortest.setScale(decimals)).toPlainString();
        }
        return Boolean.TRUE.equals(ok) ? "OK" : "not OK";
    }
}
