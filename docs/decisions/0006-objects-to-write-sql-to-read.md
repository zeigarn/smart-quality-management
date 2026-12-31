# 6. Objects to write, SQL to read

**Decision.** Changes load an entity with JPA, call a method such as `nonconformity.approve(…)` and save it. Lists, detail pages and reports use SQL through `JdbcClient` and return records made for that page.

**Why.** A change of status has rules, and they are safest in one class without setters. A list has no rules, but it needs columns from four tables. Loading entities for that produces either many small queries or mappings that exist only for one page.

**Cost.** Two ways to reach the database, and column names in SQL that the compiler does not check. The integration tests run every query.
