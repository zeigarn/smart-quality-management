package com.demirkaan.quality.catalog;

import com.demirkaan.quality.audit.AuditLog;
import com.demirkaan.quality.shared.Access;
import com.demirkaan.quality.shared.ApiException;
import com.demirkaan.quality.shared.CurrentUser;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Inspection plans: prepared as a draft, released by a manager, and never changed after that. */
@Service
@Transactional
class PlanService {

    private final ProductRepository products;
    private final InspectionPlanRepository plans;
    private final AuditLog audit;
    private final EntityManager entities;
    private final Clock clock;

    PlanService(
            ProductRepository products,
            InspectionPlanRepository plans,
            AuditLog audit,
            EntityManager entities,
            Clock clock) {
        this.products = products;
        this.plans = plans;
        this.audit = audit;
        this.entities = entities;
        this.clock = clock;
    }

    @Access.Staff
    public List<InspectionPlan> plans(UUID productId) {
        if (!products.existsById(productId)) {
            throw ApiException.notFound("The product");
        }
        return plans.findByProductIdOrderByRevisionDesc(productId);
    }

    /** The new draft starts as a copy of the plan in use, because most revisions change one line. */
    @Access.EngineerOrManager
    public InspectionPlan createDraft(CurrentUser user, UUID productId) {
        Product product = products.lock(productId).orElseThrow(() -> ApiException.notFound("The product"));
        if (!product.active()) {
            throw ApiException.conflict("inactive", "This product is no longer in use.");
        }
        List<InspectionPlan> existing = plans.findByProductIdOrderByRevisionDesc(productId);
        int revision = existing.isEmpty() ? 1 : existing.getFirst().revision() + 1;
        InspectionPlan draft = new InspectionPlan(productId, revision, user.id(), clock.instant());
        existing.stream()
                .filter(plan -> plan.status() == PlanStatus.RELEASED)
                .forEach(plan -> draft.add(plan.inputs()));
        plans.saveAndFlush(draft);
        audit.record(user, "plan.created", "plan", draft.id(), Map.of("product", product.code(), "revision", revision));
        return draft;
    }

    @Access.EngineerOrManager
    public InspectionPlan updateDraft(CurrentUser user, UUID id, List<CharacteristicInput> inputs, int version) {
        InspectionPlan plan = lock(id, version);
        plan.clear();
        // Deletes the old rows first. Otherwise the new ones would collide with them on the position.
        plans.flush();
        plan.add(IntStream.range(0, inputs.size())
                .mapToObj(i -> inputs.get(i).checked(i))
                .toList());
        // The rows of the plan itself did not change, but two people editing its lines must still notice each other.
        entities.lock(plan, LockModeType.PESSIMISTIC_FORCE_INCREMENT);
        audit.record(user, "plan.updated", "plan", id, Map.of("characteristics", inputs.size()));
        plans.flush();
        return plan;
    }

    @Access.Manager
    public InspectionPlan release(CurrentUser user, UUID id, int version) {
        InspectionPlan plan = lock(id, version);
        Product product = products.lock(plan.productId()).orElseThrow();
        plan.requireDraft();
        plans.findByProductIdAndStatus(plan.productId(), PlanStatus.RELEASED).ifPresent(InspectionPlan::retire);
        // First the old plan, then the new one: there is never more than one released plan.
        plans.flush();
        plan.release(user.id(), clock.instant());
        audit.record(user, "plan.released", "plan", id, Map.of("product", product.code(), "revision", plan.revision()));
        return plans.saveAndFlush(plan);
    }

    /** With a lock, because two people who replace the lines at the same moment would wait for each other forever. */
    private InspectionPlan lock(UUID id, int version) {
        InspectionPlan plan = plans.lock(id).orElseThrow(() -> ApiException.notFound("The inspection plan"));
        if (plan.version() != version) {
            throw ApiException.stale();
        }
        return plan;
    }
}
