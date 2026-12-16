# July presentation collision, 2026-12-16

## Confirmed error

The snapshots of 2026-07-03 and 2026-07-04 share the identifier
`f1f2495d518d` and have 131 systems in common. The published file
`/e/e_H6PPP8CA9RR/values-f1f2495d518d-b1.csv` pairs the July 3 star count
of 25,467 with the July 4 niche median of 7,023.5. The July 3 median was
7,019. The July 4 star count was 25,487. Stars are unscored.

The publication comparison recorded on 2026-12-16 matched all 207 sampled
files to build `72947785289`. The sample included this system's two CSVs
and five SVGs for the shared identifier. The values CSV has SHA-256
`085e2a7cc05e5d0ba1c455b078bce60f609ba17903686626da61beda647038a4`.
The public sample does not establish the contents of every July URL.

## Cause and scope

The old cache shared a cohort model across the two dates. The undated
release address also selected a single entity model. Of the 38 affected
B systems in the baseline build, 29 have July 3 values and histories and
nine have July 4 values and histories. The chart capture labels split
138 and 40 respectively. All nine cohort downloads carry July 4.
A capture label alone does not establish the date of a comparison.

## Correction

Keep the original bytes and published reading identifiers. The corrected
addresses in the candidate are
`/e/e_H6PPP8CA9RR/values-2026-07-03-f1f2495d518d-b2.csv` and
`/e/e_H6PPP8CA9RR/values-2026-07-04-f1f2495d518d-b2.csv`.
Each uses its own date for both the observation and comparison. The same
date rule applies to the associated history, cohort and chart files.
Publication is pending acceptance. No snapshot, claim URN, dated badge,
methodology, threshold or axis is revised.
