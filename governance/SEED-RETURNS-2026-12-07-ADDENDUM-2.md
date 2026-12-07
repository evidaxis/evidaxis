# Seed returns, third act: two repositories that are public again (2026-12-07)

> status: DECIDED 2026-12-07; takes effect with the commit that adds this record.
> Relates to: SEED-RETURNS-2026-12-07.md, SEED-RETURNS-2026-12-07-ADDENDUM.md.

## Question
The first two acts asked GitHub for the retired systems earlier the same day. They did not cover the seeds
removed by hand on 2026-09-26 and 2026-10-03. Is any other retired system live?

## Evidence
After the December activation, all 33 systems that once had a seed and have none were asked for on 2026-12-07
(22:40 UTC) through `https://api.github.com/repositories/<id>`. Two are public, and the id equals the admission id:

| Entity | Repository id | Retired | State |
|---|---|---|---|
| `e_RH3RSA118WD` | 156939672 | 2026-11-21 | answered 404 in the morning, public since the evening |
| no card yet | 1141100288 | 2026-09-26, by hand | public |

The other 31 answer 404, 410 or 451.

## Decision
Both return to their original rows in `etl/seeds.json` under the rule of SEED-RETURNS-2026-12-07.md. The first
also returns to `etl/id_map.json` with the same entity id. The paired manifest is
`data/observations/2026-12-07/discovery-frontier-4.json`.

## Effect
Both are collected from the next weekly snapshot. Missed weeks stay missing. Both show fewer than 25 stars on
the day of return. A repository that is made private loses its stars, which would explain it. The count is
recorded as observed. The star bar applies to admission, and both were admitted above it.

## Authorization
`etl/` is frozen. The maintainer left the completion of the December registry update to the steward on
2026-12-07. For this record it covers the two rows named above.
