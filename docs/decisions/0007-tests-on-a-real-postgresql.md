# 7. Tests on a real PostgreSQL

**Decision.** Integration tests start the application and send HTTP requests to it, on the PostgreSQL version that `compose.yaml` uses (Testcontainers).

**Why.** Much of what these tests are for exists only there: partial indexes, triggers, row locks and what happens when two transactions meet. An in-memory database would test something else.

The tests do not clean up after each other. Each one creates its own records, so they can use the same database.

**Cost.** The tests need Docker or a separate PostgreSQL.
