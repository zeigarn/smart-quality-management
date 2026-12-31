# 5. Lock the lot, and count versions for the rest

**Decision.** Everything that can change whether a lot may be released first locks the row of the lot (`select … for update`): measuring, starting and completing an inspection, reporting and closing a nonconformity, releasing and rejecting. Every other change sends the version it was based on, and is refused with status 409 if the record has changed since.

**Why.** These are two different problems.

*Release* reads several tables (inspections, nonconformities) and then changes the lot. If someone reports a defect between the reading and the writing, no row that both of them change shows the conflict, and a defective lot leaves the factory. With the lock, one of them waits and then sees what the other did.

*Editing* the same record is a different case. A person may look at a page for ten minutes, and a database lock cannot last that long. The version tells them that somebody else was faster, so nobody overwrites a decision they have never seen.

The alternative for the first problem is the isolation level `SERIALIZABLE`. PostgreSQL then finds such conflicts itself, but any transaction can fail and has to be repeated. One lock that is always taken first is easier to explain and to test.

**Cost.** Work on the same lot runs one after the other. It takes milliseconds, and people rarely work on the same lot. Whoever adds a rule about release has to take the lock too. The tests in `InspectionIT` and `NonconformityIT` send such requests at the same time.
