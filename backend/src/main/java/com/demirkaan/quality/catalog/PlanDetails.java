package com.demirkaan.quality.catalog;

import java.util.List;
import java.util.UUID;

public record PlanDetails(UUID id, UUID productId, int revision, List<CharacteristicDetails> characteristics) {

    /** The samples of a characteristic are different parts, so there cannot be more of them than parts. */
    public PlanDetails forParts(int parts) {
        return new PlanDetails(
                id,
                productId,
                revision,
                characteristics.stream().map(c -> c.forParts(parts)).toList());
    }
}
