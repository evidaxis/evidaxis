# Seed returns, second act: departures of 2026-10-10 to 2026-11-07, and namesake retractions

> status: DECIDED 2026-12-07; takes effect with the commit that adds this record.
> Relates to: SEED-RETURNS-2026-12-07.md. That record left both points below open.

## Question
SEED-RETURNS-2026-12-07.md reviewed the departures from 2026-11-14 on. Earlier weeks used the same
retirement rule. Which of their systems are live? What happens to the counts of other repositories that
the daily collector recorded under reused names?

## Evidence
All 33 departures recorded from 2026-10-10 to 2026-11-07 were asked for on 2026-12-07 through
`https://api.github.com/repositories/<id>`. Fifteen are public under the tracked id, and that id equals
the admission id. None of the fifteen ids is in the registry under another name.

| Entity | Repository id | Retired | Recorded reason |
|---|---|---|---|
| `e_2CG9V2BN7ES` | 1221600219 | 2026-10-10 | gone |
| `e_RA0AAYSVFG7` | 1216839348 | 2026-10-10 | gone |
| `e_63NV1FDAB7J` | 1022341500 | 2026-10-10 | gone |
| `e_EP97FST97X3` | 1263497845 | 2026-10-10 | gone |
| `e_MFTMQ7J7NYV` | 1258496446 | 2026-10-10 | gone |
| `e_TY5CH0WACAP` | 645381450 | 2026-10-10 | repo_id_changed |
| `e_P66MAKQCXK6` | 811339757 | 2026-10-10 | repo_id_changed |
| `e_EWXSF8DYZDE` | 970157421 | 2026-10-10 | gone |
| `e_NRPPR2H93H1` | 1278926400 | 2026-10-17 | repo_id_changed |
| `e_J911KEXX0WM` | 954020209 | 2026-10-24 | gone |
| `e_V3VJDE3K0EA` | 1157543432 | 2026-10-31 | repo_id_changed |
| `e_48G2MJYHBQN` | 1165361576 | 2026-11-07 | repo_id_changed |
| `e_5Z1FAGVEP8N` | 1039062676 | 2026-11-07 | gone |
| no card yet | 1358948316 | 2026-10-10 | gone |
| no card yet | 1254554862 | 2026-10-10 | gone |

The last two were retired before their first snapshot. The census keeps them marked as activated, so it
would not admit them again.

Each stored daily response carries the repository id. For the nine systems whose name was reused, 34
daily observations carry the id of another repository.

## Decision
1. The fifteen systems return to their original rows in `etl/seeds.json` under the rule of
   SEED-RETURNS-2026-12-07.md. The thirteen with a card also return to `etl/id_map.json` with the same
   entity ids. The paired manifest is `data/observations/2026-12-07/discovery-frontier-2.json`.
2. The 34 observations are retracted with `t2_collect.py --retract`. A retraction appends a record to
   `data/observations/history/<entity>.t2.jsonl`; the original lines and daily files stay.

## Effect
The systems are collected from the next weekly snapshot. Missed weeks stay missing. Daily observations
are not scored, so no published score changes. `e_P66MAKQCXK6` moved from an organization to a personal
account; the weekly owner classification masks its owner.

## Authorization
`etl/` is frozen. The maintainer left the decision on these systems to the steward on 2026-12-07. It
covers the rows named above and nothing else under `etl/`.
