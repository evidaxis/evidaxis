# Headline canary, six-week reading (2026-12-16)

> status: READING 2026-12-16. **No answer** (indeterminate).
> Relates to: CANARY-PROTOCOL-AMENDMENT-2026-09-14.md and
> CANARY-ANALYTIC-SET-2026-09-19.md. Assignment and shell protection continue.

## The fixed comparison

The clock started at 2026-09-19T11:23:39Z on the first m3 render and ran
through the same hour on 2026-10-31. The baseline covers 2026-08-20 through
2026-09-18. Both pages had to average at least one impression per week
(at least five in 30 days). Six of 24 pairs qualified under
`web/src/data/canary-analytic-set-2026-09-19.json`. The other 18 remain live
and non-analytic.

Search Console daily rows cannot split the two boundary dates. Use the 41
complete intervening dates, 2026-09-20 through 2026-10-30, as an approximation
to the 42 days. Divide each page's weekly impression rate by its own baseline
weekly rate, then subtract control from treatment within each pair. Missing
daily rows contribute zero only to these descriptive sums. Export completeness
is unknown. Differences are rounded after subtraction.

| Pair | Baseline T / C | Outcome T / C | Normalised T minus C |
|---|---:|---:|---:|
| 0 | 99 / 51 | 10 / 35 | -0.428 |
| 2 | 29 / 8 | 24 / 9 | -0.218 |
| 7 | 8 / 22 | 1 / 16 | -0.441 |
| 10 | 14 / 6 | 4 / 2 | -0.035 |
| 11 | 9 / 9 | 1 / 3 | -0.163 |
| 19 | 8 / 9 | 21 / 5 | +1.514 |

Five differences are negative, one positive, none tied. The exploratory
two-sided exact sign test gives p = 0.21875 (14 of 64 sign patterns).
The amendment specifies no such decision test. Secondary non-brand CTR
cannot be recovered for this window from the available query and date
exports and has no bearing on the decision.

## What can be inferred

Assignment alternated within an impression-sorted list. It was not random.
Treatment was already live from 2026-08-20. A stable multiplicative effect
cancels in the ratio, and the eligibility screen itself uses post-treatment
impressions. Only relative changes in these six selected pairs are observable.
They establish neither a level effect in either direction nor safety.

This closes the available reading without authorising expansion, reversal
or migration. The anticipated post-verdict join in the card pre-registration
does not take effect. All 48 URLs retain their assignments, shell semantics,
control hashes and checks. The calendar follow-up around 2026-12-23 cannot
extend the registered six weeks or change the analytic set. Keep observations
before any product change separate.

Evidence: internal readout `readouts/HEADLINES-2026-12-16.md`.
Scope of the separate product decision: `CARD-PRESENTATION-POLICY-2026-12-16.md`.

- [ ] Sign (date + signature note) ______
