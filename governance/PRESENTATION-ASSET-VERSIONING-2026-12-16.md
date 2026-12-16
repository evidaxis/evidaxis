# Presentation asset versioning (2026-12-16)

Status: proposed contract; implementation and publication are subject to acceptance. No signature.

## Scope and evidence

The 2026-07-03 and 2026-07-04 snapshots share `snapshot_id=f1f2495d518d`. The snapshots contain 131 common systems. For `e_H6PPP8CA9RR`, the recorded star counts are 25,467 and 25,487 respectively. A snapshot identifier alone does not distinguish those observations.

A baseline build of commit `72947785289` contains a mixed presentation at the old values address for that system: the entity row is dated 3 July, while its niche median comes from 4 July. This describes the baseline build, not verified bytes served by the public site. The public address could not be read during this review. The reason is not established, and the published content and any need for an erratum remain open.

## Contract

- Historical snapshot identifiers, claim URNs, snapshot files, dated badges and previously published `b1` CSV and SVG bytes remain unchanged. Correcting a published fact requires a separate dated erratum.
- New presentation identifiers use `{snapshot_date}-{snapshot_id}-b2`. Model keys include snapshot date, system and presentation version. A versioned address identifies one representation and is not reused for another date.
- Earlier observations remain accessible through a full history CSV and their `/snapshots/{date}/snapshot.json`. For systems moving from A to B, individual dated CSV and SVG assets begin at the transition; do not manufacture one pair for every earlier observation.
- Preserve existing feeds and published event identities. New historical links must resolve to existing data. Corrected representations have distinct addresses.
- The existing immutable cache duration applies to new versioned CSV and SVG assets; the badge cache duration is unchanged.

## Candidate and acceptance

The candidate adds dated `b2` assets for template B records with an ambiguous snapshot identifier, preserves a baseline-compatible `b1` generator and separates the relevant date-dependent caches. For the ambiguous identifier, its feed uses the old event identifier for the selected legacy date and a dated identifier for the other date. It does not yet switch ordinary future releases to `b2`; the transition and full-history access for systems moving from A must be completed and verified as part of that change.

`web/scripts/b1-immutable.sha256` lists 210,284 baseline `b1` artifacts. The baseline was taken from `main` at `2630c2d7ccc`, after the 2026-12-16 privacy correction (PR #52) re-masked names in 29,618 published files; it is not the pre-correction build. The baseline build and the manifest must be compared in full, and the candidate build must pass the manifest, feed-link, snapshot, badge and protected-shell checks. Baseline equivalence alone does not establish the bytes that were publicly served. Full build comparison, rehearsal and public-byte verification remain acceptance work. No methodology, scoring threshold or axis changes are authorized by this record.
