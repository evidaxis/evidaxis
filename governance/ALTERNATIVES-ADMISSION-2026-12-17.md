# Admission of "X alternatives" pages (2026-12-17)

> status: FIXED 2026-12-17, site plan §6.4 and step П14, carried out under the owner's
> instruction of 2026-12-13 to execute the specification; functional facts follow
> FUNCTIONAL-FACTS-POLICY-2026-12-16.md (owner decision).
> Class: product and publication policy. No change to measurements or methodology.
> Relates to: COMPARISON-ADMISSION-2026-12-16.md, FUNCTIONAL-FACTS-POLICY-2026-12-16.md.

## Decision

A page `/alternatives/{id}/` names one source system and lists systems that
can take over a stated function of it. The page is published only when the
source and at least three replacements pass the checks below. The evidence
for every page, and the reason for every refusal, is kept in
`web/src/data/replacement-evidence.json`.

## Source system

1. The source is in the current registry with at least 10,000 GitHub stars
   in the latest snapshot.
2. DataForSEO measured at least 30 Google US searches a month for the exact
   phrase `{name} alternatives`. For the 2026-12-13 measurement use November
   2026 (`now`). Keep the annual average separate.
3. Identity is unambiguous after checking the whole registry and official
   sources. Check the name across the registry before the star threshold.
   A namesake is allowed only when its repository ID resolves it and the
   official site points to the source repository. Record the namesake.
4. A confirmed reason to switch and the boundary of the replaced function
   are written down. The boundary says which parts of the source stay out
   of the page.

## Replacements

5. A replacement does the same task in a fitting role. A system that only
   complements the source, runs on top of it, hosts it or is a port of it
   under the same design is not a replacement. One broad tag or a shared
   niche is not enough.
6. Each replacement has a confirmed way of use, its licence or the explicit
   absence of one, an activity measurement from the latest snapshot, a
   source with a check date and a note on what carries over. Purpose and
   way of use are written in our own words from official documentation or
   the repository, never copied from a README or a third-party list.
7. Its registry ID resolves to the claimed repository ID and name. A
   product with the same name in another repository fails.
8. At least three valid replacements, or the page is not published and the
   reason is recorded.

## Presentation

Group replacements by reason to switch and role, A to Z inside a group.
Show the source with its measured values in the header. Give each
replacement its card link, licence, readings with source and date, and a
link to `/compare/` where that pair is published. Every page has its own
`systems.csv`, is indexable and enters the content sitemap. Wording
describes roles and values and never names a winner. The answer must stay
distinct from other pages with the names removed.

## Pilot result

Pilot order: Ollama, OpenCode, Firecrawl, LangChain, ComfyUI, vLLM,
Composio. Six pages pass. Composio is refused: one valid replacement.
LangChain shares its name with a .NET port in the registry; it passes rule
3 by repository ID and the official site. The remaining candidates of §6.4
are reviewed with the same rules before the next release.

At **D56** after release, use GSC to count the share of published
alternatives URLs with at least one impression and the total clicks of
that cohort. **Stop expanding alternatives if the share is below 30% or
the cohort has zero clicks.**

- [ ] Sign (date + signature note) ______

## Amendment 2026-12-17: traffic first

The owner instructed on 2026-12-17 that traffic comes before precision and compliance, so rules 1, 4, 6 and 8 are relaxed: the source needs 5,000 stars and 30 US searches a month, and a search that clearly means a different, non-AI product is skipped.
A page needs two replacements that do the same job; it may list them in one group without reasons to switch or carry-over notes.
Each replacement keeps a purpose and way of use in our own words, its licence, its latest archived measurement and one repository source; no review round is required.
Person-free masking, the neutral wording check and the rule that weekly data only drops a replacement or a page, never the build, stay in force.
