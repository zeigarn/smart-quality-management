package com.demirkaan.quality.inspection;

enum InspectionStatus {
    IN_PROGRESS,
    COMPLETED,
    /** Started by mistake, or with a wrong plan. It counts for nothing. */
    CANCELLED
}
