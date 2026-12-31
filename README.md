# Smart Quality Management

[![CI](https://github.com/zeigarn/smart-quality-management/actions/workflows/ci.yml/badge.svg)](https://github.com/zeigarn/smart-quality-management/actions/workflows/ci.yml)

Quality control for small manufacturers. Inspect a lot, decide what happens to defective parts, let a second person approve it, and make sure the cause is fixed before it happens again.

![An inspection in progress. One of five diameters is outside its limits and marked red.](docs/images/inspection.png)

## What it does

1. An **engineer** writes an inspection plan: what to measure, the limits, the number of samples. A **manager** releases it.
2. An **operator** records a lot and its measurements. Each value is checked while it is typed.
3. If a value is outside its limits, the lot goes on hold and a nonconformity is opened, in one step.
4. An engineer decides: rework, scrap, return, or use as is. "Use as is" needs the approval of a manager who did not make the decision.
5. If the defect keeps coming back, a corrective action collects the cause and the tasks. Someone other than its owner checks whether it helped. This can take weeks, so the lot does not wait for it.
6. The lot can be released only when no inspection and no nonconformity is open, and the last inspection allows it.

Every step of a record, from the first measurement to the release, is in an audit log that the application can only add to. [What the log guarantees](SECURITY.md#the-audit-log), and what not.

| | |
|---|---|
| ![The first page of a manager with the open work](docs/images/today.png) | ![A decision that waits for approval](docs/images/approval.png) |
| ![Reports with defect types and rejected inspections](docs/images/reports.png) | <img src="docs/images/phone.png" alt="The inspection on a phone" height="360"> |

**Status:** complete and tested, but never used in a factory. The rules are assumptions that no manufacturer has confirmed. [Rules and assumptions](docs/domain.md) lists them, and the questions I would ask first.

## Try it

You need [Docker](https://docs.docker.com/get-started/get-docker/).

```sh
docker compose -f compose.yaml -f compose.demo.yaml up --build -d
```

The first start takes a few minutes. Then open <http://localhost:8080> and sign in with the password `demo-quality-2027`:

| Account | Role | Look at |
|---|---|---|
| `operator@example.com` | Operator | Lot 26-1228, a half-finished inspection |
| `engineer@example.com` | Quality engineer | NC-00013, which needs a decision |
| `manager@example.com` | Quality manager | NC-00011, which this person decided and so cannot approve |
| `manager2@example.com` | Quality manager | NC-00011 again, and here it can be approved |
| `admin@example.com` | Administrator | Accounts and audit log |

The company, people and parts are made up. The pages are in Turkish if the browser is, and can be switched at the top. For sample data with Turkish texts, put `DEMO_LANGUAGE=tr` before the command of the first start.

Türkçe: Sayfaların tamamı Türkçe de kullanılabilir. Uygulama hiçbir fabrikada kullanılmadı; şirket, kişiler ve parçalar kurmacadır.

To delete everything again:

```sh
docker compose -f compose.yaml -f compose.demo.yaml down --volumes
```

## Install it for real use

Read [Before you use it with real data](SECURITY.md#before-you-use-it-with-real-data) first. Then:

```sh
echo "DATABASE_PASSWORD=choose-a-long-one" > .env
docker compose up --build --wait
docker compose logs app        # shows the first account and its temporary password
```

| Setting in `.env` | Meaning | Default |
|---|---|---|
| `DATABASE_PASSWORD` | Read only when the database is created | `local-only` |
| `QUALITY_TIME_ZONE` | Time zone of the factory. All dates and times are shown in it | `Europe/Rome` |
| `QUALITY_FIRST_ADMIN_EMAIL` | The first account | `admin@example.com` |
| `QUALITY_FIRST_ADMIN_PASSWORD` | Its temporary password | generated |
| `APP_PORT` | Port on this computer | `8080` |
| `SERVER_FORWARD_HEADERS_STRATEGY` | `native` behind a reverse proxy | `none` |

### Backup

```sh
docker compose exec database pg_dump -U quality -Fc -f /tmp/quality.dump quality
docker compose cp database:/tmp/quality.dump quality.dump
```

To restore it:

```sh
docker compose cp quality.dump database:/tmp/quality.dump
docker compose stop app
docker compose exec database pg_restore -U quality -d quality --clean --if-exists --exit-on-error /tmp/quality.dump
docker compose start app
```

## How it is built

| | |
|---|---|
| Backend | Java 21, Spring Boot 4, Spring Security, Spring Data JPA, Flyway |
| Database | PostgreSQL 18 |
| Frontend | React 19, TypeScript, TanStack Query, Tailwind CSS |
| Tests | JUnit, Testcontainers, Vitest, Playwright, axe |

One application serves the pages and the API, and one database holds everything. Inside, the code is split into modules whose borders are tested.

The parts that took the most thought:

- **Two people at the same moment.** A lot cannot be released while somebody reports a defect on it. The row of the lot is locked first, and tests send both requests at once. [Why a lock here and versions elsewhere](docs/decisions/0005-lock-the-lot.md)
- **Two people measuring the same part.** If both change the same value, neither is overwritten: the second person sees both and chooses. A draft remembers the value it started from, so this also works after leaving the page. [How values are put together](docs/architecture.md#pages)
- **All or nothing.** A failed inspection changes four tables. A test makes the last step fail and checks that nothing remains.
- **Rights that end at once.** Closing an account or changing a role counts from the next request. [Why there are no JWTs](docs/decisions/0004-sessions-in-the-database.md)
- **Rules that hold without the application.** Self-approval and changes to finished records are also refused by the database. [Why twice](docs/decisions/0003-rules-in-the-database.md)

Read more: [architecture and database diagram](docs/architecture.md), [decisions](docs/decisions/README.md), [security](SECURITY.md), [API description](docs/openapi.json) (OpenAPI 3.1).

## Tests

CI runs all of them for every change:

| | |
|---|---|
| Unit tests | The rules without a database, and the logic of the pages |
| Integration tests | HTTP requests to the running application on a real PostgreSQL, including every endpoint with every role and requests at the same time |
| Browser tests | The main workflows with several people, and every page on desktop, tablet and phone, in light and dark colours, with an accessibility check |
| Installation | Starts the Docker images as described above, makes a backup and restores it |
| Libraries | Known vulnerabilities of all Java and npm packages |

[CONTRIBUTING.md](CONTRIBUTING.md) explains how to run them.

## Development approach

This project was developed using an AI-assisted software engineering workflow.

AI tools were used to support implementation, debugging, testing, code review, and documentation. Project requirements, development priorities, and design decisions were guided by the project owner.

The project includes application-specific business logic, automated tests, architectural decisions, and documented limitations.

## Limits

- One company and one site per installation. The pages are in English and Turkish; what people type stays in the language they typed it in.
- No attachments, no e-mail notifications, no measuring devices, no connection to other systems.
- A lot is released or rejected as a whole.
- Automatic accessibility checks find only part of all problems. No one has tested the pages with a screen reader.

## License

[MIT](LICENSE)
