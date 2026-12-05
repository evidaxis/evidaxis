# Project accounts addendum: the live organization `ace-step` is a known account (2026-12-05)

> status: DECIDED 2026-12-05; takes effect with the commit that adds `ace-step` to `etl/project_accounts.json`.
> Relates to: PROJECT-ACCOUNTS-2026-10-05.md; ERRATUM-2026-11-09-person-free-classifier.md (rule c).

## Question
The owner refresh of 2026-12-05 recorded that repository 974040574 (stored key `ace-step/ACE-Step`,
entity `e_ZQ2MJNFAEZS`, name `ACE-Step`) moved from the organization `ace-step` to the organization
`ACE-Music`. Rule c treats every former owner as personal unless it is currently known as a public
organization or project account. No other registry row is owned by `ace-step`, so the classifier
made it a personal handle. The name `ACE-Step` equals that handle, so the site rendered the system as
`System e_ZQ2MJNFAEZS`. This changed the dated badge `badge/e_ZQ2MJNFAEZS/2026-w38.svg`, which must
stay byte-identical, and the 2026-12-05 deployment stopped. Is `ace-step` a person or an organization?

## Evidence
Observed on 2026-12-05 through the GitHub organizations and repositories API:
- Repository 974040574 resolves to `ACE-Music/ACE-Step`. Its owner is account 209436471, type
  Organization, created 2025-04-28, the same day as the repository. This is the former `ace-step`
  organization under its new name: a GitHub rename keeps the account id.
- The login `ace-step` is now held by a different account, 364701651, type Organization, created
  2026-12-04, with no public repositories.
- The owner cache before the refresh stored the repository as Organization-owned under `ace-step`.

## Decision
Neither account that has held the login `ace-step` is a natural person. It is listed in
`etl/project_accounts.json` so that the exemption of rule c applies. The entry carries
`"github_owner_type": "Organization"`, the former owner's id 209436471, its new name, and the current
holder of the login. These fields mark that it is not a User project account. The loaders change
nothing in `etl/owner_types.json` for it, because they only rewrite User rows. The fail-closed
evidence rule for User accounts in PROJECT-ACCOUNTS-2026-10-05.md is unchanged. Rule c itself is
unchanged: historical owner types are still neither inferred nor stored by code.

## Effect
The site publishes `ACE-Step` under its name again. The w38 dated badge keeps its stored hash.
The Hugging Face upload of 2026-12-05 went out at 05:04 UTC with the name masked. It is not
rewritten: the masked form is the more private projection, and existing uploads are not rewritten
by a publication change (OWNER-TRANSFER-2026-10-03.md). Zenodo staging stays strict by default.

## Authorization
`etl/` is frozen. The maintainer authorized this single edit of `etl/project_accounts.json` on
2026-12-05. It does not authorize changes to collectors, seeds, identity mappings or archived bytes.

## Review
The login changed hands on 2026-12-04, so the exemption rests on both holders being organizations.
`tests/test_project_accounts.py` fails if any registry row under the login is User-owned. If the
login passes to a User account, the entry is removed in the next snapshot and the name returns to
the mask. The same commit replaces the stored hash of `badge/e_ZQ2MJNFAEZS/2026-w38.svg` in
`web/scripts/dated-badge-hashes.json` and names this record; `badge-dist` keeps checking every other
dated badge. Without the new hash the masked build cannot deploy. The entry is re-checked at each
quarterly deposit.

## Known limits
Both classifiers key the exemption on the login only, as for every project account. The owner cache
stores repository ids, not owner account ids, so code cannot compare the account ids today. The test
above covers rows in the registry; a change of the login holder outside the registry is found only
at the quarterly re-check. Binding the exemption to the account id needs a collector change and is
outside this fix. The fixture hygiene test derives handles without the accounts map, so it still
lists this login. The frozen fixture of 2026-10-17 is unaffected; a regenerated fixture would need
that test aligned.

## Recurrence
Any organization-to-organization transfer where the system name equals the former organization's
login repeats this failure. The weekday rehearsals of 2026-12-02 and 2026-12-04 already stopped on
the same badge, three days before the release.
