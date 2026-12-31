package com.demirkaan.quality.identity;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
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
    synchronized boolean allow(String account, String address) {
        Instant now = clock.instant();
        if (attempts.size() > MAX_KEYS) {
            attempts.values()
                    .removeIf(times -> times.isEmpty() || times.getLast().isBefore(now.minus(WINDOW)));
        }
        // The address comes first, and a refused one counts for no account. Otherwise one computer that sends enough
        // wrong passwords could keep every account locked.
        return count("address " + address, PER_ADDRESS, now) && count("account " + account, PER_ACCOUNT, now);
    }

    /** Takes the attempt back, because a whole shift may sign in from one address within minutes. */
    synchronized void succeeded(String account, String address) {
        attempts.remove("account " + account);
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
