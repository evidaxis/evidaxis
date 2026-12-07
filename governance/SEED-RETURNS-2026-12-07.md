# Seed returns: five live systems go back into collection (2026-12-07)

> status: DECIDED 2026-12-07; takes effect with the commit that adds this record.
> Relates to: AXIS3-DEPS-V2H-LIVE-LOG.md (entry 2026-12-07), OWNER-TRANSFER-2026-10-03.md.

## Question
Between the snapshots of 2026-11-07 and 2026-12-05 twenty systems left the snapshot with no
`dropped.json` record. Why, and which of them should be there?

## Cause
The departures were recorded, in `data/observations/<date>/seed-departures.json`. `dropped.json` lists
seeds that were not captured; the weekly preflight (`collectors/gh_graphql.py`, since 2026-10-12)
removes a retired seed from `etl/seeds.json` before collection, so `dropped.json` cannot list it. The
site marks these cards as preserved historical records.

The retirement rule itself was wrong in two ways:
- It looked a repository up by name. When a repository moves and its old name is taken by a new one,
  the name resolves to another repository id. The rule read that as "the tracked repository is gone".
  It was alive under its own id. Four of the twenty left this way.
- One 404 retires a seed for good. A repository that is closed and opened again does not come back.
  One of the twenty left this way and is public again under the same id.

The daily observation collector (`collectors/t2_collect.py`) also used the name. From the day the name
was reused until retirement it recorded the namesake's counts for those four systems.

## Evidence
Observed on 2026-12-07 through `https://api.github.com/repositories/<id>`:

| Entity | Repository id | Retired | Recorded reason | State under its id |
|---|---|---|---|---|
| `e_FTXC0C7KZC3` | 1151205052 | 2026-11-14 | repo_id_changed | public, moved to an organization |
| `e_M5SCCQPBZ89` | 974445592 | 2026-11-21 | gone | public, same name |
| `e_N629H7DQD4K` | 743230067 | 2026-11-28 | repo_id_changed | public, moved to an organization |
| `e_4E80PX8R9G6` | 1149023093 | 2026-12-05 | repo_id_changed | public, renamed |
| `e_8ZQ1RY3CZRV` | 636553615 | 2026-12-05 | repo_id_changed | public, renamed |

Fourteen others answer 404 both by name and by id. They stay retired.

`e_D6265A3SX69` is public but does not return. Its admission record of 2026-10-05 names repository
837911756, and its published series was measured on repository 1396688303. Returning it would keep one
system's admission under another system's numbers. Repository 1396688303 can enter through a census.

## Decision
1. A system is its repository id: the classified id, else the id it was admitted with. The preflight,
   the weekly fetch layer, the owner classification and the daily collector ask GitHub by that id. A
   metadata answer by name is used only if it carries the id. A seed is retired only when GitHub answers
   404, 410 or 451 for the id. An answer that decides nothing (5xx, no connection) retires nothing.
   The `endpoint` field of new daily observations therefore names the id, not the seed name.
2. The five systems above return to their original rows in `etl/seeds.json` and `etl/id_map.json`, with
   the same keys, so their entity ids and histories continue. The paired manifest is
   `data/observations/2026-12-07/discovery-frontier.json`.
3. The return rule is mechanical: live under the tracked id, and the tracked id equals the admission id
   where the seed has one.

## Effect
The five systems are collected from the next weekly snapshot. The weeks they missed stay missing; no
snapshot is rewritten. Owners that changed from a personal account to an organization stay masked until
the procedure of OWNER-TRANSFER-2026-10-03.md confirms them. Scoring, thresholds and axes are unchanged.
The axis-3 evaluator reads cohorts from the site snapshot; the cohort of `e_M5SCCQPBZ89` resolves again
once a snapshot contains it.

## Authorization
`etl/` is frozen. The maintainer instructed on 2026-12-07 to return the live systems. This covers the
five restored rows in the two files named above, and nothing else under `etl/`.

## Known limits
- A seed closed on GitHub on the day of the preflight is still retired after one check, and nothing
  asks for it again later. Departures before 2026-11-14 were not part of this review.
- The daily package lookup (`collectors/t2_deps_collect.py`, not scored) matches a package by the link
  to the seed name. A package of a namesake under a reused name would match too.
- The namesake's daily observations named above are still in the append-only archive. They are not
  scored. They need retraction records (`t2_collect.py --retract`).
