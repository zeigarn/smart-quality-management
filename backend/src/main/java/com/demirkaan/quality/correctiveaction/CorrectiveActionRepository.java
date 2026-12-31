package com.demirkaan.quality.correctiveaction;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

interface CorrectiveActionRepository extends JpaRepository<CorrectiveAction, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from CorrectiveAction a where a.id = :id")
    Optional<CorrectiveAction> lock(UUID id);

    @Query("select t.action.id from ActionTask t where t.id = :taskId")
    Optional<UUID> findIdByTask(UUID taskId);
}
