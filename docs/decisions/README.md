# Architecture decision records

Each record says what was decided, why, and what it costs. A record is not rewritten when a decision changes. A new one replaces it and says so.

| | |
|---|---|
| [0001](0001-one-application-one-database.md) | One application, one database |
| [0002](0002-one-address-for-pages-and-api.md) | The pages and the API share one address |
| [0003](0003-rules-in-the-database.md) | Rules that must always hold are also in the database |
| [0004](0004-sessions-in-the-database.md) | Sessions in the database instead of signed tokens |
| [0005](0005-lock-the-lot.md) | Lock the lot, and count versions for the rest |
| [0006](0006-objects-to-write-sql-to-read.md) | Objects to write, SQL to read |
| [0007](0007-tests-on-a-real-postgresql.md) | Tests on a real PostgreSQL |
| [0008](0008-api-description-from-the-code.md) | The API description comes from the code |
| [0009](0009-sample-data-through-the-api.md) | Sample data goes through the API |
