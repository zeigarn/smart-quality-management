package com.demirkaan.quality.catalog;

import com.demirkaan.quality.shared.ApiException;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** What the other modules may ask the catalog. */
@Component
@Transactional(readOnly = true)
public class Catalog {

    private final ProductRepository products;
    private final DefectTypeRepository defectTypes;
    private final InspectionPlanRepository plans;

    Catalog(ProductRepository products, DefectTypeRepository defectTypes, InspectionPlanRepository plans) {
        this.products = products;
        this.defectTypes = defectTypes;
        this.plans = plans;
    }

    public void requireActiveProduct(UUID id) {
        if (!products.findById(id)
                .orElseThrow(() -> ApiException.invalid("productId", "Choose a product."))
                .active()) {
            throw ApiException.invalid("productId", "This product is no longer in use.");
        }
    }

    public void requireActiveDefectType(UUID id) {
        if (!defectTypes
                .findById(id)
                .orElseThrow(() -> ApiException.invalid("defectTypeId", "Choose a defect type."))
                .active()) {
            throw ApiException.invalid("defectTypeId", "This defect type is no longer in use.");
        }
    }

    public PlanDetails releasedPlan(UUID productId) {
        return plans.findByProductIdAndStatus(productId, PlanStatus.RELEASED)
                .orElseThrow(() ->
                        ApiException.conflict("no-released-plan", "This product has no released inspection plan yet."))
                .details();
    }

    public PlanDetails plan(UUID id) {
        return plans.findById(id)
                .orElseThrow(() -> ApiException.notFound("The inspection plan"))
                .details();
    }
}
