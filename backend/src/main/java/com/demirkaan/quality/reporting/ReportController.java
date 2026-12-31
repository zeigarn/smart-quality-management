package com.demirkaan.quality.reporting;

import com.demirkaan.quality.shared.Access;
import com.demirkaan.quality.shared.ApiException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/reports")
@Access.EngineerOrManager
@Transactional(readOnly = true)
class ReportController {

    /** What needs attention now. */
    record Summary(
            long lotsOnHold,
            long lotsPending,
            long decisionsNeeded,
            long awaitingApproval,
            long beingCarriedOut,
            long openActions,
            long actionsToVerify,
            long overdueTasks) {}

    record DefectCount(UUID defectTypeId, String code, String name, long nonconformities, long quantityAffected) {}

    record InspectionCount(UUID productId, String productCode, String productName, long completed, long rejected) {}

    /** @param month the first day of the month in which the lots were produced */
    record MonthCount(LocalDate month, long inspected, long rejected) {}

    private final JdbcClient jdbc;
    private final Clock clock;

    ReportController(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @GetMapping("/summary")
    public Summary summary() {
        return jdbc.sql("""
                select
                  (select count(*) from lot where status = 'ON_HOLD') as lots_on_hold,
                  (select count(*) from lot where status = 'PENDING') as lots_pending,
                  (select count(*) from nonconformity where status = 'OPEN') as decisions_needed,
                  (select count(*) from nonconformity where status = 'AWAITING_APPROVAL') as awaiting_approval,
                  (select count(*) from nonconformity where status = 'IN_PROGRESS') as being_carried_out,
                  (select count(*) from corrective_action where status <> 'CLOSED') as open_actions,
                  (select count(*) from corrective_action where status = 'VERIFICATION') as actions_to_verify,
                  (select count(*) from action_task where completed_at is null and due_on < :today) as overdue_tasks
                """)
                .param("today", LocalDate.now(clock))
                .query(Summary.class)
                .single();
    }

    /** Defect types by number of nonconformities, the most frequent one first. Cancelled reports do not count. */
    @GetMapping("/defects")
    public List<DefectCount> defects(
            @RequestParam LocalDate from,
            @RequestParam LocalDate to,
            @RequestParam(required = false) @Nullable UUID productId) {
        return jdbc.sql("""
                select d.id as defect_type_id, d.code, d.name,
                       count(*) as nonconformities, sum(n.quantity_affected) as quantity_affected
                from nonconformity n
                join defect_type d on d.id = n.defect_type_id
                join lot l on l.id = n.lot_id
                where n.reported_at >= :start and n.reported_at < :end and n.status <> 'CANCELLED'
                  and (cast(:product as uuid) is null or l.product_id = :product)
                group by d.id
                order by nonconformities desc, quantity_affected desc, d.code
                """)
                .param("start", start(from, to))
                .param("end", end(to))
                .param("product", productId)
                .query(DefectCount.class)
                .list();
    }

    /** How many completed inspections rejected the lot, per product. */
    @GetMapping("/inspections")
    public List<InspectionCount> inspections(@RequestParam LocalDate from, @RequestParam LocalDate to) {
        return jdbc.sql("""
                select p.id as product_id, p.code as product_code, p.name as product_name,
                       count(*) as completed, count(*) filter (where i.result = 'REJECTED') as rejected
                from inspection i join product p on p.id = i.product_id
                where i.status = 'COMPLETED' and i.finished_at >= :start and i.finished_at < :end
                group by p.id
                order by completed desc, p.code
                """)
                .param("start", start(from, to))
                .param("end", end(to))
                .query(InspectionCount.class)
                .list();
    }

    /** Lots by month of production: how many were inspected, and how many of them an inspection rejected. */
    @GetMapping("/months")
    public List<MonthCount> months(
            @RequestParam LocalDate from,
            @RequestParam LocalDate to,
            @RequestParam(required = false) @Nullable UUID productId) {
        start(from, to);
        end(to);
        return jdbc.sql("""
                select cast(date_trunc('month', l.produced_on) as date) as month,
                       count(*) as inspected, count(*) filter (where i.rejected) as rejected
                from lot l
                cross join lateral (
                  select bool_or(result = 'REJECTED') as rejected
                  from inspection where lot_id = l.id and status = 'COMPLETED') i
                where l.produced_on between :from and :to and i.rejected is not null
                  and (cast(:product as uuid) is null or l.product_id = :product)
                group by month
                order by month
                """)
                .param("from", from)
                .param("to", to)
                .param("product", productId)
                .query(MonthCount.class)
                .list();
    }

    private OffsetDateTime start(LocalDate from, LocalDate to) {
        if (from.getYear() < 1900) {
            throw ApiException.invalid("from", "This day is too long ago.");
        }
        if (from.isAfter(to)) {
            throw ApiException.invalid("from", "The first day is after the last day.");
        }
        return startOfDay(from);
    }

    private OffsetDateTime end(LocalDate to) {
        if (to.getYear() > 2200) {
            throw ApiException.invalid("to", "This day is too far away.");
        }
        return startOfDay(to.plusDays(1));
    }

    /** Both days are days at the factory. */
    private OffsetDateTime startOfDay(LocalDate day) {
        return day.atStartOfDay(clock.getZone()).toOffsetDateTime();
    }
}
