package com.demirkaan.quality.catalog;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Version;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;

@Entity
class DefectType {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    private String code;
    private String name;
    private boolean active = true;

    @Version
    private int version;

    protected DefectType() {}

    DefectType(String code, String name) {
        this.code = code;
        this.name = name;
    }

    /** The code never changes, because it is on labels and in old documents. */
    void update(String name, boolean active) {
        this.name = name;
        this.active = active;
    }

    UUID id() {
        return id;
    }

    String code() {
        return code;
    }

    String name() {
        return name;
    }

    boolean active() {
        return active;
    }

    int version() {
        return version;
    }
}
