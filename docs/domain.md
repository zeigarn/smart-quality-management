# Rules and assumptions

## Where the rules come from

They are assumptions of the author, based on general quality management practice: separate the lot, decide, let a second person approve, find the cause. **No manufacturer has used this application, and no quality manager has confirmed these rules.** The application is not certified, and using it does not make a company conform to ISO 9001 or any other standard.

Questions for a real company would be:

- Does every product need a check of the first part, or a sampling table such as ISO 2859? Here the plan has a fixed number of samples per characteristic.
- May an engineer release a lot alone, or does a manager have to agree?
- Is part of a lot ever released while the rest is blocked? Here a lot is released or rejected as a whole.
- Which decisions need the approval of the customer? Here there is only an approval inside the company.
- How are measuring devices and their calibration recorded? Here they are not.

## Words

| Word | Meaning |
|---|---|
| Lot | Parts made together, with one number |
| Inspection plan | What is measured on a product, with limits and the number of samples. Each change is a new revision |
| Inspection | The measurements of one lot against one revision |
| Nonconformity | Something that is not as required, and what was decided about it |
| Disposition | That decision: rework, scrap, return to the supplier, or use as is |
| Corrective action | The work on the cause, so that the defect does not come back |

## Who may do what

| | Operator | Quality engineer | Quality manager | Administrator |
|---|---|---|---|---|
| Record lots, measure, report defects, do tasks | ✓ | ✓ | ✓ | |
| Write inspection plans, products and defect types | | ✓ | ✓ | |
| Release an inspection plan | | | ✓ | |
| Decide about defective parts | | ✓ | ✓ | |
| Cancel a report that was a mistake | | ✓, only the own report | ✓ | |
| Approve "use as is" | | | ✓, but not the own decision | |
| Release or reject a lot | | ✓ | ✓ | |
| Lead corrective actions | | ✓ | ✓ | |
| Verify a corrective action | | ✓, but not as its owner | ✓, but not as its owner | |
| See reports | | ✓ | ✓ | |
| See the audit log | | | ✓ | ✓ |
| Manage accounts | | | | ✓ |

An administrator manages accounts and sees no quality records apart from the audit log. A test sends every request with every role ([`AccessMatrixIT`](../backend/src/test/java/com/demirkaan/quality/AccessMatrixIT.java)).

## A lot

```mermaid
stateDiagram-v2
  [*] --> Pending: recorded
  Pending --> OnHold: nonconformity
  Pending --> Released: release
  OnHold --> Released: release
  OnHold --> Rejected: reject
  Released --> OnHold: defect found later
  Rejected --> [*]
```

The samples of a characteristic are different parts. If a plan asks for five samples and the lot has only two parts left, both of them are measured. This number is fixed when the inspection starts. A lot without any parts left cannot be inspected.

An inspection that finds a value outside its limits rejects the lot. The nonconformity and the hold are part of the same step.

While an inspection is in progress, a typing mistake can be corrected. The first value, its author and every correction go into the audit log. An inspection with a value outside its limits cannot be cancelled, because that would be a way around the decision.

A lot can be **released** when all of this is true:

- No inspection is in progress and no nonconformity is open.
- The last completed inspection accepted the lot. The exception is a rejected inspection whose own nonconformity was closed with an approved "use as is".
- If parts were reworked, the last inspection started after that.
- Some parts are left. If all of them were scrapped or returned, the lot can only be rejected.

An open **corrective action** does not stop the release. It is about the next lots: finding a cause and checking the effect can take weeks, and what happens to the parts of this lot is decided in the nonconformity.

A lot can be **rejected** when nothing is open and a nonconformity was closed with the decision to scrap or return parts.

## A nonconformity

```mermaid
stateDiagram-v2
  state "Decision needed" as Open
  state "Awaiting approval" as Waiting
  state "Being carried out" as Progress
  [*] --> Open: found by an inspection or reported
  Open --> Waiting: use as is
  Open --> Progress: rework, scrap or return
  Waiting --> Progress: approved by someone else
  Waiting --> Open: not approved
  Progress --> Closed: done
  Open --> Cancelled: reported by mistake
```

Only a report by hand can be cancelled. What an inspection measured is a fact and needs a decision.

**Parts affected** says how many parts have this defect. After an inspection these are at least the samples that failed. If samples failed in two characteristics, they can be the same parts, so the larger number counts and not the sum. A part can have two defects, so the numbers of two nonconformities may include the same part, and their sum can be larger than the lot. The report by defect type adds them up in the same way.

**Parts removed** says how many parts left the lot when a scrap or return was carried out. Here each part counts once, and the total can never exceed the lot. If parts of the lot were removed before, the application cannot know whether they are the same ones. So it asks the person who closes the nonconformity how many of its parts were already gone.

## A corrective action

```mermaid
stateDiagram-v2
  state "Finding the cause" as Analysis
  state "Tasks under way" as Progress
  state "To be verified" as Verification
  [*] --> Analysis: opened
  Analysis --> Progress: cause recorded and first task added
  Progress --> Verification: last task completed
  Verification --> Closed: effective
  Verification --> Progress: not effective
```
