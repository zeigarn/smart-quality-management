# Architecture

## Overview

```mermaid
flowchart LR
  B["Browser<br/>React, TypeScript"] -->|"HTTPS, one address"| X["Reverse proxy<br/>only outside one computer"]
  X --> A["Application<br/>Java 21, Spring Boot"]
  A -->|JDBC| P[("PostgreSQL 18")]
```

One application serves the pages and the API. There is no cache, queue or other service to run. The [decision records](decisions/README.md) explain why.

## Modules

```mermaid
flowchart TD
  reporting
  inspection --> nonconformity
  inspection --> lot
  inspection --> catalog
  nonconformity --> correctiveaction
  nonconformity --> lot
  nonconformity --> catalog
  correctiveaction --> identity
```

| Package | Contains |
|---|---|
| `identity` | Accounts, passwords, sessions, roles |
| `catalog` | Products, defect types, inspection plans |
| `lot` | Lots and their status |
| `inspection` | Inspections, measurements, release and rejection of a lot |
| `nonconformity` | Defects, decisions, approval |
| `correctiveaction` | Cause, tasks, verification |
| `reporting` | Counts for the first page and the reports. Reads tables of the other modules and never writes |
| `audit` | The audit log. Every module that changes something writes to it |
| `shared` | Roles, errors, paging, clock |

A module offers its public classes, for example `Lots` or `Nonconformities`. Everything else is package-private. `ModuleTest` fails when a dependency goes around that or forms a circle.

`release` is in `inspection` and not in `lot`, because the decision needs inspections and nonconformities. In `lot` it would make the modules depend on each other in a circle.

## Database

```mermaid
erDiagram
  product ||--o{ inspection_plan : "has revisions"
  inspection_plan ||--|{ characteristic : contains
  product ||--o{ lot : "is made in"
  lot ||--o{ inspection : "is checked by"
  inspection_plan ||--o{ inspection : "gives the limits"
  inspection ||--o{ measurement : records
  characteristic ||--o{ measurement : "is measured in"
  lot ||--o{ nonconformity : has
  inspection |o--o| nonconformity : finds
  defect_type ||--o{ nonconformity : classifies
  corrective_action |o--o{ nonconformity : "removes the cause of"
  corrective_action ||--o{ action_task : consists
  app_user ||--o{ action_task : "is assigned"
  app_user ||--o{ audit_event : causes

  lot {
    uuid id PK
    text lot_number UK
    text status "PENDING, ON_HOLD, RELEASED, REJECTED"
    int version
  }
  inspection_plan {
    uuid id PK
    int revision "unique per product"
    text status "DRAFT, RELEASED, RETIRED"
    int version
  }
  characteristic {
    text kind "NUMERIC, ATTRIBUTE"
    numeric lower_limit
    numeric upper_limit
    int sample_size
  }
  inspection {
    text status "IN_PROGRESS, COMPLETED, CANCELLED"
    text result "ACCEPTED, REJECTED"
    int parts_available "at the start"
    int version
  }
  measurement {
    int sample_no PK
    numeric numeric_value
    smallint decimals "as measured"
    boolean attribute_ok
    boolean conforming
  }
  nonconformity {
    bigint number UK
    text status
    text disposition
    int quantity_affected
    int quantity_removed "in total not more than the lot"
    uuid decided_by FK
    uuid approved_by FK "not decided_by"
    int version
  }
  corrective_action {
    bigint number UK
    text status
    uuid owner_id FK
    uuid verified_by FK "not owner_id"
    int version
  }
  app_user {
    text email UK "any case"
    text role
    boolean active
    int session_epoch
    int version
  }
  audit_event {
    timestamptz occurred_at
    text action
    uuid entity_id
    jsonb details
  }
```

The diagram leaves out most columns that say who did something and when, and the tables of Spring Session. The [migrations](../backend/src/main/resources/db/migration) are complete.

Limits and measurements are `numeric`, not floating point. So 20.02 is exactly the limit and not a little more. How many decimals a value was measured with is stored next to it, because 20.00 and 20 are the same number for the database and for JSON.

