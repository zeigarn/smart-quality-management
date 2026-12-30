package com.demirkaan.quality;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * A new PostgreSQL container for the tests.
 *
 * <p>On a computer without Docker, set TEST_DATABASE=external and the SPRING_DATASOURCE_* variables of an empty
 * PostgreSQL 18 database.
 */
@TestConfiguration(proxyBeanMethods = false)
class TestDatabase {

    @Bean
    @ServiceConnection
    @ConditionalOnProperty(name = "test.database", havingValue = "container", matchIfMissing = true)
    PostgreSQLContainer postgres() {
        return new PostgreSQLContainer("postgres:18.7-alpine");
    }
}
