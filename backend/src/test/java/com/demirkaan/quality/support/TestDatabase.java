package com.demirkaan.quality.support;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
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
public class TestDatabase {

    @Bean
    @ServiceConnection
    @ConditionalOnProperty(name = "test.database", havingValue = "container", matchIfMissing = true)
    PostgreSQLContainer postgres() throws IOException {
        return new PostgreSQLContainer(imageFromCompose());
    }

    /** The tests use the version that is installed, also after an update of compose.yaml. */
    private static String imageFromCompose() throws IOException {
        Matcher image =
                Pattern.compile("image: (postgres:[^@\\s]+)").matcher(Files.readString(Path.of("../compose.yaml")));
        if (!image.find()) {
            throw new IllegalStateException("compose.yaml names no postgres image");
        }
        return image.group(1);
    }
}
