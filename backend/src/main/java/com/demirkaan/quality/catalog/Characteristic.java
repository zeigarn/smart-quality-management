package com.demirkaan.quality.catalog;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import java.math.BigDecimal;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

@Entity
class Characteristic {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "plan_id")
    private InspectionPlan plan;

    private int position;
    private String name;

    @Enumerated(EnumType.STRING)
    private CharacteristicKind kind;

    private @Nullable String unit;
    private @Nullable BigDecimal lowerLimit;
    private @Nullable BigDecimal upperLimit;
    private int sampleSize;

    protected Characteristic() {}

    Characteristic(InspectionPlan plan, int position, CharacteristicInput input) {
        this.plan = plan;
        this.position = position;
        this.name = input.name();
        this.kind = input.kind();
        this.unit = input.unit();
        this.lowerLimit = input.lowerLimit();
        this.upperLimit = input.upperLimit();
        this.sampleSize = input.sampleSize();
    }

    CharacteristicInput toInput() {
        return new CharacteristicInput(name, kind, unit, lowerLimit, upperLimit, sampleSize);
    }

    CharacteristicDetails details() {
        return new CharacteristicDetails(id, name, kind, unit, lowerLimit, upperLimit, sampleSize);
    }
}
