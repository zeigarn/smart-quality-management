package com.demirkaan.quality;

import static org.assertj.core.api.Assertions.assertThat;

import com.demirkaan.quality.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient;

@IntegrationTest
class ApplicationIT {

    @LocalServerPort
    int port;

    @Autowired
    JdbcClient jdbc;

    RestTestClient client() {
        return RestTestClient.bindToServer().baseUrl("http://localhost:" + port).build();
    }

    @Test
    void healthIsUpAndRevealsNoDetails() {
        client().get()
                .uri("/actuator/health")
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.status")
                .isEqualTo("UP")
                .jsonPath("$.components")
                .doesNotExist();
    }

    @Test
    void otherActuatorEndpointsAreNotExposed() {
        client().get().uri("/actuator/env").exchange().expectStatus().isUnauthorized();
    }

    @Test
    void migrationsRanOnTheExpectedDatabase() {
        String version = jdbc.sql("show server_version_num").query(String.class).single();
        assertThat(version).startsWith("18");
        Integer failed = jdbc.sql("select count(*) from flyway_schema_history where not success")
                .query(Integer.class)
                .single();
        assertThat(failed).isZero();
    }

    /** The tests have a small index.html of their own. The real one is built from the frontend folder. */
    @Test
    void anAddressOfAPageGetsTheIndexButAMissingEndpointDoesNot() {
        client().get()
                .uri("/lots/123")
                .exchange()
                .expectStatus()
                .isOk()
                .expectHeader()
                .valueEquals("Cache-Control", "no-cache")
                .expectHeader()
                .valueMatches("Content-Security-Policy", ".*frame-ancestors 'none'.*")
                .expectBody(String.class)
                .value(body -> assertThat(body).contains("Test page"));
        client().get().uri("/missing.js").exchange().expectStatus().isNotFound();
        client().get()
                .uri("/assets/app-123.js")
                .exchange()
                .expectStatus()
                .isOk()
                .expectHeader()
                .valueMatches("Cache-Control", ".*immutable.*");
        client().get().uri("/api/nothing").exchange().expectStatus().isUnauthorized();
    }
}
