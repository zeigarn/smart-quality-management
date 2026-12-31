package com.demirkaan.quality.nonconformity;

import com.demirkaan.quality.shared.Access;
import com.demirkaan.quality.shared.ApiException;
import com.demirkaan.quality.shared.Page;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.core.simple.JdbcClient.StatementSpec;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Transactional(readOnly = true)
@Access.Staff
class NonconformityQueries {

    record NonconformityView(
            UUID id,
            long number,
            UUID lotId,
            String lotNumber,
            String productCode,
            String productName,
            @Nullable UUID inspectionId,
            String defectTypeCode,
            String defectTypeName,
            Severity severity,
            int quantityAffected,
            @Nullable Integer quantityRemoved,
            long removedByOthers,
            String description,
            NonconformityStatus status,
            @Nullable Disposition disposition,
            @Nullable String dispositionReason,
            @Nullable UUID decidedBy,
            @Nullable String decidedByName,
            @Nullable Instant decidedAt,
            @Nullable String approvedByName,
            @Nullable Instant approvedAt,
            UUID reportedBy,
            String reportedByName,
            Instant reportedAt,
            @Nullable String closedByName,
            @Nullable Instant closedAt,
            @Nullable String closingNote,
            @Nullable UUID correctiveActionId,
            @Nullable Long correctiveActionNumber,
            @Nullable String correctiveActionTitle,
            int version) {}

    /** The filter of the list. "open" means neither closed nor cancelled. */
    record Filter(
            @Nullable String q,
            @Nullable NonconformityStatus status,
            boolean open,
            @Nullable Severity severity,
            @Nullable UUID defectTypeId,
            @Nullable UUID lotId,
            @Nullable UUID correctiveActionId) {}

    private static final String SELECT = """
            select n.*, l.lot_number, p.code as product_code, p.name as product_name,
                   d.code as defect_type_code, d.name as defect_type_name,
                   dec.full_name as decided_by_name, app.full_name as approved_by_name,
                   rep.full_name as reported_by_name, clo.full_name as closed_by_name,
                   a.number as corrective_action_number, a.title as corrective_action_title,
                   (select coalesce(sum(o.quantity_removed), 0) from nonconformity o
                    where o.lot_id = n.lot_id and o.id <> n.id) as removed_by_others
            """;
    private static final String FROM = """
            from nonconformity n
            join lot l on l.id = n.lot_id
            join product p on p.id = l.product_id
            join defect_type d on d.id = n.defect_type_id
            join app_user rep on rep.id = n.reported_by
            left join app_user dec on dec.id = n.decided_by
            left join app_user app on app.id = n.approved_by
            left join app_user clo on clo.id = n.closed_by
            left join corrective_action a on a.id = n.corrective_action_id
            """;
    private static final String WHERE = """
            where (:q = '' or position(lower(:q) in lower('NC-' || lpad(n.number::text, greatest(5, length(n.number::text)), '0') || ' ' || l.lot_number
                              || ' ' || p.code || ' ' || p.name || ' ' || n.description)) > 0)
              and (cast(:status as text) is null or n.status = :status)
              and (not :open or n.status not in ('CLOSED', 'CANCELLED'))
              and (cast(:severity as text) is null or n.severity = :severity)
              and (cast(:defectType as uuid) is null or n.defect_type_id = :defectType)
              and (cast(:lot as uuid) is null or n.lot_id = :lot)
              and (cast(:action as uuid) is null or n.corrective_action_id = :action)
            """;

    private final JdbcClient jdbc;

    NonconformityQueries(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Page<NonconformityView> list(Filter filter, int page) {
        List<NonconformityView> items = where(SELECT, filter, " order by n.number desc limit :size offset :offset")
                .param("size", Page.SIZE)
                .param("offset", Page.offset(page))
                .query(NonconformityView.class)
                .list();
        long total = where("select count(*) ", filter, "").query(Long.class).single();
        return Page.of(items, total, page);
    }

    private StatementSpec where(String select, Filter filter, String rest) {
        return jdbc.sql(select + FROM + WHERE + rest)
                .param("q", filter.q() == null ? "" : filter.q().strip())
                .param(
                        "status",
                        filter.status() == null ? null : filter.status().name())
                .param("open", filter.open())
                .param(
                        "severity",
                        filter.severity() == null ? null : filter.severity().name())
                .param("defectType", filter.defectTypeId())
                .param("lot", filter.lotId())
                .param("action", filter.correctiveActionId());
    }

    public NonconformityView get(UUID id) {
        return jdbc.sql(SELECT + FROM + " where n.id = :id")
                .param("id", id)
                .query(NonconformityView.class)
                .optional()
                .orElseThrow(() -> ApiException.notFound("The nonconformity"));
    }
}
