package com.demirkaan.quality.nonconformity;

enum NonconformityStatus {
    OPEN,
    AWAITING_APPROVAL,
    /** The decision is made and is being carried out. */
    IN_PROGRESS,
    CLOSED,
    CANCELLED;

    boolean isFinal() {
        return this == CLOSED || this == CANCELLED;
    }
}
