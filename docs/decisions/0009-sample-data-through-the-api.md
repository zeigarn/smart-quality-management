# 9. Sample data goes through the API

**Decision.** The sample data is made by a script that signs in and sends the same requests as the pages. It is not an SQL file.

**Why.** An SQL file can describe states that the application would never allow, and it is outdated after every change to the schema. The script obeys every rule, or it fails. It is also an end-to-end check, because CI runs it.

**Cost.** All records are created at the moment the script runs. A lot can have an older production date, but its history cannot be older.
