package com.demirkaan.quality.inspection;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

interface InspectionRepository extends JpaRepository<Inspection, UUID> {

    List<Inspection> findByLotIdOrderByStartedAtDesc(UUID lotId);

    @Query("select i.lotId from Inspection i where i.id = :id")
    Optional<UUID> findLotId(UUID id);

    /** New measurements are a change of the inspection, although its own row stays the same. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Inspection i set i.version = i.version + 1 where i.id = :id")
    void touch(UUID id);
}
