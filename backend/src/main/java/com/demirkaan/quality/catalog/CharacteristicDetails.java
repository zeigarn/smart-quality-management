package com.demirkaan.quality.catalog;

import java.math.BigDecimal;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/** One thing to check on each sample. */
public record CharacteristicDetails(
        UUID id,
        String name,
        CharacteristicKind kind,
        @Nullable String unit,
        @Nullable BigDecimal lowerLimit,
        @Nullable BigDecimal upperLimit,
        int sampleSize) {

    /** The limits themselves still conform. */
    public boolean accepts(BigDecimal value) {
        return (lowerLimit == null || value.compareTo(lowerLimit) >= 0)
                && (upperLimit == null || value.compareTo(upperLimit) <= 0);
    }
}
