package com.demirkaan.quality.lot;

import com.demirkaan.quality.shared.ApiException;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Version;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

@Entity
class Lot {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    private String lotNumber;
    private UUID productId;
    private int quantity;
    private LocalDate producedOn;

    @Enumerated(EnumType.STRING)
    private LotStatus status = LotStatus.PENDING;

    private UUID createdBy;
    private Instant createdAt;
    private @Nullable UUID decidedBy;
    private @Nullable Instant decidedAt;
    private @Nullable String decisionNote;

    @Version
    private int version;

    protected Lot() {}

    Lot(String lotNumber, UUID productId, int quantity, LocalDate producedOn, UUID createdBy, Instant now) {
        this.lotNumber = lotNumber;
        this.productId = productId;
        this.quantity = quantity;
        this.producedOn = producedOn;
        this.createdBy = createdBy;
        this.createdAt = now;
    }

    /** Also possible after the release, because defects are sometimes found later. */
    void hold() {
        if (status == LotStatus.REJECTED) {
            throw ApiException.conflict("wrong-state", "This lot is already rejected.");
        }
        status = LotStatus.ON_HOLD;
        decidedBy = null;
        decidedAt = null;
        decisionNote = null;
    }

    void decide(LotStatus decision, UUID by, Instant now, @Nullable String note) {
        requireUndecided();
        status = decision;
        decidedBy = by;
        decidedAt = now;
        decisionNote = note;
    }

    void requireUndecided() {
        if (status == LotStatus.RELEASED || status == LotStatus.REJECTED) {
            throw ApiException.conflict(
                    "wrong-state", status == LotStatus.RELEASED ? "This lot is released." : "This lot is rejected.");
        }
    }

    LotInfo info() {
        return new LotInfo(id, lotNumber, productId, quantity, status, version);
    }
}
