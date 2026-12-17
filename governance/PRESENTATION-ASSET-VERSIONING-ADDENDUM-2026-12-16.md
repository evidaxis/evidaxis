# Presentation asset versioning, implementation addendum of 2026-12-16

Proposed publication contract. This updates the candidate and evidence
sections of [the original proposal](PRESENTATION-ASSET-VERSIONING-2026-12-16.md).
The [July erratum](ERRATUM-2026-12-16-july-presentation.md) records the
confirmed public discrepancy.

* The reference build is `72947785289` through the 2026-12-12 snapshot.
  Retain its 210,284 b1 files from the verified byte archive. Include the
  79,421 dated badges in the same reviewed SHA-256 inventory. Check every
  published byte against the current privacy rules. A conflict stops release.
  Availability columns and other b1 file inputs are frozen as of 2026-12-12, so weekly releases do not rewrite them.
  Two inputs still follow the current registry. A privacy mask replaces a name or
  address that the person-free rules no longer allow. A repository rename or
  transfer updates the source address of that system, and the measured values
  stay the same. A rehearsal on the 2026-12-19 candidate changed 125 of the
  210,284 files for these two reasons only: 84 files of two masked systems and
  41 files of three moved repositories. Any other b1 byte change is a defect.
* The first actual publication of a reading retains its event identifier.
  Where the old feed used one identifier twice, the second occurrence gets
  a dated identifier. Both July downloads use their corresponding dated
  addresses. An unchanged observation creates no additional event.
* New B observations after the reference archive use
  `{snapshot_date}-{snapshot_id}-b2`. Historical corrections use that form
  for both dates of the July collision. All versioned b2 CSV and SVG routes,
  including cohort CSVs, have the existing one-year immutable lifetime.
* Record the first eligible snapshot for a former A at transition. Issue
  individual files only from that date, retain the full history, and link
  earlier events to their snapshot JSON. This proposal assigns no transition
  date and changes no experiment assignment.
* Acceptance still requires the protected-shell comparison, rehearsal,
  and resolution of any conflict between byte preservation and privacy.

## Privacy takes precedence over b1 byte preservation

Invariant 1 takes precedence when owner reclassification makes an archived
source private. Under Invariant 4 the original manifest, archived bytes,
observations and reading identifiers stay fixed. The public b1 address
serves the corrected bytes. The original source must never be exposed
through an alternate download.

The weekly producer and rehearsal replay derive corrections from the
owner classification and the verified archive before site verification.
In a system values CSV the GitHub API source changes to the numeric
repository endpoint, preserving its suffix. In a cohort CSV or dated
badge, an affected name becomes `System {entity_id}`, including the
accessible badge label. All measurements stay fixed.

Each layer in `web/scripts/published-b1/privacy-errata/` is named
`YYYY-MM-DD-<sequence>-<sha256>.json` using the UTC correction date,
the next sequence number and the digest of the layer. Each entry records
the relative publication path, `owner_reclassification`, the numeric
repository ID or affected entity IDs, and the previous and replacement
SHA-256. A later correction starts from the last approved bytes. The
producer records the layer with the classification. Rehearsal layers
stay in the disposable checkout.

Verification replays each layer against its original classification.
Removal, replacement, duplicate entries, unlisted changes and hash
mismatches stop publication. A subsequent transfer cannot undo a mask.
Every file still passes the full privacy scan. Any unresolved disclosure
stops release. A departure alone never changes or removes a dated badge.
