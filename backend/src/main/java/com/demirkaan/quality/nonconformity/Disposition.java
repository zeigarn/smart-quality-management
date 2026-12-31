package com.demirkaan.quality.nonconformity;

/** What happens to the defective parts. */
enum Disposition {
    REWORK,
    SCRAP,
    /** Back to the supplier. */
    RETURN,
    /** Needs the approval of a second person. */
    USE_AS_IS
}
