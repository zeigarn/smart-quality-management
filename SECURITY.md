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
| Changing the past | The application has no function to change a finished record or the audit log, and triggers in the database refuse it too. See [the audit log](#the-audit-log) |
| SQL injection | Values are always parameters |
| Requests that fill the memory | A request over 2 MB is refused before it is read |
| Vulnerable libraries | CI checks all Java and npm packages against the OSV database. Dependabot proposes updates |
| Too much power for the container | The application does not run as root, and the database has no port outside the Docker network |

New accounts and reset passwords get a random temporary password, which is shown once. With it, nothing is possible except choosing a new one.

## The audit log

An entry has a time, the account, the action, the record and the details. It is saved in the same transaction as the change it describes, so there is no change without its entry, and no entry without its change.

| Recorded | Details |
|---|---|
| Lots, nonconformities, corrective actions | Every step from creation to the end, with the reasons people gave |
| Measurements | Every first value (since version 1.0.1), and every later change with the old and the new value. A draft that was never saved is not recorded |
| Inspection plans | Who created, changed and released a revision. For a change to a draft only the number of characteristics. A released revision itself never changes |
| Products and defect types | The new name, and whether it is in use |
| Accounts | Creation, changes with the values before and after, passwords that were changed or reset (never the password), sign-ins, and refused sign-ins of accounts that exist |

Not recorded: who has only looked at something, signing out, and refused requests, such as further sign-ins after too many wrong ones.

What is guaranteed, and by what:

- **Users of the application cannot change or delete an entry.** There is no function for it. If a mistake in the application tried it, a trigger would refuse `update`, `delete` and `truncate`.
- **Finished records stay as they are.** Triggers refuse changes to and the deletion of finished inspections and their measurements, closed nonconformities, closed corrective actions, completed tasks and released plans. Emptying a whole table with `truncate` is refused only for the audit log. Exceptions: a closed nonconformity can still be linked to a corrective action, a released plan is retired by the next one, and an update of the application may add a column. Each link is in the log.
- **An entry shows the present name of the account.** The log stores the account itself. When it is renamed, old entries show the new name, and the renaming has an entry of its own.

This is no proof against the operator. The application connects as the owner of the tables, and an owner can switch triggers off. The entries are not signed or chained, so such a change would not be noticed. If you need that, copy the log regularly to a place that the operator cannot write to.

## What is not protected

- **The owner of the database.** Whoever has the database password, or takes over the application, can switch the triggers off and change every record and the audit log. The log protects against users of the application, not against its operator.
- **Locking somebody out.** Ten wrong attempts block an account for up to 15 minutes, also for its owner. That is the price of the protection against guessing. One address can block five accounts in this way before it is refused itself.
- **The counters after a restart.** They are in memory.
- **No second factor**, no sign-in through a company directory, and no password reset by e-mail. An administrator resets passwords.
- **No outside security test.** Someone else has reviewed the code of version 1.0.0, but nobody has tried to break into the application.

## Before you use it with real data

1. Set `DATABASE_PASSWORD` in `.env` before the first start.
2. Do not use the sample data. Its passwords are public.
3. `compose.yaml` opens the port only on the same computer, without encryption. For other computers, put a reverse proxy with HTTPS in front, for example [Caddy](https://caddyserver.com/docs/quick-starts/reverse-proxy), and set `SERVER_FORWARD_HEADERS_STRATEGY=native`. Then the session cookie is marked `Secure`, and the limit per address counts the computer of the user instead of the proxy.

   Leave this setting out if there is no proxy. Otherwise anybody could send a made-up address and avoid the limit.
4. Make backups, and try to restore one. See the [README](README.md#backup).
