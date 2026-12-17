# Template B change for all cards outside the headline experiment (2026-12-17)

> status: FIXED 2026-12-17, recorded before the change reaches production. The
> converted cards are released on 2026-12-17 from the 2026-12-12 snapshot.
> Relates to: CARD-PRESENTATION-POLICY-2026-12-16.md,
> GROWTH-POLICY-AMENDMENT-2026-09-23-content-indexability.md,
> TEMPLATE-B-CHANGE-2026-09-25-scale-guard-unassigned.md and
> PRESENTATION-ASSET-VERSIONING-2026-12-16.md.

## Why

The September 23 amendment kept the four-observation rule for A because early
A cards showed measurement states in place of values. Template B can show
sourced measurements from the first observation. Once the available A cards
serve B, the same evidence can determine indexability for both groups.

## What changes

Acceptance of this record implements the December 16 card policy for the
conversion. It extends the September 23 rule to all available A cards and
explicitly retains the September 25 exception for systems without a niche.

- `presentsTemplateB` selects B for every existing and new card except the 48
  protected shells. Outside those shells, `transitionOf` identifies former A
  cards by a dated badge and the absence of a b1 download in the reviewed inventory.
- `cardIndexability` requires at least two distinct primary measurements or
  series of the system, each with a source and observation date. A measured
  zero counts. There is no four-week wait.
- In an assigned niche, the answer must show the system's measured value
  alongside a finite median for the same measure with `n > 0`. Without a
  niche, keep `answer_comparison=null` and omit the unassigned group's
  median, distribution and percentiles. Both measurements are still required.
- A qualifying card gets `index,follow` and a content sitemap entry. Otherwise
  keep the page and JSON record, set `noindex,follow` and omit the URL from
  both content and image sitemaps. Both outcomes keep the card's own canonical.
  The B JSON record publishes the decision, reason and `lastmod`.

On the 2026-12-12 snapshot, 3,578 former A cards convert. Of these, 3,551
have a current observation and 27 retain their last measurement from an earlier
snapshot. All 3,578 qualify and 0 remain `noindex`. The sitemap uses the
release date as `lastmod` for all 3,578 converted cards. It updates 3,298
existing entries and adds the 280 cards that become indexable for the first
time. The 3,639 existing B cards keep their indexability and `lastmod`.

## What stays

- Keep issued URLs, the measurement archive and published b1 bytes under the
  December 16 asset versioning contract. Individual dated files for former A
  cards begin at conversion. Earlier observations remain in the archive.
- Keep the historical assignment (`isTemplateB`) and all `web/src/data/canary-*.json`
  files. `isProtectedShell` preserves all 24 headline pairs. Their 48 HTML
  pages and JSON twins must stay byte-identical on identical inputs. Keep
  their four-observation rule, title checks, control hashes and isolation
  checks in `check-dist.mjs`.

## Checks

1. On release day, confirm the transition snapshot and actual release date
   in `FORMER_A_MIGRATION` in `web/src/lib/cardB/presentation.mjs`. Build both
   versions on the latest snapshot in the same environment. Before conversion,
   run `node scripts/a-half-hashes.mjs before.sha256` in `web/` and retain the list.
2. Run `npm run verify` in `web/`, including the full build and
   `node scripts/check-dist.mjs`. Check robots, canonical, JSON, sitemap
   membership and dates for every card. Run `node --test scripts/card-migration.test.mjs`
   from the repository root.
3. In the candidate's `web/` directory, compare against the saved list with
   `node scripts/a-half-hashes.mjs after.sha256 --compare before.sha256`.
   Any missing or changed file among the 96 blocks release.
4. Recount all groups on the release day's latest snapshot. For each JSON
   twin in `web/dist/e/`, identify shells with `isProtectedShell(id)` and
   conversions with `transitionOf(id)`. Compare `last_seen_snapshot` with the
   snapshot date. Count a former A as newly eligible if
   `cardIndexability(twin).indexable` is true and
   `measurement_state.history_sufficiency.state` is `insufficient`.
   Verify `cardSitemapEntry(twin)` against `cardLastmod`, which takes the
   later of release and last measurement for converted cards.
5. Run all five scenarios in `.github/workflows/rehearsal-replay.yml`.
   Require `none` and `benign_all` to pass. The site verification must catch
   `site_test` and `canary_missing`. The HF check must catch `hf_handle`.
   Rehearse rollback before release.

## Rollback

Revert the single commit on `main` that introduces this record, which also
carries the conversion, its review fixes and the design B presentation.
Rebuild both sitemaps. A cards again need four weekly observations. On the
2026-12-12 inputs the 280 newly eligible URLs leave the content sitemap,
the remaining A entries revert to their last measured dates and the image
sitemap again covers only the original B cards.
