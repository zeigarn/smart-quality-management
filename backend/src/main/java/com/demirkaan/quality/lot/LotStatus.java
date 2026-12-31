package com.demirkaan.quality.lot;

public enum LotStatus {
    /** Made, but not released yet. */
    PENDING,
    /** Something is wrong with it. It must not leave. */
    ON_HOLD,
    RELEASED,
    REJECTED
}