## What happens when an inspection fails

```mermaid
sequenceDiagram
  participant P as Page
  participant I as InspectionService
  participant D as PostgreSQL
  P->>I: complete (version, description of the defect)
  I->>D: begin
  I->>D: select lot for update
  I->>D: read inspection, plan and measurements
  Note over I: version unchanged? every sample measured?
  I->>D: result REJECTED
  I->>D: new nonconformity
  I->>D: lot ON_HOLD
  I->>D: three entries in the audit log
  I->>D: commit
  I-->>P: 200
```

If any step fails, none of it is saved. `AtomicityIT` makes the last step fail and checks that nothing remains.

## Requests at the same time

| Situation | What decides | Answer to the second one |
|---|---|---|
| Release, while someone reports a defect | Lock on the lot | Release is refused, or the released lot goes back on hold |
| Two people start an inspection of one lot | Lock on the lot, then a unique index | 409 |
| Two managers approve the same decision | Version | 409, "someone else changed this record" |
| A value is saved while the inspection is completed | Version, then a trigger that waits | 409 |
| Two people save measurements one right after the other | Each answer is read before the lock on the lot ends | 409, because the first one never gets the version of the second |
| A record is read while someone changes it | One snapshot for all queries (`REPEATABLE READ`) | The state before or after, never a mixture |
| Two decisions remove parts of the same lot | Lock on the lot, then a trigger that adds up the parts | 409, with the question how many parts are the same |
| The last two tasks are completed together | Lock on the corrective action | Both are saved, and the action moves on once |
| Two administrators remove each other's role | Lock on the administrators | 409, because one has to remain |

Each row has a test that sends the requests at the same time, or stops one of them at the worst moment. As a check of the tests, the locks, the version and the index were removed one after the other, and each time at least one test failed.

## Errors

Every error is a problem document ([RFC 9457](https://www.rfc-editor.org/rfc/rfc9457)) with a `code` for programs, a `detail` for people, and for invalid input a list of fields:

```json
{ "status": 409, "code": "stale", "detail": "Someone else changed this record. …" }
```

If the database is missing, a request fails after 5 seconds. The default of the connection pool is 30, and in a trial every request hung for that long.

## Speed

Measured once on a laptop, not in production: with 4,000 lots, 200,000 measurements and 555 nonconformities, each list, detail page and report answered in 4 to 15 ms (median) and always under 20 ms. So there is no cache, and no index that these queries did not need.

## Pages

React with TanStack Query for data from the server, React Router, and Tailwind CSS. There is no component library and no form library. [`src/ui`](../frontend/src/ui) has the few parts that every page uses.

The look is the face of a measuring instrument. The page is the grey case. What somebody operates, a characteristic to measure or a decision to take, lies on a light face plate; lists lie open on the case. A measured value is the largest thing on its page. Below the values of a characteristic is one ruler for all its samples: the limits are written on it, the zones outside them are hatched, and each sample has its needle, so a drift is seen before a value is outside. There is ink and one red, and the red means outside the limits, rejected or waiting for a decision. Every state also has a sign of its own shape and a word, so nothing depends on colour. All colours are in [`styles.css`](../frontend/src/styles.css), each with a light and a dark value. On a phone, the three most used sections are in a bar at the bottom, and tables become lists.

Three rules protect what a person has typed:

- A form keeps the version of the record it was opened with. If someone else has changed the record, saving is refused, and the form offers to load the new values.
- Two people can measure the same lot. If the other one has saved first, saving is refused until their values are loaded. Each unsaved value is kept with the saved value it started from and its version, also in the draft that survives leaving the page. So a three-way merge is possible: a field that only one of them has changed gets that value, and for a field that both have changed the page shows both values and waits for a decision. See [`draft.ts`](../frontend/src/pages/draft.ts).
- When a session ends, the sign-in form opens above the page, so nothing on it is lost.

All words are in [`src/language`](../frontend/src/language), in English and Turkish. The server speaks only English; its sentences are translated where they are shown, and an unknown one stays English.

The pages hide what a role cannot do. That is only a convenience: the server checks every request itself.
