package com.demirkaan.quality.identity;

import com.demirkaan.quality.shared.CurrentUser;
import com.demirkaan.quality.shared.Role;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/users")
class UserController {

    record UserView(UUID id, String email, String fullName, Role role, boolean active, int version) {
        static UserView of(User user) {
            return new UserView(user.id(), user.email(), user.fullName(), user.role(), user.active(), user.version());
        }
    }

    /** The only moment at which a temporary password is visible. */
    record UserWithPassword(UserView user, String temporaryPassword) {
        static UserWithPassword of(UserService.NewPassword result) {
            return new UserWithPassword(UserView.of(result.user()), result.temporaryPassword());
        }
    }

    record CreateUser(
            @NotBlank @Email @Size(max = 254) String email,
            @NotBlank @Size(max = 100) String fullName,
            @NotNull Role role) {}

    record UpdateUser(
            @NotBlank @Size(max = 100) String fullName,
            @NotNull Role role,
            boolean active,
            int version) {}

    record ResetPassword(int version) {}

    private final UserService users;

    UserController(UserService users) {
        this.users = users;
    }

    @GetMapping
    List<UserView> list() {
        return users.list().stream().map(UserView::of).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    UserWithPassword create(@Valid @RequestBody CreateUser body, @AuthenticationPrincipal CurrentUser admin) {
        return UserWithPassword.of(
                users.create(admin, body.email().strip(), body.fullName().strip(), body.role()));
    }

    @PutMapping("/{id}")
    UserView update(
            @PathVariable UUID id, @Valid @RequestBody UpdateUser body, @AuthenticationPrincipal CurrentUser admin) {
        return UserView.of(
                users.update(admin, id, body.fullName().strip(), body.role(), body.active(), body.version()));
    }

    @PostMapping("/{id}/password-reset")
    UserWithPassword resetPassword(
            @PathVariable UUID id, @RequestBody ResetPassword body, @AuthenticationPrincipal CurrentUser admin) {
        return UserWithPassword.of(users.resetPassword(admin, id, body.version()));
    }
}
