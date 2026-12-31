package com.demirkaan.quality.identity;

import java.security.SecureRandom;
import java.util.concurrent.Semaphore;
import org.jspecify.annotations.Nullable;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;
import org.springframework.stereotype.Component;

/** Hashes with Argon2id. Each hash is meant to be slow and to need 19 MB of memory. */
@Component
class Passwords {

    static final int MIN_LENGTH = 12;
    static final int MAX_LENGTH = 128;
    private static final String ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

    private final Argon2PasswordEncoder encoder = new Argon2PasswordEncoder(16, 32, 1, 19_456, 2);
    /** Many sign-ins at once must not use up the memory of the server. */
    private final Semaphore slots = new Semaphore(4);

    private final SecureRandom random = new SecureRandom();
    private final String nobody = encoder.encode("nobody");

    String hash(String password) {
        slots.acquireUninterruptibly();
        try {
            return encoder.encode(password);
        } finally {
            slots.release();
        }
    }

    /** Takes equally long when there is no such account, so the time does not reveal who has one. */
    boolean matches(String password, @Nullable String hash) {
        slots.acquireUninterruptibly();
        try {
            return encoder.matches(password, hash == null ? nobody : hash) && hash != null;
        } finally {
            slots.release();
        }
    }

    /** Easy to read out: no letters or digits that look alike. 80 random bits. */
    String temporary() {
        StringBuilder password = new StringBuilder();
        for (int i = 0; i < 16; i++) {
            if (i > 0 && i % 4 == 0) {
                password.append('-');
            }
            password.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
        }
        return password.toString();
    }
}
