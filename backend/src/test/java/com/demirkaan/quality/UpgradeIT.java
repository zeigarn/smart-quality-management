package com.demirkaan.quality;

import static org.assertj.core.api.Assertions.assertThat;

import com.demirkaan.quality.support.IntegrationTest;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.List;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;

/** The records of an older version survive the update. This happens in a schema of its own. */
@IntegrationTest
class UpgradeIT {

    @Autowired
    DataSource dataSource;

    /** Version 1.0.0 let 60 and 60 of 100 parts be scrapped. */
    @Test
    void partsRemovedInVersion100AreCompletedWithoutExceedingTheLot() throws SQLException {
        migrate("5");
        try (Connection connection = dataSource.getConnection()) {
            JdbcClient jdbc = JdbcClient.create(new SingleConnectionDataSource(connection, true));
            jdbc.sql("set search_path to upgrade").update();
            jdbc.sql("""
                    insert into app_user (email, full_name, password_hash, role) values ('a@example.test', 'A', 'x', 'MANAGER');
                    insert into product (code, name) values ('P', 'Shaft');
                    insert into defect_type (code, name) values ('D', 'Scratch');
                    insert into lot (lot_number, product_id, quantity, produced_on, created_by)
                      select 'L', p.id, 100, '2026-12-01', u.id from product p, app_user u;
                    insert into nonconformity (number, lot_id, defect_type_id, severity, quantity_affected, description,
                        status, disposition, disposition_reason, decided_by, decided_at, reported_by, closed_by,
                        closed_at, closing_note)
                      select v.number, l.id, d.id, 'MAJOR', v.affected, 'x', 'CLOSED', v.disposition, 'x', u.id, now(),
                             u.id, u.id, timestamptz '2026-12-01' + v.number * interval '1 day', 'x'
                      from lot l, defect_type d, app_user u,
                           (values (1, 60, 'SCRAP'), (2, 60, 'RETURN'), (3, 5, 'SCRAP'), (4, 7, 'REWORK'))
                             v (number, affected, disposition)
                    """).update();

            migrate(null);

            List<String> removed = jdbc.sql("""
                    select number || ': ' || coalesce(quantity_removed::text, 'none') from nonconformity order by number
                    """).query(String.class).list();
            assertThat(removed).containsExactly("1: 60", "2: 40", "3: 0", "4: none");
        } finally {
            try (Connection connection = dataSource.getConnection();
                    var statement = connection.createStatement()) {
                statement.execute("reset search_path");
                statement.execute("drop schema upgrade cascade");
            }
        }
    }

    private void migrate(@org.jspecify.annotations.Nullable String target) {
        var configuration = Flyway.configure().dataSource(dataSource).schemas("upgrade");
        if (target != null) {
            configuration.target(target);
        }
        configuration.load().migrate();
    }
}
