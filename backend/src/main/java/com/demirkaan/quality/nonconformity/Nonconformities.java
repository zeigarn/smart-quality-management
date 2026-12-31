package com.demirkaan.quality.nonconformity;

import com.demirkaan.quality.audit.AuditLog;
import com.demirkaan.quality.catalog.Catalog;
import com.demirkaan.quality.lot.LotInfo;
import com.demirkaan.quality.lot.Lots;
import com.demirkaan.quality.shared.ApiException;
import com.demirkaan.quality.shared.CurrentUser;
import java.time.Clock;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** What the other modules may do with nonconformities, as a part of their own transaction. */
@Component
@Transactional(propagation = Propagation.MANDATORY)
public class Nonconformities {

    private final NonconformityRepository nonconformities;
    private final Lots lots;
    private final Catalog catalog;
    private final AuditLog audit;
    private final Clock clock;

    Nonconformities(NonconformityRepository nonconformities, Lots lots, Catalog catalog, AuditLog audit, Clock clock) {
        this.nonconformities = nonconformities;
        this.lots = lots;
        this.catalog = catalog;
        this.audit = audit;
        this.clock = clock;
    }

    /** Records the finding and puts the lot on hold. */
    public UUID open(CurrentUser user, UUID lotId, @Nullable UUID inspectionId, NonconformityReport report) {
        LotInfo lot = lots.lock(lotId);
        catalog.requireActiveDefectType(report.defectTypeId());
        if (report.quantityAffected() > lot.quantity()) {
            throw ApiException.invalid("quantityAffected", "The lot has only " + lot.quantity() + " parts.");
        }
        Nonconformity nonconformity = nonconformities.saveAndFlush(
                new Nonconformity(lotId, inspectionId, report, user.id(), clock.instant()));
        audit.record(
                user,
                "nonconformity.reported",
                "nonconformity",
                nonconformity.id(),
                Map.of("lotNumber", lot.lotNumber(), "severity", report.severity()));
        lots.hold(user, lotId, "NC-%05d".formatted(nonconformity.number()));
        return nonconformity.id();
    }

    public LotFindings findings(UUID lotId) {
        return LotFindings.of(nonconformities.findByLotId(lotId));
    }
}
