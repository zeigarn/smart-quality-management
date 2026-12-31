package com.demirkaan.quality.shared;

public enum Role {
    OPERATOR,
    ENGINEER,
    MANAGER,
    /** Manages accounts. Cannot take part in quality decisions. */
    ADMIN
}
