# Smart Quality Management

[![CI](https://github.com/zeigarn/smart-quality-management/actions/workflows/ci.yml/badge.svg)](https://github.com/zeigarn/smart-quality-management/actions/workflows/ci.yml)

Quality control for small manufacturers: inspect a lot, record the measurements, decide what happens to defective parts, and make sure the cause is fixed.

**Status: early development.** The application starts, connects to its database and reports its health. There are no quality features yet.

| Next | |
|---|---|
| 1. Accounts | Sign-in, roles, user management, audit log |
| 2. Inspection plans | Products, defect types, plans with versions |
| 3. Inspections | Lots, measurements, pass or fail |
| 4. Nonconformities | Decision, approval, release of the lot |
| 5. Corrective actions | Root cause, tasks, check of the result, overview |

## Run it

You need [Docker](https://docs.docker.com/get-started/get-docker/).

```sh
docker compose up --build --wait
```

Then open <http://localhost:8080>. The data stays in a Docker volume when you stop the application with `docker compose down`.

Before you store real data, set your own database password: write `DATABASE_PASSWORD=…` into a file named `.env`. Do this before the first start, because PostgreSQL reads the password only when it creates the database.

## Work on it

You need JDK 21, Node.js 24 and Docker.

```sh
cd backend && ./mvnw spring-boot:test-run    # application and a temporary database
cd frontend && npm install && npm run dev    # pages with live reload, on http://localhost:5173
```

| Check | Command |
|---|---|
| Backend: format, unit tests, integration tests | `cd backend && ./mvnw verify` |
| Fix the Java format | `cd backend && ./mvnw spotless:apply` |
| Frontend: lint, tests, types and build | `cd frontend && npm run lint && npm test && npm run build` |

The integration tests start PostgreSQL in a container. Without Docker, create an empty PostgreSQL 18 database and set `TEST_DATABASE=external`, `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME` and `SPRING_DATASOURCE_PASSWORD`.

## How it is built

```mermaid
flowchart LR
  B[Browser<br/>React, TypeScript] -->|same address| A[One application<br/>Java 21, Spring Boot]
  A --> P[(PostgreSQL 18)]
```

One application serves both the pages and the API, and one database holds everything. [docs/decisions.md](docs/decisions.md) explains why.

```
backend/     Java application; database migrations in src/main/resources/db/migration
frontend/    React pages
docs/        Decisions
Dockerfile   Builds the pages and the application into one image
compose.yaml Application and database for one machine
```

## License

[MIT](LICENSE)
