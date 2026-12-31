package com.demirkaan.quality;

import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;

class ModuleTest {

    /** Fails when a module uses another one's internal classes, or when two modules depend on each other. */
    @Test
    void modulesUseEachOtherOnlyAsIntended() {
        ApplicationModules.of(QualityApplication.class).verify();
    }
}
