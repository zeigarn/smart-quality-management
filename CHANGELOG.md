# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the versions follow [Semantic Versioning](https://semver.org/).

## [1.0.1] - 2026-12-31

Corrections after a technical review. The database is updated at the first start.

### Fixed

- A draft of measurements no longer replaces a value that someone else has saved in the meantime. If two people have changed the same value, both are shown, and the second person chooses.
- The answer to a saved measurement can no longer contain the version of the next person, who saved a moment later. With it, the following save removed their values without a warning.
- An inspection or corrective action is always read as one state, never as a new version with older content or the other way round.
- When someone else finishes an inspection, the values that were typed but not saved are shown and do not disappear.
- Values that are typed while the values of someone else are being loaded are kept.
- After a refused form, the cursor always goes to the first field with a mistake. Sometimes it did not.
- Scrap and return decisions of one lot cannot remove more parts than it has, also when they are carried out at the same moment. A part with two defects counts once.

### Changed

- Closing a scrap or return asks how many of the parts were already gone, if other parts of the lot were removed before. In the API, `POST /api/nonconformities/{id}/close` takes `alreadyRemoved`, and otherwise answers with 409 `parts-already-removed`.
- The first value of every sample is in the audit log, not only its corrections.
- The documentation says what the audit log guarantees and what not, and that an open corrective action does not stop the release of a lot.

## [1.0.0] - 2026-12-31

First release.

### Added

- Accounts with four roles, server-side sessions, temporary passwords and a limit on wrong sign-ins
- Products, defect types and inspection plans with revisions
- Lots, inspections with a live check of every value, and an automatic hold after a failed inspection
- Nonconformities with a decision and an independent approval
- Corrective actions with cause, tasks and an independent verification
- Controlled release and rejection of lots
- Audit log that the application can only add to, and a history on each record
- First page with open work, search and filters on every list, and two reports
- Pages for desktop, tablet and phone, in light and dark colours
- Sample data of a made-up company
- Docker Compose files for normal use and for the sample data

[1.0.1]: https://github.com/zeigarn/smart-quality-management/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/zeigarn/smart-quality-management/releases/tag/v1.0.0
