package com.demirkaan.quality.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class CharacteristicDetailsTest {

    @ParameterizedTest
    @CsvSource({
        "19.98, 20.02, 19.98, true",
        "19.98, 20.02, 20.02, true",
        "19.98, 20.02, 20.0200, true",
        "19.98, 20.02, 20.0201, false",
        "19.98, 20.02, 19.9799, false",
        "19.98,      , 500,     true",
        "19.98,      , 19.97,   false",
        "     , 0.8  , -3,      true",
        "     , 0.8  , 0.8001,  false",
    })
    void theLimitsThemselvesConform(
            @Nullable BigDecimal lower, @Nullable BigDecimal upper, BigDecimal value, boolean accepted) {
        CharacteristicDetails diameter = new CharacteristicDetails(
                UUID.randomUUID(), "Diameter", CharacteristicKind.NUMERIC, "mm", lower, upper, 5);
        assertThat(diameter.accepts(value)).isEqualTo(accepted);
    }
}
