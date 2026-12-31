package com.demirkaan.quality.support;

import com.demirkaan.quality.shared.Role;
import java.util.EnumMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.boot.test.context.TestComponent;
import org.springframework.context.annotation.Lazy;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;

/** People for the tests. Tests never clean up, so every record needs a name of its own. */
@TestComponent
@Lazy
public class TestUsers {

    public static final String PASSWORD = "correct horse battery";
    private static final String HASH = new Argon2PasswordEncoder(16, 32, 1, 1024, 1).encode(PASSWORD);

    private final JdbcClient jdbc;
    private final Environment environment;
    private final Map<Role, ApiClient> shared = new EnumMap<>(Role.class);

    TestUsers(JdbcClient jdbc, Environment environment) {
        this.jdbc = jdbc;
        this.environment = environment;
    }

    /** A signed-in person who is the same in all tests. Do not change this account. */
    public synchronized ApiClient the(Role role) {
        return shared.computeIfAbsent(role, this::another);
    }

    /** A new signed-in person. */
    public ApiClient another(Role role) {
        ApiClient client = signedOut(create(role));
        client.signIn(PASSWORD).expect(200);
        return client;
    }

    public ApiClient signedOut(String email) {
        return new ApiClient("http://localhost:" + environment.getRequiredProperty("local.server.port"), email);
    }

    /** @return the e-mail address */
    public String create(Role role) {
        String email = role.name().toLowerCase(java.util.Locale.ROOT) + "-" + unique() + "@example.test";
        jdbc.sql("""
                insert into app_user (email, full_name, password_hash, role, must_change_password)
                values (?, ?, ?, ?, false)
                """).params(email, "Test " + role, HASH, role.name()).update();
        return email;
    }

    public static String unique() {
        return UUID.randomUUID().toString().substring(0, 8);
    }
}
