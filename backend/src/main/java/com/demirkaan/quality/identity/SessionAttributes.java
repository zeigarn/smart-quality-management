package com.demirkaan.quality.identity;

import jakarta.servlet.http.HttpSession;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/** The session says only who signed in and when. Name, role and status are read from the database every time. */
record SessionAttributes(UUID userId, int epoch) {

    private static final String USER = "userId";
    private static final String EPOCH = "epoch";

    static @Nullable SessionAttributes read(@Nullable HttpSession session) {
        if (session == null
                || !(session.getAttribute(USER) instanceof String user)
                || !(session.getAttribute(EPOCH) instanceof Integer epoch)) {
            return null;
        }
        return new SessionAttributes(UUID.fromString(user), epoch);
    }

    void writeTo(HttpSession session) {
        session.setAttribute(USER, userId.toString());
        session.setAttribute(EPOCH, epoch);
    }
}
