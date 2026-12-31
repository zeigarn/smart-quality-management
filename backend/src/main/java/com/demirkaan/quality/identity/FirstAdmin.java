package com.demirkaan.quality.identity;

import com.demirkaan.quality.shared.Role;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/** A new installation has no accounts, so nobody could sign in to create one. */
@Component
class FirstAdmin implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(FirstAdmin.class);

    private final UserRepository users;
    private final Passwords passwords;
    private final String email;
    private final String configuredPassword;

    FirstAdmin(
            UserRepository users,
            Passwords passwords,
            @Value("${quality.first-admin.email}") String email,
            @Value("${quality.first-admin.password}") String configuredPassword) {
        this.users = users;
        this.passwords = passwords;
        this.email = email;
        this.configuredPassword = configuredPassword;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (users.count() > 0) {
            return;
        }
        boolean generated = configuredPassword.isBlank();
        String password = generated ? passwords.temporary() : configuredPassword;
        users.save(new User(email, "Administrator", Role.ADMIN, passwords.hash(password)));
        if (generated) {
            log.warn("First account: {} with the temporary password {}", email, password);
        } else {
            log.info("First account: {} with the configured password", email);
        }
    }
}
