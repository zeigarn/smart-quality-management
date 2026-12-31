package com.demirkaan.quality.nonconformity;

import java.time.Instant;
import java.util.Collection;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;

/**
 * What the nonconformities of a lot mean for its release.
 *
 * @param inspectionsUsedAsIs rejected inspections whose parts may be used as they are, with approval
 * @param lastReworkAt when the last rework was finished
 * @param partsRemoved how many parts were scrapped or returned. A part with two defects counts once
 */
public record LotFindings(
        boolean anyOpen,
        Set<UUID> inspectionsUsedAsIs,
        @Nullable Instant lastReworkAt,
        long partsRemoved) {

    static LotFindings of(Collection<Nonconformity> all) {
        return new LotFindings(
                all.stream().anyMatch(n -> !n.status().isFinal()),
                all.stream()
                        .filter(n -> isClosedAs(n, Disposition.USE_AS_IS))
                        .map(Nonconformity::inspectionId)
                        .filter(Objects::nonNull)
                        .collect(Collectors.toSet()),
                all.stream()
                        .filter(n -> isClosedAs(n, Disposition.REWORK))
                        .map(Nonconformity::closedAt)
                        .filter(Objects::nonNull)
                        .max(Instant::compareTo)
                        .orElse(null),
                all.stream()
                        .map(Nonconformity::quantityRemoved)
                        .filter(Objects::nonNull)
                        .mapToLong(Integer::longValue)
                        .sum());
    }

    private static boolean isClosedAs(Nonconformity n, Disposition disposition) {
        return n.status() == NonconformityStatus.CLOSED && n.disposition() == disposition;
    }
}
