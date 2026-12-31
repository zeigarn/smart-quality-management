package com.demirkaan.quality.catalog;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

interface InspectionPlanRepository extends JpaRepository<InspectionPlan, UUID> {

    @EntityGraph(attributePaths = "characteristics")
    List<InspectionPlan> findByProductIdOrderByRevisionDesc(UUID productId);

    Optional<InspectionPlan> findByProductIdAndStatus(UUID productId, PlanStatus status);
}
