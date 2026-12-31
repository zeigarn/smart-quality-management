package com.demirkaan.quality.identity;

import com.demirkaan.quality.shared.CurrentUser;
import com.demirkaan.quality.shared.Role;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;

@Entity
@Table(name = "app_user")
class User {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    private String email;
    private String fullName;
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    private Role role;

    private boolean active = true;
    private boolean mustChangePassword = true;
    private int sessionEpoch;

    @Version
    private int version;

    protected User() {}

    User(String email, String fullName, Role role, String passwordHash) {
        this.email = email;
        this.fullName = fullName;
        this.role = role;
        this.passwordHash = passwordHash;
    }

    void update(String fullName, Role role, boolean active) {
        if (this.active && !active) {
            endSessions();
        }
        this.fullName = fullName;
        this.role = role;
        this.active = active;
    }

    /** @param temporary the user has to replace it at the next sign-in */
    void setPassword(String passwordHash, boolean temporary) {
        this.passwordHash = passwordHash;
        this.mustChangePassword = temporary;
        endSessions();
    }

    /** Every session remembers the number it was started with. From now on the old ones no longer match. */
    private void endSessions() {
        sessionEpoch++;
    }

    boolean isActiveAdmin() {
        return active && role == Role.ADMIN;
    }

    CurrentUser toCurrentUser() {
        return new CurrentUser(id, email, fullName, role, mustChangePassword);
    }

    UUID id() {
        return id;
    }

    String email() {
        return email;
    }

    String fullName() {
        return fullName;
    }

    String passwordHash() {
        return passwordHash;
    }

    Role role() {
        return role;
    }

    boolean active() {
        return active;
    }

    int sessionEpoch() {
        return sessionEpoch;
    }

    int version() {
        return version;
    }
}
