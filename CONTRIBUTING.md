# Contributing

## Set up

You need JDK 21, Node.js 24 and Docker.

```sh
cd backend && ./mvnw spring-boot:test-run    # the application with a temporary database
cd frontend && npm install && npm run dev    # the pages with live reload, on http://localhost:5173
```

The password of the first administrator (`admin@example.com`) is in the output of the first command. For sample data, set `QUALITY_FIRST_ADMIN_PASSWORD=first-demo-password` before the start, and then run `node demo/load.mjs`.

## Check a change

| What | Command |
|---|---|
| Java: format, unit tests, integration tests | `cd backend && ./mvnw verify` |
| Correct the Java format | `cd backend && ./mvnw spotless:apply` |
| Pages: lint, unit tests, types and build | `cd frontend && npm run lint && npm test && npm run build` |
| Correct the format of the pages | `cd frontend && npm run format` |
| Browser tests | see below |

The integration tests start PostgreSQL in a container. Without Docker, create an empty PostgreSQL 18 database and set `TEST_DATABASE=external`, `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME` and `SPRING_DATASOURCE_PASSWORD`.

The browser tests need the complete system with sample data. They add records, so use a system you can throw away:

```sh
docker compose -f compose.yaml -f compose.demo.yaml up --build -d
cd frontend && npx playwright install chromium && npm run e2e
```

`BROWSER_CHANNEL=msedge` or `chrome` uses an installed browser instead. `SCREENSHOTS=some/folder` saves a picture of every page.

## If you change

- **the API:** run `UPDATE_CONTRACT=true ./mvnw verify` in `backend`, then `npm run api` in `frontend`, and commit both results. Add a new endpoint to `AccessMatrixIT`.
- **the database:** add a new file in `backend/src/main/resources/db/migration`. Never edit one that has been released.
- **a rule about releasing a lot:** lock the lot first, see [decision 5](docs/decisions/0005-lock-the-lot.md), and add a test with two requests at the same time.
- **a text on a page:** it is in `frontend/src/language/en.tsx` and `tr.tsx`; a missing Turkish one is a type error. A sentence of the server also needs its Turkish one in `server.ts` beside them, a sample text in `demo/turkish.mjs`.
- **something that would surprise the next reader:** write a [decision record](docs/decisions/README.md).

Every change needs a test that fails without it.
