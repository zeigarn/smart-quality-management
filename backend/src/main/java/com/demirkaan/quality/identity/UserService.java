package com.demirkaan.quality.identity;

import com.demirkaan.quality.audit.AuditLog;
import com.demirkaan.quality.shared.Access;
import com.demirkaan.quality.shared.ApiException;
import com.demirkaan.quality.shared.CurrentUser;
import com.demirkaan.quality.shared.Role;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** What administrators do with accounts. */
@Service
@Access.Admin
class UserService {

    record NewPassword(User user, String temporaryPassword) {}

    private final UserRepository users;
    private final Passwords passwords;
    private final AuditLog audit;

    UserService(UserRepository users, Passwords passwords, AuditLog audit) {
        this.users = users;
        this.passwords = passwords;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<User> list() {
        return users.findAllSorted();
    }

    @Transactional
    public NewPassword create(CurrentUser admin, String email, String fullName, Role role) {
        String password = passwords.temporary();
        User user = users.saveAndFlush(new User(email, fullName, role, passwords.hash(password)));
        audit.record(admin, "user.created", "user", user.id(), Map.of("email", email, "role", role));
        return new NewPassword(user, password);
    }

    @Transactional
    public User update(CurrentUser admin, UUID id, String fullName, Role role, boolean active, int version) {
        List<User> admins = users.lockActive(Role.ADMIN);
        User user = find(id, version);
        boolean staysAdmin = active && role == Role.ADMIN;
        if (user.isActiveAdmin() && !staysAdmin && admins.size() == 1) {
            throw ApiException.conflict("last-admin", "This is the only administrator. Appoint another one first.");
        }
        Map<String, Object> before = describe(user);
        user.update(fullName, role, active);
        audit.record(
                admin,
                "user.updated",
                "user",
                id,
                Map.of("account", user.email(), "before", before, "after", describe(user)));
        return users.saveAndFlush(user);
    }

    @Transactional
    public NewPassword resetPassword(CurrentUser admin, UUID id, int version) {
        // It would end the session of the administrator before the new password can be read.
        if (admin.id().equals(id)) {
            throw ApiException.conflict("own-password", "Choose your own password on the page “Password”.");
        }
        User user = find(id, version);
        String password = passwords.temporary();
        user.setPassword(passwords.hash(password), true);
        audit.record(admin, "user.password-reset", "user", id, Map.of("account", user.email()));
        return new NewPassword(users.saveAndFlush(user), password);
    }

    private User find(UUID id, int version) {
        User user = users.findById(id).orElseThrow(() -> ApiException.notFound("The user"));
        if (user.version() != version) {
            throw ApiException.stale();
        }
        return user;
    }

    private static Map<String, Object> describe(User user) {
        return Map.of("fullName", user.fullName(), "role", user.role(), "active", user.active());
    }
}
