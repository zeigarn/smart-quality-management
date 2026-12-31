package com.demirkaan.quality.nonconformity;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface NonconformityRepository extends JpaRepository<Nonconformity, UUID> {

    List<Nonconformity> findByLotId(UUID lotId);

    @Query("select n.lotId from Nonconformity n where n.id = :id")
    Optional<UUID> findLotId(UUID id);
}
