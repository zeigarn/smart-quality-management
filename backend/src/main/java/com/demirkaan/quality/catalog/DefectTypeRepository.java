package com.demirkaan.quality.catalog;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface DefectTypeRepository extends JpaRepository<DefectType, UUID> {

    @Query("select x from DefectType x order by x.active desc, lower(x.code)")
    List<DefectType> findAllSorted();
}
