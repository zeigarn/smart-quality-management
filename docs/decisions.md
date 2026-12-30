# Decisions

Each entry says what was decided, why, and what it costs.

## One application, one database

A small manufacturer has a few dozen users and nobody who runs servers. One application and one PostgreSQL database start with one command and can be backed up with one command. A rule that touches a lot, its inspection and the audit log can also use a single database transaction, so either all of it is saved or none of it.

The cost: the parts cannot be deployed or scaled separately. The code is split into modules instead, with one Java package each.

## The pages and the API share one address

The built pages are packed into the application. The browser sees one address, so no CORS rules are needed and the session can use a cookie that scripts cannot read. In development, the Vite server passes API requests on to the backend to get the same effect.

The cost: a change to a page needs a new release of the whole application.

## SQL files define the database

Flyway runs numbered SQL files at start-up. The file is the place to see what the database guarantees, and every installation goes through the same steps. A file that has been released is never edited; a change is a new file.

Rules that must always hold are written in the database too. For example, the same e-mail address in another case is refused by a unique index. A check in Java alone would miss it when two requests arrive at the same time.

## Integration tests use a real PostgreSQL

The schema depends on PostgreSQL features such as partial and expression indexes. An in-memory database would not test them. Testcontainers starts the same version that `compose.yaml` uses.

The cost: the tests need Docker or a separate PostgreSQL, and take seconds rather than milliseconds.

## The application gives up on a missing database after 5 seconds

The connection pool waits 30 seconds by default. In a trial with the database taken away, every request hung for that long. With 5 seconds the user sees an error soon, and the application recovers by itself when the database is back.
