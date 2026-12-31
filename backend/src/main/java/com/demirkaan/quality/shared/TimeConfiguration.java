package com.demirkaan.quality.shared;

import java.time.Clock;
import java.time.ZoneId;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
class TimeConfiguration {

    /** "Today" is a date at the factory, not on the server. */
    @Bean
    Clock clock(@Value("${quality.time-zone}") ZoneId zone) {
        return Clock.system(zone);
    }
}
