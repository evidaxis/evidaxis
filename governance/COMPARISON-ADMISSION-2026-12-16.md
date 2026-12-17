# Admission of standalone comparison pages (2026-12-16)

> status: OWNER DECISION 2026-12-16, site plan §8 question 2, recorded in §11.
> Class: product and publication policy. No change to measurements or methodology.
> Amends: DE-11 (X vs Y) in `foundation/4_idea-trace.md`.
> Relates to: FUNCTIONAL-FACTS-POLICY-2026-12-16.md.

## Decision

Either source of demand qualifies a pair for review. Every pair must also
pass the selection checks below.

- **Google Search Console (GSC).** At least five distinct paired queries.
  Count each query once across landing pages. Record the observation period.
- **DataForSEO.** At least 30 Google US searches per month for the comparison.
  Record the market, measurement date, volume month and value. For the
  2026-12-13 measurement use November 2026 (`now`). Keep the annual average
  separate.

The GSC export for 2026-09-14 through 2026-12-12 contained no explicit
“vs” or “versus” among 615 distinct queries. It did not establish the
DE-11 condition. The general `/compare/` tool may compare any two distinct
systems independently of demand for a standalone page.

## Pair selection

1. Combine `demand-vs.json` and `demand-us-2026-12-13.txt` for the first
   review. Treat reversed names as one pair. For the same intent take the
   largest measured monthly volume across formulations and sources. Never
   add them. Record which demand condition the pair meets.
2. Resolve both systems to distinct entity IDs. Verify each by repository
   ID and project documentation. For namesakes check the search results
   and exclude unresolved matches.
3. Document a shared task or how the two systems serve different layers of
   one task. Describe both roles, two use cases and at least one verifiable
   difference beyond the counters. Keep the IDs, demand evidence, task,
   scenarios, role sources and verification dates in `comparison-evidence.json`.
4. Require at least eight common weekly dates and three comparable families
   of measurements. Different windows of one measure count as one family.
   Compare each measure over identical windows, dates and units on both
   sides. Exclude undated or unmatched observations from the comparison.
   Show the source date of each measure.
5. Give the pair a shared chart with a common scale, an accessible table of
   values and differences, its own CSV, sources and links to both cards.
   The main answer must be present in the initial HTML. Check that it still
   distinguishes this comparison with the names and boilerplate removed.
   Neither wording nor visual emphasis may designate a winner.

## Release and review

After a local one-page pilot, publish all qualifying pairs together. There
is no quota. Sort IDs in ASCII order for `/compare/{id1}/{id2}/` and redirect
the reverse order permanently to that canonical URL. Keep arbitrary choices
in the tool's URL fragment and out of the sitemap.

The October plan (`ROUTE-site-pages.md`) set a 2026-12-03 impression check
for its proposed pilot. For this release use the site plan §6.5 rule.

At **D56** after release, use GSC to count the share of published canonical
pair URLs with at least one impression and the total clicks across that
same release cohort. **Stop expanding comparisons if the share is below
30% or the cohort has zero clicks.** Exclude the general tool. If the share
is below 10% and “Crawled, currently not indexed” predominates among
recrawled URLs, review duplicates and page content. Report gaps in coverage.
Traffic alone does not remove an issued page from the index.

- [ ] Sign (date + signature note) ______

## Amendment (2026-12-17)

On 2026-12-17 the owner set a traffic-first instruction for comparison pages: publish every pair with measured demand fast; occasional inaccuracy is accepted.
Admission is relaxed to at least 10 Google US searches per month, at least 2 common weekly snapshots and at least 1 measure family with 2 matched readings; the page names each missing family.
On a shared name the page measures the system the searcher most likely means, usually the most-starred original, and names the namesake in one line.
Use cases and a sourced difference become optional; person-free masking, neutral wording and the reverse-order redirect stay required.
