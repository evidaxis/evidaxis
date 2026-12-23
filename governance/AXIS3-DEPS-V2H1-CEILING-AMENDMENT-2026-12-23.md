# Axis 3 deps v2h.1 - amendment of the query cost ceiling (2026-12-23)

> status: FIXED 2026-12-23, before the capture of partition 2026-12-14. Amends one number in
> `AXIS3-DEPS-V2H1-SUPERSESSION-2026-07-21.md`, which is retained unchanged as the record of
> what was decided on 21 July.

## Clause amended

> **Collector** - `collectors/t2_deps_v2h1_collect.py` (one scan per partition; ... 600 GB
> circuit breaker ...)

## Why

On 2026-12-22 the collector stopped, as designed ("ceilings-as-fail"): BigQuery refused the
query for partition 2026-12-14 with "Query exceeded limit for bytes billed: 600000000000.
610436907008 or higher required". Nothing was billed and nothing was captured. The upstream
`Dependents` partition grows on its own: the query billed 578.5 GB for partition 2026-10-19
and needs 610.4 GB for partition 2026-12-14, about 4 GB per week. The panel, the packages and
the query text did not change.

## What replaces it

`MAX_BYTES_BILLED` in this collector is 1,000 GB (1000 * 10**9 bytes). At the on-demand price
of $6.25 per TB the worst case is $6.25 per tact; the expected cost of the 2026-12-14
partition is about $3.8. The owner approved the expansion on 2026-12-23.

"Ceilings-as-fail" stays in force: a query above 1,000 GB stops the collector again, and the
next expansion needs its own dated record.

## What does not change

The frozen panel (90 systems / 628 packages), the query text, the sanity-gate calibration, the
evaluation criteria and every earlier observation. The ceiling is an operational cost limit; no
measured value depends on it. The retired v2h collector `t2_deps_package_collect.py` keeps its
600 GB limit.
