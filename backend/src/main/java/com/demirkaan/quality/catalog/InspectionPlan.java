package com.demirkaan.quality.catalog;

import com.demirkaan.quality.shared.ApiException;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

@Entity
class InspectionPlan {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    private UUID productId;
    private int revision;

    @Enumerated(EnumType.STRING)
    private PlanStatus status = PlanStatus.DRAFT;

    private UUID createdBy;
    private Instant createdAt;
    private @Nullable UUID releasedBy;
    private @Nullable Instant releasedAt;

    @OneToMany(mappedBy = "plan", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("position")
    private List<Characteristic> characteristics = new ArrayList<>();

    @Version
    private int version;

    protected InspectionPlan() {}

    InspectionPlan(UUID productId, int revision, UUID createdBy, Instant now) {
        this.productId = productId;
        this.revision = revision;
        this.createdBy = createdBy;
        this.createdAt = now;
    }

    void requireDraft() {
        if (status != PlanStatus.DRAFT) {
            throw ApiException.conflict("wrong-state", "This plan is released. Create a new revision to change it.");
        }
    }

    void add(List<CharacteristicInput> inputs) {
        requireDraft();
        for (CharacteristicInput input : inputs) {
            characteristics.add(new Characteristic(this, characteristics.size() + 1, input));
        }
    }

    void clear() {
        requireDraft();
        characteristics.clear();
    }

    void release(UUID by, Instant now) {
        requireDraft();
        if (characteristics.isEmpty()) {
            throw ApiException.conflict("empty-plan", "Add at least one characteristic before you release the plan.");
        }
        status = PlanStatus.RELEASED;
        releasedBy = by;
        releasedAt = now;
    }

    void retire() {
        status = PlanStatus.RETIRED;
    }

    PlanDetails details() {
        return new PlanDetails(
                id,
                productId,
                revision,
                characteristics.stream().map(Characteristic::details).toList());
    }

    List<CharacteristicInput> inputs() {
        return characteristics.stream().map(Characteristic::toInput).toList();
    }

    UUID id() {
        return id;
    }

    UUID productId() {
        return productId;
    }

    int revision() {
        return revision;
    }

    PlanStatus status() {
        return status;
    }

    @Nullable
    Instant releasedAt() {
        return releasedAt;
    }

    int version() {
        return version;
    }
}
