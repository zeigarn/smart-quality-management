# 3. Rules that must always hold are also in the database

**Decision.** Numbered SQL files (Flyway) define the schema. Rules that must never be broken are written there as constraints and triggers, in addition to the check in Java that gives the user a readable message.

**Why.** A check in Java looks first and writes afterwards. Two requests at the same moment can both look before either one writes. A unique index cannot be passed that way. Examples:

- A lot has at most one inspection in progress, and a product has at most one released plan (partial unique indexes).
- The plan of an inspection belongs to the product of the lot (foreign keys over two columns).
- Whoever decided "use as is" is not the one who approved it (check constraint).
- The parts that were scrapped or returned are never more than the lot has (a trigger that locks the lot).
- Released plans, finished inspections, closed nonconformities and the audit log do not change (triggers).

Hibernate never changes the schema. At start-up it only checks that the classes match the tables.

**Cost.** Some rules exist twice and have to be changed twice. Triggers are easy to overlook, so the tests try to change finished records with plain SQL. They also do not stop somebody who owns the database, see [SECURITY.md](../../SECURITY.md).
