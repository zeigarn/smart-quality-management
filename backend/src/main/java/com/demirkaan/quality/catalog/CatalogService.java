package com.demirkaan.quality.catalog;

import com.demirkaan.quality.audit.AuditLog;
import com.demirkaan.quality.shared.Access;
import com.demirkaan.quality.shared.ApiException;
import com.demirkaan.quality.shared.CurrentUser;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Products and defect types. */
@Service
@Transactional
class CatalogService {

    private final ProductRepository products;
    private final DefectTypeRepository defectTypes;
    private final AuditLog audit;

    CatalogService(ProductRepository products, DefectTypeRepository defectTypes, AuditLog audit) {
        this.products = products;
        this.defectTypes = defectTypes;
        this.audit = audit;
    }

    @Access.Staff
    public List<Product> products() {
        return products.findAllSorted();
    }

    @Access.Staff
    public Product product(UUID id) {
        return products.findById(id).orElseThrow(() -> ApiException.notFound("The product"));
    }

    @Access.EngineerOrManager
    public Product createProduct(CurrentUser user, String code, String name) {
        Product product = products.saveAndFlush(new Product(code, name));
        audit.record(user, "product.created", "product", product.id(), Map.of("code", code, "name", name));
        return product;
    }

    @Access.EngineerOrManager
    public Product updateProduct(CurrentUser user, UUID id, String name, boolean active, int version) {
        Product product = product(id);
        if (product.version() != version) {
            throw ApiException.stale();
        }
        product.update(name, active);
        audit.record(user, "product.updated", "product", id, Map.of("name", name, "active", active));
        return products.saveAndFlush(product);
    }

    @Access.Staff
    public List<DefectType> defectTypes() {
        return defectTypes.findAllSorted();
    }

    @Access.EngineerOrManager
    public DefectType createDefectType(CurrentUser user, String code, String name) {
        DefectType type = defectTypes.saveAndFlush(new DefectType(code, name));
        audit.record(user, "defect-type.created", "defect-type", type.id(), Map.of("code", code, "name", name));
        return type;
    }

    @Access.EngineerOrManager
    public DefectType updateDefectType(CurrentUser user, UUID id, String name, boolean active, int version) {
        DefectType type = defectTypes.findById(id).orElseThrow(() -> ApiException.notFound("The defect type"));
        if (type.version() != version) {
            throw ApiException.stale();
        }
        type.update(name, active);
        audit.record(user, "defect-type.updated", "defect-type", id, Map.of("name", name, "active", active));
        return defectTypes.saveAndFlush(type);
    }
}
