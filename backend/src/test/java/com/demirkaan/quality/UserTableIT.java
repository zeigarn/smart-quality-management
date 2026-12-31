package com.demirkaan.quality;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.demirkaan.quality.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;

/** Rules that hold even if the application has a bug, because the database checks them. */
@IntegrationTest
@Transactional
class UserTableIT {

    @Autowired
    JdbcClient jdbc;

    void insert(String email, String role) {
        jdbc.sql("insert into app_user (email, full_name, password_hash, role) values (?, 'Test', 'x', ?)")
                .params(email, role)
                .update();
    }

    @Test
    void theSameEmailInAnotherCaseIsRejected() {
        insert("ada@example.test", "OPERATOR");
        assertThatThrownBy(() -> insert("ADA@example.test", "OPERATOR")).isInstanceOf(DuplicateKeyException.class);
    }

    @Test
    void anUnknownRoleIsRejected() {
        assertThatThrownBy(() -> insert("ada@example.test", "ROOT"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void aNewUserIsActiveAndHasToChangeThePassword() {
        insert("ada@example.test", "OPERATOR");
        Boolean ready = jdbc.sql("select active and must_change_password and version = 0 from app_user where email = ?")
                .param("ada@example.test")
                .query(Boolean.class)
                .single();
        assertThat(ready).isTrue();
    }
}
