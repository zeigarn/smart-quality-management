package com.demirkaan.quality.identity;

import com.demirkaan.quality.shared.CurrentUser;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import java.util.List;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Finds out who sends the request.
 *
 * <p>The account is read for every request. So a closed account or a new role counts from the next request on, not
 * from the next sign-in.
 */
class SessionFilter extends OncePerRequestFilter {

    private final UserRepository users;

    SessionFilter(UserRepository users) {
        this.users = users;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        HttpSession session = request.getSession(false);
        SessionAttributes attributes = SessionAttributes.read(session);
        if (attributes != null) {
            users.findById(attributes.userId())
                    .filter(user -> user.active() && user.sessionEpoch() == attributes.epoch())
                    .ifPresentOrElse(user -> signIn(user.toCurrentUser()), session::invalidate);
        }
        chain.doFilter(request, response);
    }

    private static void signIn(CurrentUser user) {
        // With a temporary password there is no role yet, so only the change of the password is possible.
        String authority = user.mustChangePassword() ? "PASSWORD_CHANGE" : "ROLE_" + user.role();
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                user, null, List.copyOf(AuthorityUtils.createAuthorityList(authority))));
        SecurityContextHolder.setContext(context);
    }
}
