package com.demirkaan.quality.nonconformity;

import com.demirkaan.quality.shared.ApiException;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.Generated;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

/** Every change of the status goes through one of the methods below. There is no setter for it. */
@Entity
class Nonconformity {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Generated
    private Long number;

    private UUID lotId;
    private @Nullable UUID inspectionId;
    private UUID defectTypeId;
    private @Nullable UUID correctiveActionId;

    @Enumerated(EnumType.STRING)
    private Severity severity;

    private int quantityAffected;
    private String description;

    @Enumerated(EnumType.STRING)
    private NonconformityStatus status = NonconformityStatus.OPEN;

    @Enumerated(EnumType.STRING)
    private @Nullable Disposition disposition;

    private @Nullable String dispositionReason;
    private @Nullable UUID decidedBy;
    private @Nullable Instant decidedAt;
    private @Nullable UUID approvedBy;
    private @Nullable Instant approvedAt;
    private UUID reportedBy;
    private Instant reportedAt;
    private @Nullable UUID closedBy;
    private @Nullable Instant closedAt;
    private @Nullable String closingNote;

    @Version
    private int version;

    protected Nonconformity() {}

    Nonconformity(UUID lotId, @Nullable UUID inspectionId, NonconformityReport report, UUID by, Instant now) {
        this.lotId = lotId;
        this.inspectionId = inspectionId;
        this.defectTypeId = report.defectTypeId();
        this.severity = report.severity();
        this.quantityAffected = report.quantityAffected();
        this.description = report.description().strip();
        this.reportedBy = by;
        this.reportedAt = now;
    }

    void decide(Disposition disposition, String reason, UUID by, Instant now) {
        requireStatus(NonconformityStatus.OPEN, "The decision is already made.");
        this.disposition = disposition;
        dispositionReason = reason;
        decidedBy = by;
        decidedAt = now;
        status = disposition == Disposition.USE_AS_IS
                ? NonconformityStatus.AWAITING_APPROVAL
                : NonconformityStatus.IN_PROGRESS;
    }

    void approve(UUID by, Instant now) {
        requireStatus(NonconformityStatus.AWAITING_APPROVAL, "There is no decision waiting for approval.");
        if (by.equals(decidedBy)) {
            throw ApiException.forbidden("own-decision", "You made this decision, so someone else has to approve it.");
        }
        approvedBy = by;
        approvedAt = now;
        status = NonconformityStatus.IN_PROGRESS;
    }

    /** Back to the start. The refused decision stays in the audit log. */
    void refuse() {
        requireStatus(NonconformityStatus.AWAITING_APPROVAL, "There is no decision waiting for approval.");
        disposition = null;
        dispositionReason = null;
        decidedBy = null;
        decidedAt = null;
        status = NonconformityStatus.OPEN;
    }

    void close(String note, UUID by, Instant now) {
        requireStatus(NonconformityStatus.IN_PROGRESS, "Only a decision that is being carried out can be closed.");
        end(NonconformityStatus.CLOSED, note, by, now);
    }

    void cancel(String note, UUID by, Instant now) {
        requireStatus(NonconformityStatus.OPEN, "Only an open nonconformity can be cancelled.");
        if (inspectionId != null) {
            throw ApiException.conflict("wrong-state", "This was found by an inspection, so it needs a decision.");
        }
        end(NonconformityStatus.CANCELLED, note, by, now);
    }

    void link(@Nullable UUID correctiveActionId) {
        if (status == NonconformityStatus.CANCELLED) {
            throw ApiException.conflict("wrong-state", "This nonconformity was cancelled.");
        }
        this.correctiveActionId = correctiveActionId;
    }

    private void end(NonconformityStatus end, String note, UUID by, Instant now) {
        status = end;
        closingNote = note;
        closedBy = by;
        closedAt = now;
    }

    private void requireStatus(NonconformityStatus expected, String message) {
        if (status != expected) {
            throw ApiException.conflict("wrong-state", message);
        }
    }

    UUID id() {
        return id;
    }

    long number() {
        return number;
    }

    UUID lotId() {
        return lotId;
    }

    @Nullable
    UUID inspectionId() {
        return inspectionId;
    }

    int quantityAffected() {
        return quantityAffected;
    }

    UUID reportedBy() {
        return reportedBy;
    }

    NonconformityStatus status() {
        return status;
    }

    @Nullable
    Disposition disposition() {
        return disposition;
    }

    @Nullable
    String dispositionReason() {
        return dispositionReason;
    }

    @Nullable
    Instant closedAt() {
        return closedAt;
    }

    int version() {
        return version;
    }
}
