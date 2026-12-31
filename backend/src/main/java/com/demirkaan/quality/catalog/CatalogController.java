package com.demirkaan.quality.catalog;

import com.demirkaan.quality.shared.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
class CatalogController {

    record ProductView(UUID id, String code, String name, boolean active, int version) {
        static ProductView of(Product p) {
            return new ProductView(p.id(), p.code(), p.name(), p.active(), p.version());
        }
    }

    record DefectTypeView(UUID id, String code, String name, boolean active, int version) {
        static DefectTypeView of(DefectType d) {
            return new DefectTypeView(d.id(), d.code(), d.name(), d.active(), d.version());
        }
    }

    record PlanView(
            UUID id,
            UUID productId,
            int revision,
            PlanStatus status,
            @Nullable Instant releasedAt,
            List<CharacteristicDetails> characteristics,
            int version) {
        static PlanView of(InspectionPlan p) {
            return new PlanView(
                    p.id(),
                    p.productId(),
                    p.revision(),
                    p.status(),
                    p.releasedAt(),
                    p.details().characteristics(),
                    p.version());
        }
    }

    record CreateItem(
            @NotBlank @Size(max = 40) String code,
            @NotBlank @Size(max = 100) String name) {}

    record UpdateItem(@NotBlank @Size(max = 100) String name, boolean active, int version) {}

    record UpdatePlan(
            @NotNull @Size(max = 50, message = "Use at most 50 characteristics.")
            List<@Valid @NotNull CharacteristicInput> characteristics,

            int version) {}

    record ReleasePlan(int version) {}

    private final CatalogService catalog;
    private final PlanService plans;

    CatalogController(CatalogService catalog, PlanService plans) {
        this.catalog = catalog;
        this.plans = plans;
    }

    @GetMapping("/products")
    List<ProductView> products() {
        return catalog.products().stream().map(ProductView::of).toList();
    }

    @GetMapping("/products/{id}")
    ProductView product(@PathVariable UUID id) {
        return ProductView.of(catalog.product(id));
    }

    @PostMapping("/products")
    @ResponseStatus(HttpStatus.CREATED)
    ProductView createProduct(@Valid @RequestBody CreateItem body, @AuthenticationPrincipal CurrentUser user) {
        return ProductView.of(
                catalog.createProduct(user, body.code().strip(), body.name().strip()));
    }

    @PutMapping("/products/{id}")
    ProductView updateProduct(
            @PathVariable UUID id, @Valid @RequestBody UpdateItem body, @AuthenticationPrincipal CurrentUser user) {
        return ProductView.of(catalog.updateProduct(user, id, body.name().strip(), body.active(), body.version()));
    }

    @GetMapping("/defect-types")
    List<DefectTypeView> defectTypes() {
        return catalog.defectTypes().stream().map(DefectTypeView::of).toList();
    }

    @PostMapping("/defect-types")
    @ResponseStatus(HttpStatus.CREATED)
    DefectTypeView createDefectType(@Valid @RequestBody CreateItem body, @AuthenticationPrincipal CurrentUser user) {
        return DefectTypeView.of(
                catalog.createDefectType(user, body.code().strip(), body.name().strip()));
    }

    @PutMapping("/defect-types/{id}")
    DefectTypeView updateDefectType(
            @PathVariable UUID id, @Valid @RequestBody UpdateItem body, @AuthenticationPrincipal CurrentUser user) {
        return DefectTypeView.of(
                catalog.updateDefectType(user, id, body.name().strip(), body.active(), body.version()));
    }

    @GetMapping("/products/{id}/plans")
    List<PlanView> plans(@PathVariable UUID id) {
        return plans.plans(id).stream().map(PlanView::of).toList();
    }

    @PostMapping("/products/{id}/plans")
    @ResponseStatus(HttpStatus.CREATED)
    PlanView createPlan(@PathVariable UUID id, @AuthenticationPrincipal CurrentUser user) {
        return PlanView.of(plans.createDraft(user, id));
    }

    @PutMapping("/plans/{id}")
    PlanView updatePlan(
            @PathVariable UUID id, @Valid @RequestBody UpdatePlan body, @AuthenticationPrincipal CurrentUser user) {
        return PlanView.of(plans.updateDraft(user, id, body.characteristics(), body.version()));
    }

    @PostMapping("/plans/{id}/release")
    PlanView releasePlan(
            @PathVariable UUID id, @RequestBody ReleasePlan body, @AuthenticationPrincipal CurrentUser user) {
        return PlanView.of(plans.release(user, id, body.version()));
    }
}
