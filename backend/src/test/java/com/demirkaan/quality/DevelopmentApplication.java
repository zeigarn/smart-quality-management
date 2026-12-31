package com.demirkaan.quality;

import com.demirkaan.quality.support.TestDatabase;
import org.springframework.boot.SpringApplication;

/** Starts the application for development together with a database: {@code ./mvnw spring-boot:test-run}. */
class DevelopmentApplication {

    public static void main(String[] args) {
        SpringApplication.from(QualityApplication::main)
                .with(TestDatabase.class)
                .run(args);
    }
}
