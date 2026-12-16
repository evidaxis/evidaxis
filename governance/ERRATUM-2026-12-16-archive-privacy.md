# Archive privacy correction, 2026-12-16

## Published exposure

The production reference build through 2026-12-12 exposed six personal
account logins as components of their own hyphenated repository names.
The system name, slug and repository label repeated each affected login.
Of 79,788 entity rows in 28 snapshots, 66 contained this disclosure.

The audit covered 452,731 HTML, CSV, JSON, Atom and SVG files, their paths
and the remaining text assets. It compared case-insensitive tokens, including
contiguous hyphenated components and decoded forms, with 2,980 distinct
identifiers from the raw User registry, the durable floor and the publication
classifier. The audit checked matches against the ownership of the system.

| Published format | Files with disclosures | Occurrences |
|---|---:|---:|
| HTML | 98 | 321 |
| CSV | 13 | 72 |
| JSON | 22 | 298 |
| Atom | 2 | 44 |
| SVG | 210 | 420 |
| TXT | 1 | 6 |
| Total | 346 | 1,161 |

All confirmed CSV occurrences were in cohort names. The audit found no
personal tokens in published dependency fields. Changing an owner classification
did reproduce a gap in the inspection of package labels and source links.
The audit excluded approved project accounts, ordinary template vocabulary,
short and numeric collisions, 291 compound matches unrelated to the owner
and 36 occurrences within a canonical organization address.

## Correction under invariant 1

The website checks compound identity fields against the system's own personal
owners. It replaces affected names and slugs with neutral identifiers and
withholds identifying repository labels. The general prose and canonical
organization rules in the [dependency scope erratum](ERRATUM-2026-11-09-person-free-dependency-scope.md)
remain in effect.

The release ledger retains only snapshot and entity IDs. It carries forward
195 existing neutral names and adds the 66 corrections. The weekly producer
records new masks with the snapshot. Replay derives candidate masks after
loading its data and registry. A later transfer cannot restore an earlier
name in the cohort export, historical reading or dated badge. The publication
checks reject missing corrections and verify both name positions and the
remaining SVG bytes against the published templates and original hash pins.

Daily package labels and source links share one privacy decision across cards,
values CSV, history CSV and feeds. The CSV guard parses quoted cells and checks
raw and decoded dependency components. Masking preserves the captured count.

Signal identity excludes titles and summaries. An availability event retains
its axis as part of its identity. A digest-only correspondence preserves all
16,831 existing signal addresses across name corrections. JSON, Atom and
signal pages use the same event IDs.

## Verification and release status

Targeted rendering of the 346 affected outputs found zero remaining occurrences
of the six logins. Across all 79,421 dated badges, 79,355 matched the published
bytes and 66 differed only in the two name positions. All 214 original SHA-256
pins matched. The signal routes retained every published ID without duplicates.

The correction changes the website projection only. Captured measurements,
raw snapshots, methodology, classification exceptions and canary assignments
remain unchanged. The counts describe the reference build and local checks.
Production publication and a full rebuilt-site comparison remain pending.
