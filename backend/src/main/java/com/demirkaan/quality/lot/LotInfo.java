package com.demirkaan.quality.lot;

import java.util.UUID;

public record LotInfo(UUID id, String lotNumber, UUID productId, int quantity, LotStatus status, int version) {}
