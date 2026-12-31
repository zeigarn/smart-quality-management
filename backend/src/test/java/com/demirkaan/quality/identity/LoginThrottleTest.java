package com.demirkaan.quality.identity;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.time.InstantSource;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;

class LoginThrottleTest {

    final AtomicReference<Instant> now = new AtomicReference<>(Instant.parse("2027-01-01T08:00:00Z"));
    final InstantSource source = now::get;
    final LoginThrottle throttle = new LoginThrottle(source.withZone(ZoneOffset.UTC));

    private void use(String email, String address, int times) {
        for (int i = 0; i < times; i++) {
            assertThat(throttle.allow(email, address)).isTrue();
        }
    }

    @Test
    void anAccountIsLimitedFromAllAddressesTogether() {
        for (int i = 0; i < LoginThrottle.PER_ACCOUNT; i++) {
            use("ada@example.test", "10.0.0." + i, 1);
        }
        assertThat(throttle.allow("ada@example.test", "10.0.1.1")).isFalse();
        assertThat(throttle.allow("bob@example.test", "10.0.1.1")).isTrue();
    }

    @Test
    void anAddressIsLimitedForAllAccountsTogether() {
        for (int i = 0; i < LoginThrottle.PER_ADDRESS; i++) {
            use("user" + i + "@example.test", "10.0.0.1", 1);
        }
        assertThat(throttle.allow("another@example.test", "10.0.0.1")).isFalse();
    }

    @Test
    void aRefusedAddressCannotLockTheAccountsOfOthers() {
        for (int i = 0; i < LoginThrottle.PER_ADDRESS; i++) {
            use("user" + i + "@example.test", "10.0.0.1", 1);
        }
        for (int i = 0; i < 2 * LoginThrottle.PER_ACCOUNT; i++) {
            assertThat(throttle.allow("ada@example.test", "10.0.0.1")).isFalse();
        }
        assertThat(throttle.allow("ada@example.test", "10.0.0.2")).isTrue();
    }

    @Test
    void aWholeShiftCanSignInFromOneAddress() {
        for (int i = 0; i < 3 * LoginThrottle.PER_ADDRESS; i++) {
            use("user" + i + "@example.test", "10.0.0.1", 1);
            throttle.succeeded("user" + i + "@example.test", "10.0.0.1");
        }
    }

    @Test
    void theLimitEndsAfterTheWindowAndAfterASuccess() {
        use("ada@example.test", "10.0.0.1", LoginThrottle.PER_ACCOUNT);
        assertThat(throttle.allow("ada@example.test", "10.0.0.1")).isFalse();
        now.updateAndGet(time -> time.plus(LoginThrottle.WINDOW).plus(Duration.ofSeconds(1)));
        use("ada@example.test", "10.0.0.1", LoginThrottle.PER_ACCOUNT);
        throttle.succeeded("ada@example.test", "10.0.0.1");
        assertThat(throttle.allow("ada@example.test", "10.0.0.1")).isTrue();
    }
}
