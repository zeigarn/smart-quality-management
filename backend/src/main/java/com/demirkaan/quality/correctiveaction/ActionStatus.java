package com.demirkaan.quality.correctiveaction;

enum ActionStatus {
    /** Looking for the cause and planning the work. */
    ANALYSIS,
    IN_PROGRESS,
    /** All tasks are done. Someone other than the owner checks whether they helped. */
    VERIFICATION,
    CLOSED
}
