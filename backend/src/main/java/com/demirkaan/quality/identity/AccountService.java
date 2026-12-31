package com.demirkaan.quality.identity;

import com.demirkaan.quality.audit.AuditLog;
import com.demirkaan.quality.shared.ApiException;
import com.demirkaan.quality.shared.CurrentUser;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/** What people do with their own account: sign in and change the password. */
@Service
class AccountService {

    private final UserRepository users;
    private final Passwords passwords;
    private final LoginThrottle throttle;
    private final AuditLog audit;
    private final TransactionTemplate transaction;

    AccountService(
            UserRepository users,
            Passwords passwords,
            LoginThrottle throttle,
            AuditLog audit,
            TransactionTemplate transaction) {
        this.users = users;
        this.passwords = passwords;
        this.throttle = throttle;
        this.audit = audit;
        this.transaction = transaction;
    }

    /**
     * Not one transaction on purpose: checking a password is slow, and a database connection must not wait for it.
     */
    User signIn(String email, String password, String address) {
        Optional<User> user = users.findByEmail(email);
        // The id, because the database decides which spellings are the same address.
        String account = user.map(known -> known.id().toString()).orElse(email);
        if (!throttle.allow(account, address)) {
            throw ApiException.tooManyRequests("Too many attempts. Try again in 15 minutes.");
        }
        boolean correct =
                passwords.matches(password, user.map(User::passwordHash).orElse(null));
        if (!correct || !user.get().active()) {
            user.ifPresent(known -> record(known, "session.refused"));
            // The same answer in every case, so nobody learns which addresses have an account.
            throw ApiException.unauthorized("bad-credentials", "The e-mail address or the password is wrong.");
        }
        throttle.succeeded(account, address);
        record(user.get(), "session.started");
        return user.get();
    }

    private void record(User user, String action) {
        transaction.executeWithoutResult(status -> audit.record(user.id(), action, "user", user.id(), Map.of()));
    }

    /** Ends all sessions of the user. The caller renews the one that is in use. */
    User changePassword(CurrentUser current, String oldPassword, String newPassword) {
        String account = current.id().toString();
        String address = "password change " + account;
        if (!throttle.allow(account, address)) {
            throw ApiException.tooManyRequests("Too many attempts. Try again in 15 minutes.");
        }
        User before = users.findById(current.id()).orElseThrow();
        if (!passwords.matches(oldPassword, before.passwordHash())) {
            throw ApiException.invalid("currentPassword", "This is not your current password.");
        }
        if (oldPassword.equals(newPassword)) {
            throw ApiException.invalid("newPassword", "Choose a password that you have not used here before.");
        }
        throttle.succeeded(account, address);
        String hash = passwords.hash(newPassword);
        return transaction.execute(status -> {
            User user = users.findById(current.id()).orElseThrow();
            // Someone may have reset the password or closed the account while the hash was computed.
            if (user.version() != before.version()) {
                throw ApiException.stale();
            }
            user.setPassword(hash, false);
            audit.record(current, "user.password-changed", "user", user.id(), Map.of());
            return users.saveAndFlush(user);
        });
    }
}
