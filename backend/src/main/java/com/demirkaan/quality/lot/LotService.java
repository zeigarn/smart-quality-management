package com.demirkaan.quality.lot;

import com.demirkaan.quality.audit.AuditLog;
import com.demirkaan.quality.catalog.Catalog;
import com.demirkaan.quality.lot.LotController.LotView;
import com.demirkaan.quality.shared.Access;
import com.demirkaan.quality.shared.ApiException;
import com.demirkaan.quality.shared.CurrentUser;
import com.demirkaan.quality.shared.Page;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Access.Staff
class LotService {

    private static final String VIEW = """
            select l.*, p.code as product_code, p.name as product_name,
                   c.full_name as created_by_name, d.full_name as decided_by_name
            """;
    private static final String FROM = """
            from lot l
            join product p on p.id = l.product_id
            join app_user c on c.id = l.created_by
            left join app_user d on d.id = l.decided_by
            """;
    // position() instead of "like": a search for "%" then means the character.
    private static final String FILTER = """
            where (:q = '' or position(lower(:q) in lower(l.lot_number || ' ' || p.code || ' ' || p.name)) > 0)
              and (cast(:status as text) is null or l.status = :status)
              and (cast(:product as uuid) is null or l.product_id = :product)
            """;

    private final LotRepository lots;
    private final Catalog catalog;
    private final AuditLog audit;
    private final JdbcClient jdbc;
    private final Clock clock;

    LotService(LotRepository lots, Catalog catalog, AuditLog audit, JdbcClient jdbc, Clock clock) {
        this.lots = lots;
        this.catalog = catalog;
        this.audit = audit;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public Page<LotView> list(@Nullable String q, @Nullable LotStatus status, @Nullable UUID productId, int page) {
        String search = q == null ? "" : q.strip();
        String statusName = status == null ? null : status.name();
        List<LotView> items = jdbc.sql(
                        VIEW + FROM + FILTER + " order by l.created_at desc, l.id limit :size offset :offset")
                .param("q", search)
                .param("status", statusName)
                .param("product", productId)
                .param("size", Page.SIZE)
                .param("offset", Page.offset(page))
                .query(LotView.class)
                .list();
        long total = jdbc.sql("select count(*) " + FROM + FILTER)
                .param("q", search)
                .param("status", statusName)
                .param("product", productId)
                .query(Long.class)
                .single();
        return Page.of(items, total, page);
    }

    @Transactional(readOnly = true)
    public LotView get(UUID id) {
        return jdbc.sql(VIEW + FROM + " where l.id = :id")
                .param("id", id)
                .query(LotView.class)
                .optional()
                .orElseThrow(() -> ApiException.notFound("The lot"));
    }

    @Transactional
    public UUID create(CurrentUser user, String lotNumber, UUID productId, int quantity, LocalDate producedOn) {
        catalog.requireActiveProduct(productId);
        if (producedOn.isAfter(LocalDate.now(clock))) {
            throw ApiException.invalid("producedOn", "The production date is in the future.");
        }
        if (producedOn.isBefore(LocalDate.of(2000, 1, 1))) {
            throw ApiException.invalid("producedOn", "Check the year of the production date.");
        }
        Lot lot = lots.saveAndFlush(new Lot(lotNumber, productId, quantity, producedOn, user.id(), clock.instant()));
        UUID id = lot.info().id();
        audit.record(user, "lot.created", "lot", id, Map.of("lotNumber", lotNumber, "quantity", quantity));
        return id;
    }
}
