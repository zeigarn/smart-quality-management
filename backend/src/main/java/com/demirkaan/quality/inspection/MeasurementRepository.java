package com.demirkaan.quality.inspection;

import com.demirkaan.quality.catalog.PlanDetails;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Plain SQL, because one save can be hundreds of rows and each of them is a simple value. */
@Repository
class MeasurementRepository {

    record MeasurementView(
            UUID characteristicId,
            int sampleNo,
            @Nullable BigDecimal numericValue,
            @Nullable Integer decimals,
            @Nullable Boolean attributeOk,
            boolean conforming,
            String recordedByName) {}

    /** @param failedParts how many different parts did not conform, at the least */
    record Count(long total, long nonconforming, int failedParts) {}

    private final JdbcClient jdbc;
    private final NamedParameterJdbcTemplate batch;

    MeasurementRepository(JdbcClient jdbc, NamedParameterJdbcTemplate batch) {
        this.jdbc = jdbc;
        this.batch = batch;
    }

    /** Afterwards the inspection has exactly these values. A value that did not change keeps its author. */
    void replace(UUID inspectionId, PlanDetails plan, List<MeasurementInput> values, UUID by) {
        List<MapSqlParameterSource> rows = values.stream()
                .map(value -> new MapSqlParameterSource()
                        .addValue("inspection", inspectionId)
                        .addValue("plan", plan.id())
                        .addValue("characteristic", value.characteristicId())
                        .addValue("sample", value.sampleNo())
                        .addValue("number", value.numericValue())
                        .addValue("decimals", value.decimals())
                        .addValue("ok", value.attributeOk())
                        .addValue("conforming", value.conforms(plan))
                        .addValue("by", by))
                .toList();
        String keep = String.join(
                ",",
                values.stream()
                        .map(value -> value.characteristicId() + "/" + value.sampleNo())
                        .toList());
        jdbc.sql("""
                delete from measurement where inspection_id = :inspection
                  and characteristic_id || '/' || sample_no <> all (string_to_array(:keep, ','))
                """).param("inspection", inspectionId).param("keep", keep).update();
        batch.batchUpdate("""
                insert into measurement as m (inspection_id, plan_id, characteristic_id, sample_no,
                                              numeric_value, decimals, attribute_ok, conforming, recorded_by)
                values (:inspection, :plan, :characteristic, :sample, :number, cast(:decimals as smallint),
                        cast(:ok as boolean), :conforming, :by)
                on conflict (inspection_id, characteristic_id, sample_no) do update
                  set numeric_value = excluded.numeric_value, decimals = excluded.decimals,
                      attribute_ok = excluded.attribute_ok,
                      conforming = excluded.conforming, recorded_by = excluded.recorded_by, recorded_at = now()
                  where (m.numeric_value, m.decimals, m.attribute_ok)
                    is distinct from (excluded.numeric_value, excluded.decimals, excluded.attribute_ok)
                """, rows.toArray(MapSqlParameterSource[]::new));
    }

    /**
     * The samples of one characteristic are different parts. Sample 1 of another one may be the same part again, so the
     * characteristic with the most failed samples counts, and not the sum.
     */
    Count count(UUID inspectionId) {
        return jdbc.sql("""
                select coalesce(sum(total), 0) as total, coalesce(sum(failed), 0) as nonconforming,
                       coalesce(max(failed), 0) as failed_parts
                from (select count(*) as total, count(*) filter (where not conforming) as failed
                      from measurement where inspection_id = :inspection group by characteristic_id) by_characteristic
                """)
                .param("inspection", inspectionId)
                .query(Count.class)
                .single();
    }

    List<MeasurementView> list(UUID inspectionId) {
        return jdbc.sql("""
                select m.*, u.full_name as recorded_by_name
                from measurement m join app_user u on u.id = m.recorded_by
                where m.inspection_id = :inspection order by m.characteristic_id, m.sample_no
                """)
                .param("inspection", inspectionId)
                .query(MeasurementView.class)
                .list();
    }
}
