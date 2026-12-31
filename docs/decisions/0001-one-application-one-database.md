# 1. One application, one database

**Decision.** One Spring Boot application and one PostgreSQL database. Inside the application, the code is split into modules, with one Java package each.

**Why.** A small manufacturer has a few dozen users and nobody who runs servers. This starts with one command and is backed up with one. The important rules also reach across several parts: a failed inspection saves the result, creates a nonconformity, puts the lot on hold and writes the audit log. With one database, a single transaction saves all of it or nothing. Separate services would need messages, retries and a way to repair half-finished work.

A package alone does not keep modules apart, so a test ([`ModuleTest`](../../backend/src/test/java/com/demirkaan/quality/ModuleTest.java), with Spring Modulith) fails when a module uses the inside of another one or when two modules depend on each other.

**Cost.** The parts cannot be deployed or scaled separately, and an error that stops the application stops all of it.
