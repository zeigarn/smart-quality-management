# Security

## Report a problem

Use *Security → Report a vulnerability* on GitHub, or an issue without details if that is not available. Please do not describe the problem in a public issue. This is a project of one person, so there is no promised response time. Only the newest release gets fixes.

## What is protected, and how

| Risk | Measure |
|---|---|
| Stolen password database | Argon2id (19 MB, 2 passes) with a salt per password |
| Guessing passwords | After 10 wrong attempts per account or 50 per address, further attempts are refused for up to 15 minutes. The answer does not tell whether an account exists, and the password check takes the same time either way |
| Stealing a session with a script | The cookie is `HttpOnly` and `SameSite=Lax`. The Content Security Policy allows only scripts of this address |
| Session fixation | The session id changes at sign-in |
| Old rights after a change | The account is read for every request. A closed account or a new role counts from the next request. A new password ends all other sessions |
| Requests from another site (CSRF) | Every change needs a token that only pages of this address can read |
| Missing permission check | Each operation names its roles on the server. A test sends every request with every role, and fails if an endpoint is missing from its table |
| Approving one's own work | Checked in the application and again by the database |
| Changing the past | Triggers refuse changes to finished records and to the audit log |
| SQL injection | Values are always parameters |
| Requests that fill the memory | A request over 2 MB is refused before it is read |
| Vulnerable libraries | CI checks all Java and npm packages against the OSV database. Dependabot proposes updates |
| Too much power for the container | The application does not run as root, and the database has no port outside the Docker network |

New accounts and reset passwords get a random temporary password, which is shown once. With it, nothing is possible except choosing a new one.

## What is not protected

- **The owner of the database.** Whoever has the database password can switch the triggers off and change the audit log. The log protects against users of the application, not against its operator.
- **Locking somebody out.** Ten wrong attempts block an account for up to 15 minutes, also for its owner. That is the price of the protection against guessing. One address can block five accounts in this way before it is refused itself.
- **The counters after a restart.** They are in memory.
- **No second factor**, no sign-in through a company directory, and no password reset by e-mail. An administrator resets passwords.
- **No outside review.** Nobody except the author has tested the security of this application.

## Before you use it with real data

1. Set `DATABASE_PASSWORD` in `.env` before the first start.
2. Do not use the sample data. Its passwords are public.
3. `compose.yaml` opens the port only on the same computer, without encryption. For other computers, put a reverse proxy with HTTPS in front, for example [Caddy](https://caddyserver.com/docs/quick-starts/reverse-proxy), and set `SERVER_FORWARD_HEADERS_STRATEGY=native`. Then the session cookie is marked `Secure`, and the limit per address counts the computer of the user instead of the proxy.

   Leave this setting out if there is no proxy. Otherwise anybody could send a made-up address and avoid the limit.
4. Make backups, and try to restore one. See the [README](README.md#backup).
