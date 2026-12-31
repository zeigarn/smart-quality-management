package com.demirkaan.quality.inspection;

import static org.assertj.core.api.Assertions.assertThat;

import com.demirkaan.quality.inspection.ReleaseRules.LastInspection;
import com.demirkaan.quality.nonconformity.LotFindings;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ReleaseRulesTest {

    static final Instant MONDAY = Instant.parse("2027-01-04T08:00:00Z");
    static final Instant TUESDAY = Instant.parse("2027-01-05T08:00:00Z");
    static final UUID ID = UUID.randomUUID();
    static final LotFindings NOTHING = new LotFindings(false, Set.of(), null, false);

    static LastInspection inspection(InspectionResult result, Instant at) {
        return new LastInspection(ID, result, at);
    }

    @Test
    void anAcceptedLotWithoutFindingsCanGo() {
        assertThat(ReleaseRules.againstRelease(false, inspection(InspectionResult.ACCEPTED, MONDAY), NOTHING))
                .isEmpty();
    }

    @Test
    void aLotThatWasNeverInspectedStays() {
        assertThat(ReleaseRules.againstRelease(false, null, NOTHING)).hasSize(1);
    }

    @Test
    void openWorkStopsTheReleaseAndTheRejection() {
        LotFindings open = new LotFindings(true, Set.of(), null, true);
        assertThat(ReleaseRules.againstRelease(true, inspection(InspectionResult.ACCEPTED, MONDAY), open))
                .hasSize(2);
        assertThat(ReleaseRules.againstRejection(true, open)).hasSize(2);
    }

    @Test
    void aRejectedLotNeedsAnotherInspectionOrAnApprovedUseAsIs() {
        LastInspection rejected = inspection(InspectionResult.REJECTED, MONDAY);
        assertThat(ReleaseRules.againstRelease(false, rejected, NOTHING)).hasSize(1);
        assertThat(ReleaseRules.againstRelease(false, rejected, new LotFindings(false, Set.of(ID), null, false)))
                .isEmpty();
    }

    /** Otherwise a harmless report, accepted as it is, would also excuse a failed inspection. */
    @Test
    void useAsIsCountsOnlyForTheInspectionItBelongsTo() {
        LotFindings another = new LotFindings(false, Set.of(UUID.randomUUID()), null, false);
        assertThat(ReleaseRules.againstRelease(false, inspection(InspectionResult.REJECTED, MONDAY), another))
                .hasSize(1);
    }

    @Test
    void reworkedPartsAreInspectedAgain() {
        LotFindings reworked = new LotFindings(false, Set.of(), TUESDAY, false);
        assertThat(ReleaseRules.againstRelease(false, inspection(InspectionResult.ACCEPTED, MONDAY), reworked))
                .hasSize(1);
        assertThat(ReleaseRules.againstRelease(
                        false, inspection(InspectionResult.ACCEPTED, TUESDAY.plusSeconds(1)), reworked))
                .isEmpty();
    }

    @Test
    void aRejectionNeedsADecisionAboutTheParts() {
        assertThat(ReleaseRules.againstRejection(false, NOTHING)).hasSize(1);
        assertThat(ReleaseRules.againstRejection(false, new LotFindings(false, Set.of(), null, true)))
                .isEmpty();
    }
}
