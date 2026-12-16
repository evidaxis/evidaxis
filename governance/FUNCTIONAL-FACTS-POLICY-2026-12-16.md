# Functional facts for comparisons and alternatives (2026-12-16)

> status: OWNER DECISION 2026-12-16, site plan §8 question 3, recorded in §11.
> Class: product and publication policy. No change to measurements or methodology.
> Relates to: CONSTITUTION.md, RIGHTS-BASIS.md and COMPARISON-ADMISSION-2026-12-16.md.

## Decision

Evidaxis may describe what a system does, how to run it, which license it
declares and what a user can carry over when switching systems. Describe
portability in terms of documented interfaces, formats and versions. Write
each fact in Evidaxis's own words.

## Evidence for each fact

Attach the entity ID, a specific source and the date of verification to
**each fact**. Cite the relevant section of the project's documentation,
its declared SPDX license identifier or the supporting repository file
and revision. Keep references person-free. Use `gh:<repo_id>` and a
relative file path where a repository address would identify a person.
Omit any claim that cannot be checked against its cited source.

Record the SPDX identifier as a fact about the source. If the evidence
does not establish a license, say so explicitly and cite what was checked.
Never infer permission to reuse upstream material from that identifier.
Under `RIGHTS-BASIS.md`, do not copy README text, repository descriptions,
source code, model cards or reconstructed abstracts into pages or exports.
Evidaxis facts and metadata remain CC0. Authored prose remains CC BY 4.0.

Apply the positive-only rule throughout. Describe supported uses and the
limits of the evidence. Never turn missing evidence into a claim that a
system lacks a capability. Publish no negative verdict, ranking of losers,
recommendation of a winner, investment advice or public prediction.

Omit benchmark claims, including speed, VRAM use and cost, unless a dated,
reproducible source specifies the software version, hardware, model, input
and workload. Compare results only under matching conditions. This decision
does not establish a benchmarking programme.

## What counts as a replacement

For the first release, resolve the original system against the full current
registry and official sources before applying the 10,000 GitHub star minimum.
Require at least 30 monthly Google US searches for `{name} alternatives`
using the current monthly volume (`now`). Document the reason for switching
and the exact function to be replaced.

Require at least three verified substitutes for that task and role. A shared
tag, a common niche or an integration that only complements the original
cannot qualify a substitute. For each one, document how to use it, license
status, measured activity, compatibility and what transfers. Keep the
original system in view. Group substitutes by reason for switching and role,
then list them alphabetically within each group.

## Record and corrections

Keep functional evidence in a separate dated, append-only layer outside
`etl/`. Preserve the sources and verification dates in
`comparison-evidence.json` and `replacement-evidence.json`.
Keep verification dates separate from historical observation dates.
Add corrections as dated errata and keep earlier evidence, snapshots and
manifests intact.
Functional facts do not enter the axes, scores or Rising criteria.

- [ ] Sign (date + signature note) ______
