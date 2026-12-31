package com.demirkaan.quality.identity;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * Limits how often a password can be guessed wrongly, per account and per address.
 *
 * <p>The counts are in memory: there is one application, and a restart only gives an attacker a few more tries.
 */
@Component
class LoginThrottle {

    static final int PER_ACCOUNT = 10;
    static final int PER_ADDRESS = 50;
    static final Duration WINDOW = Duration.ofMinutes(15);
    private static final int MAX_KEYS = 10_000;

    private final Map<String, Deque<Instant>> attempts = new HashMap<>();
    private final Clock clock;

    LoginThrottle(Clock clock) {
        this.clock = clock;
    }

    /** Counts the attempt before the password is checked, so parallel attempts cannot slip through. */
    synchronized boolean allow(String email, String address) {
        Instant now = clock.instant();
        if (attempts.size() > MAX_KEYS) {
            attempts.values()
                    .removeIf(times -> times.isEmpty() || times.getLast().isBefore(now.minus(WINDOW)));
        }
        // Not "&&": both have to be counted.
        return count("account " + email.toLowerCase(Locale.ROOT), PER_ACCOUNT, now)
                & count("address " + address, PER_ADDRESS, now);
    }

    /** Takes the attempt back, because a whole shift may sign in from one address within minutes. */
    synchronized void succeeded(String email, String address) {
        attempts.remove("account " + email.toLowerCase(Locale.ROOT));
        Deque<Instant> times = attempts.get("address " + address);
        if (times != null) {
            times.pollLast();
        }
    }

    private boolean count(String key, int limit, Instant now) {
        Deque<Instant> times = attempts.computeIfAbsent(key, k -> new ArrayDeque<>());
        while (!times.isEmpty() && times.getFirst().isBefore(now.minus(WINDOW))) {
            times.removeFirst();
        }
        if (times.size() >= limit) {
            return false;
        }
        times.addLast(now);
        return true;
    }
}
