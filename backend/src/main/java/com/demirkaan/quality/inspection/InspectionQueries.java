package com.demirkaan.quality.inspection;

import com.demirkaan.quality.catalog.Catalog;
import com.demirkaan.quality.catalog.PlanDetails;
import com.demirkaan.quality.inspection.MeasurementRepository.MeasurementView;
import com.demirkaan.quality.shared.Access;
import com.demirkaan.quality.shared.ApiException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Component
@Transactional(readOnly = true)
@Access.Staff
class InspectionQueries {

    record InspectionSummary(
            UUID id,
            UUID lotId,
            String lotNumber,
            String productCode,
            String productName,
            UUID planId,
            int planRevision,
            InspectionStatus status,
            @Nullable InspectionResult result,
            String startedByName,
            Instant startedAt,
            @Nullable String finishedByName,
            @Nullable Instant finishedAt,
            @Nullable String cancelReason,
            @Nullable UUID nonconformityId,
            @Nullable Long nonconformityNumber,
            int lotQuantity,
            int version) {}

    /**
     * @param plan with the samples that this inspection needs
     * @param everyPart whether these are fewer than in the plan, because the lot has no more parts
     */
    record InspectionView(
            InspectionSummary summary, PlanDetails plan, boolean everyPart, List<MeasurementView> measurements) {}

    private static final String SELECT = """
            select i.*, l.lot_number, l.quantity as lot_quantity, p.code as product_code, p.name as product_name,
                   pl.revision as plan_revision, s.full_name as started_by_name, f.full_name as finished_by_name,
                   n.id as nonconformity_id, n.number as nonconformity_number
            from inspection i
            join lot l on l.id = i.lot_id
            join product p on p.id = i.product_id
            join inspection_plan pl on pl.id = i.plan_id
            join app_user s on s.id = i.started_by
            left join app_user f on f.id = i.finished_by
            left join nonconformity n on n.inspection_id = i.id
            """;

    private final JdbcClient jdbc;
    private final Catalog catalog;
    private final InspectionRepository inspections;
    private final MeasurementRepository measurements;

    InspectionQueries(
            JdbcClient jdbc, Catalog catalog, InspectionRepository inspections, MeasurementRepository measurements) {
        this.jdbc = jdbc;
        this.inspections = inspections;
        this.catalog = catalog;
        this.measurements = measurements;
    }

    public List<InspectionSummary> ofLot(UUID lotId) {
        return jdbc.sql(SELECT + " where i.lot_id = :lot order by i.started_at desc")
                .param("lot", lotId)
                .query(InspectionSummary.class)
                .list();
    }

    /** Several queries, but one state: the version always belongs to the values. */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public InspectionView get(UUID id) {
        InspectionSummary summary = jdbc.sql(SELECT + " where i.id = :id")
                .param("id", id)
                .query(InspectionSummary.class)
                .optional()
                .orElseThrow(() -> ApiException.notFound("The inspection"));
        PlanDetails plan = catalog.plan(summary.planId());
        PlanDetails toMeasure = inspections.findById(id).orElseThrow().toMeasure(plan);
        return new InspectionView(summary, toMeasure, !toMeasure.equals(plan), measurements.list(id));
    }
}
