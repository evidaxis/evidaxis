# One card template and content-based indexability (2026-12-16)

> status: PRODUCT DECISION 2026-12-16, pending acceptance before implementation.
> Class: product and publication policy. No change to measurements or methodology.
> Relates to: CARD-TEMPLATE-READING-2026-12-16.md and HEADLINE-CANARY-READING-2026-12-16.md.

## Decision and scope

Use one presentation for existing and future cards outside the headline
experiment. First move the available A cards to the existing B template.
Then apply the separately reviewed B2 design to the same scope. A visitor
can see dated measurements on the first visit, download the values and cite
the record. One implementation keeps the visible answer and exports together.
Both experiments returned **no answer**. No traffic gain is assumed.

At the 2026-12-12 snapshot the archive has 3,578 available A cards and
3,639 B cards. The remaining 48 stay protected, including the one absent
from the latest snapshot. These counts describe the archive on that date.
Keep the original assignment function for analysis and preserve the history,
issued URLs, machine records and prior observations of every system.

## What changes on adoption

Extend `GROWTH-POLICY-AMENDMENT-2026-09-23-content-indexability.md` to the
available A cards **when their full B presentation ships**. The wait for four
weekly observations ends for those cards at that point. Keep the present rule
until acceptance and rollout. The history measure itself remains unchanged.

- Require at least two distinct usable primary measurements or series of the
  system on the page, each with its own source and observation date. Missing
  states cannot supply a value. A measured zero is a value.
- In a real niche, the answer must show a measured value of this system with
  a valid comparator for that measure, a finite niche median and `n > 0`.
- For systems without a niche, adopt the exception recorded in
  `TEMPLATE-B-CHANGE-2026-09-25-scale-guard-unassigned.md`. Keep the two
  measurements and set `answer_comparison=null`. Show no median, distribution
  or percentile of the unassigned bucket. Commit activity and stars can
  qualify a card on its first observation.

One decision drives HTML, robots, canonical, machine export, sitemap and the
build audit. A qualifying card gets `index,follow`, its own canonical and XML
membership. For insufficient measurements keep the URL and machine record,
give the reason, use `noindex,follow` and omit the URL from sitemaps. Preserve
the dated historical state when a current observation is missing. Source
corruption stops the candidate and leaves the last good version in service.

## What stays protected

This policy supersedes the planned automatic join after the headline verdict
in `FOUNDATION-RETROFIT-CARDS-PREREG-2026-09-23.md`. Neither the calendar nor
either reading releases any of the 24 pairs. Keep the 48 IDs in
`web/src/data/canary-assignment.json` outside both migrations. Preserve
treatment content, control titles and isolation, history checks, all versioned
control hashes and the shell checks in `web/scripts/check-dist.mjs`.
Any change requires a separate accepted contract and coordinated checks.

## Release and rollback

Retain the A byte check through the pre-migration build. Only the documented
conversion of unprotected A cards ends their byte freeze. Compare all 48
protected HTML files and 48 JSON twins byte for byte on identical inputs,
including effects of shared layout, styling, analytics and structured data.
Any drift blocks release. Never refresh a baseline to pass the check.

Run a local one-card pilot, verify the entire type and rehearse rollback
before release. Ship the passing type together without a new holdout.
Record the actual production boundary and keep pre-change observations
separate for T+90 around 2026-12-23.

Keep the one-hour rollback rule for build or `check-dist` failure, protected
byte changes, B-specific SEO audit findings, 5xx responses, manual action,
loss of events or a repeated content defect in a stratified sample of at
least 30 cards. An empty card or another system's values recurring in that
sample also restores `noindex` to the affected cohort until fixed. Traffic
loss alone triggers neither rollback nor removal from the index.

- [ ] Sign (date + signature note) ______
