# Project accounts addendum: `openchoreo` and `spec-kitty` are known organizations (2026-12-27)

> status: DECIDED 2026-12-27; takes effect with the commit that adds both entries to `etl/project_accounts.json`.
> Relates to: PROJECT-ACCOUNTS-ADDENDUM-2026-12-05.md (same failure); ERRATUM-2026-11-09-person-free-classifier.md (rule c).

## Question
The owner refresh of 2026-12-19 recorded two organization-to-organization transfers:
- repository 940640976, stored key `openchoreo/openchoreo`, entity `e_AMP13DFZ08V`, now `openriti-platform/openriti`;
- repository 1072945981, stored key `spec-kitty/spec-kitty`, entity `e_9MRY4G46G78`, now `open-kitty/spec-kitty`.

Rule c treats a former owner as personal unless it is currently known as a public organization or
project account. Each system name equals its former owner's login, so from 2026-12-19 the site
rendered both as `System e_…`. Are the two former logins people or organizations?

## Evidence
Observed on 2026-12-27 through the GitHub organizations and repositories API:
- `openchoreo` is account 200887056, type Organization, created 2025-02-26, two days before the
  repository. Its display name is now OpenRiti. The new owner `openriti-platform` is account
  364596753, type Organization, created 2026-12-03. The repository describes itself as
  "OpenRiti (formerly OpenChoreo)".
- `spec-kitty` is account 299193673, type Organization, created 2026-07-02. The new owner
  `open-kitty` is account 369495244, type Organization, created 2026-12-15.
- Both former logins are still held by the same organizations. Neither was released.
- The owner cache of 2026-12-12 stored both repositories as Organization-owned under these logins.

## Decision
Neither login belongs to a natural person. Both are listed in `etl/project_accounts.json` with
`"github_owner_type": "Organization"`, so that the exemption of rule c applies. `transferred_to`
names the new owner of the repository: these are transfers, not account renames. Rule c and the
evidence rule for User accounts are unchanged.

## Archive masks
`web/scripts/archive-name-masks.mjs` had recorded both entities in
`web/src/data/archive-name-masks.json` for all 14 archived snapshots. That list only grows, so the
map alone would leave the archive masked. This change removes these two ids, 28 records in total,
and nothing else. The records corrected no personal name. The frozen manifest
`web/scripts/b1-immutable.sha256` of 2026-12-17 predates the masking.

## Effect
The site publishes both systems under their names again, on current and archived pages. Hugging
Face uploads of 2026-12-19 and 2026-12-26 went out with the names masked. They are not rewritten
(OWNER-TRANSFER-2026-10-03.md). Zenodo staging stays strict by default.

## Authorization
`etl/` is frozen. The maintainer authorized both entries on 2026-12-27, and with them a standing
exception for the same case. The steward may add an entry to `etl/project_accounts.json` without a
new authorization when all of these hold:
- the owner cache stored the repository as Organization-owned before the transfer;
- the GitHub API reports type Organization for the new owner and for the current holder of the former login;
- the same commit adds a dated governance record with this evidence.

In every other case, including any doubt, the name stays masked. The exception does not cover User
accounts, collectors, seeds, identity mappings or archived bytes.

## Test
`tests/test_project_accounts.py` compared two counts, 17 and 28, on the snapshot of 2026-10-03. A
count cannot say whether a new masked name is a person or a moved organization. The test now
compares the masked set with a reviewed list of entity ids, in both directions, on that snapshot
and on the latest one. A new masked entity fails the test by its id. So does a reviewed personal
name that becomes public.

## Known limits
The limits of the 2026-12-05 addendum apply: the exemption is keyed on the login, not the account
id. If either login passes to a User account, its entry is removed and the name returns to the mask.
Entries are re-checked at each quarterly deposit. Any organization transfer where the system name
equals the former login repeats this case. The test then reports it after the weekly snapshot; it
does not hold the release.
