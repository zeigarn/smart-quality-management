package com.demirkaan.quality.inspection;

import com.demirkaan.quality.catalog.PlanDetails;
import com.demirkaan.quality.shared.ApiException;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

@Entity
class Inspection {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    private UUID lotId;
    private UUID planId;
    /** Repeated here, so the database can check that lot and plan are about the same product. */
    private UUID productId;
    /** Parts in the lot at the start. Null for an inspection from before version 1.2.0. */
    private @Nullable Integer partsAvailable;

    @Enumerated(EnumType.STRING)
    private InspectionStatus status = InspectionStatus.IN_PROGRESS;

    @Enumerated(EnumType.STRING)
    private @Nullable InspectionResult result;

    private UUID startedBy;
    private Instant startedAt;
    private @Nullable UUID finishedBy;
    private @Nullable Instant finishedAt;
    private @Nullable String cancelReason;

    @Version
    private int version;

    protected Inspection() {}

    Inspection(UUID lotId, UUID planId, UUID productId, int partsAvailable, UUID startedBy, Instant now) {
        this.lotId = lotId;
        this.planId = planId;
        this.productId = productId;
        this.partsAvailable = partsAvailable;
        this.startedBy = startedBy;
        this.startedAt = now;
    }

    void requireInProgress() {
        if (status != InspectionStatus.IN_PROGRESS) {
            throw ApiException.conflict("wrong-state", "This inspection is already finished.");
        }
    }

    void complete(InspectionResult result, UUID by, Instant now) {
        requireInProgress();
        this.result = result;
        finish(InspectionStatus.COMPLETED, by, now);
    }

    void cancel(String reason, UUID by, Instant now) {
        requireInProgress();
        cancelReason = reason;
        finish(InspectionStatus.CANCELLED, by, now);
    }

    private void finish(InspectionStatus end, UUID by, Instant now) {
        status = end;
        finishedBy = by;
        finishedAt = now;
    }

    UUID id() {
        return id;
    }

    UUID lotId() {
        return lotId;
    }

    UUID planId() {
        return planId;
    }

    /** What has to be measured: the plan, or every part if the lot has fewer of them than the plan has samples. */
    PlanDetails toMeasure(PlanDetails plan) {
        return partsAvailable == null ? plan : plan.forParts(partsAvailable);
    }

    InspectionStatus status() {
        return status;
    }

    @Nullable
    InspectionResult result() {
        return result;
    }

    Instant startedAt() {
        return startedAt;
    }

    int version() {
        return version;
    }
}
