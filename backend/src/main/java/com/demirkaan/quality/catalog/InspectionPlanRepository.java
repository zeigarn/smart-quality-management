package com.demirkaan.quality.catalog;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

interface InspectionPlanRepository extends JpaRepository<InspectionPlan, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from InspectionPlan p where p.id = :id")
    Optional<InspectionPlan> lock(UUID id);

    @EntityGraph(attributePaths = "characteristics")
    List<InspectionPlan> findByProductIdOrderByRevisionDesc(UUID productId);

    Optional<InspectionPlan> findByProductIdAndStatus(UUID productId, PlanStatus status);
}
