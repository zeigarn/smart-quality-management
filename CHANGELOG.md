# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.2.1] - 2027-01-01

One detail of the ruler. The database stays as it is.

### Changed

- The number of a sample slides along the ruler together with its needle. Before, it jumped to its new place.

## [1.2.0] - 2026-12-31

The pages in Turkish, the look of a measuring instrument, and corrections after an outside review. The database is updated at the first start.

### Added

- The pages in Turkish beside English, with comma numbers and Turkish dates. The browser's language decides until somebody chooses another one. Number fields accept a comma and a point in both languages.
- Sample data with Turkish texts, for `DEMO_LANGUAGE=tr`.

### Changed

- A new look, the face of a measuring instrument: measured values are large figures, and one ruler for each characteristic shows all samples between their limits, with the zones outside hatched. Before, each value had a gauge of its own.
- The sections are in a line at the top of the page instead of a bar at the side. On a phone they stay at the bottom.
- The bar of an inspection shows each value as a line, and those outside the limits in red.
- The typeface is Saira.
- Nothing is chosen beforehand in a form: the product of a new lot, the severity of a defect and the decision about parts have to be chosen. All that is missing is named at once.
- A released lot shows the defects that were approved for use as is, and so does the panel in which it is released.
- A lot with an unfinished inspection offers to continue it. On a phone its next step stands at the top.
- If a lot has fewer parts than its plan has samples, every part is measured. Before, the inspection asked for more parts than there were.
- The number of parts affected cannot be smaller than the number of samples that failed.
- The pages use the time zone of the factory for all dates and times, not that of the computer in front of them. In the API, `GET /api/me` names it.
- The report by month says when it shows only the last months of a long period.

### Fixed

- A measured value keeps the decimals it was typed with, also in the audit log, so 20.00 no longer becomes 20. In the API, measurements have `decimals`.
- Saving a value that cannot be read, such as "19.9920.00", removed the value that was saved before. Now the saved value stays, and the page says what was not saved.
- The Enter key selects the value of the next field, so typing replaces it.
- On a phone or with a large zoom, the bar of an inspection no longer covers the field in use, and messages no longer cover the buttons.
- A long word in a history no longer runs over the edge.

## [1.1.0] - 2026-12-31

A new look and a report by month. The database stays as it is.

### Added

- Reports: inspected lots by month of production, and how many of them an inspection rejected. In the API, `GET /api/reports/months`.
- A value outside its limits says by how much, for example "0.011 mm over the limit".
- The first page names the lots and nonconformities behind each number.
- The sample data covers half a year.

### Changed

- A new look: a larger gauge with the limits written on it, the decision as the main thing on the page of a nonconformity, colours by urgency on the first page, plain status labels, a side bar with its own ground, smaller corners and a new sign for the application.
- Reports show the last six months at first, not three.
- The history of a nonconformity leaves out texts that already stand on the page.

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

[1.2.1]: https://github.com/zeigarn/smart-quality-management/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/zeigarn/smart-quality-management/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/zeigarn/smart-quality-management/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/zeigarn/smart-quality-management/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/zeigarn/smart-quality-management/releases/tag/v1.0.0
