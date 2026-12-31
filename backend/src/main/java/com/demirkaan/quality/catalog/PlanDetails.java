package com.demirkaan.quality.catalog;

import java.util.List;
import java.util.UUID;

public record PlanDetails(UUID id, UUID productId, int revision, List<CharacteristicDetails> characteristics) {}
