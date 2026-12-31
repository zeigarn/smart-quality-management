package com.demirkaan.quality.identity;

import com.demirkaan.quality.shared.Access;
import com.demirkaan.quality.shared.ApiException;
import com.demirkaan.quality.shared.Role;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** What the other modules may ask about accounts. */
@Component
@Transactional(readOnly = true)
public class People {

    /** Someone who can be given work. */
    public record Person(UUID id, String fullName, Role role) {}

    private final UserRepository users;

    People(UserRepository users) {
        this.users = users;
    }

    @Access.EngineerOrManager
    public List<Person> list() {
        return users.findAllSorted().stream()
                .filter(user -> user.active() && user.role() != Role.ADMIN)
                .map(user -> new Person(user.id(), user.fullName(), user.role()))
                .toList();
    }

    public void requireActive(UUID id, String field, Set<Role> roles) {
        if (users.findById(id)
                .filter(user -> user.active() && roles.contains(user.role()))
                .isEmpty()) {
            throw ApiException.invalid(field, "Choose an active person with a suitable role.");
        }
    }
}
