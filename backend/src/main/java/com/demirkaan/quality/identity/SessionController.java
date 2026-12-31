package com.demirkaan.quality.identity;

import com.demirkaan.quality.shared.CurrentUser;
import com.demirkaan.quality.shared.Role;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Clock;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
class SessionController {

    record SignIn(
            @NotBlank @Size(max = 254) String email,
            @NotBlank @Size(max = Passwords.MAX_LENGTH) String password) {}

    /** @param timeZone of the factory. It decides which day is "today", also for someone who is elsewhere */
    record Me(UUID id, String email, String fullName, Role role, boolean mustChangePassword, String timeZone) {}

    record PasswordChange(
            @NotBlank @Size(max = Passwords.MAX_LENGTH) String currentPassword,

            @NotBlank
            @Size(min = Passwords.MIN_LENGTH, max = Passwords.MAX_LENGTH, message = "Use at least 12 characters.")
            String newPassword) {}

    private final AccountService accounts;
    private final Clock clock;

    SessionController(AccountService accounts, Clock clock) {
        this.accounts = accounts;
        this.clock = clock;
    }

    private Me describe(CurrentUser user) {
        return new Me(
                user.id(),
                user.email(),
                user.fullName(),
                user.role(),
                user.mustChangePassword(),
                clock.getZone().getId());
    }

    @PostMapping("/api/session")
    Me signIn(@Valid @RequestBody SignIn body, HttpServletRequest request) {
        User user = accounts.signIn(body.email().strip(), body.password(), request.getRemoteAddr());
        startSession(user, request);
        return describe(user.toCurrentUser());
    }

    @DeleteMapping("/api/session")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void signOut(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
    }

    @GetMapping("/api/me")
    Me me(@AuthenticationPrincipal CurrentUser user) {
        return describe(user);
    }

    @PutMapping("/api/me/password")
    Me changePassword(
            @Valid @RequestBody PasswordChange body,
            @AuthenticationPrincipal CurrentUser user,
            HttpServletRequest request) {
        User changed = accounts.changePassword(user, body.currentPassword(), body.newPassword());
        startSession(changed, request);
        return describe(changed.toCurrentUser());
    }

    /** A new session every time, so an id that someone knew before the sign-in is worthless after it. */
    private static void startSession(User user, HttpServletRequest request) {
        HttpSession old = request.getSession(false);
        if (old != null) {
            old.invalidate();
        }
        new SessionAttributes(user.id(), user.sessionEpoch()).writeTo(request.getSession(true));
    }
}
