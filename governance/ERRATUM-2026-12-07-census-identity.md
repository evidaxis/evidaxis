# Erratum: the census could not admit a live system again (2026-12-07)

> status: FIXED 2026-12-07; takes effect with the December 2026 census.
> Relates to: CENSUS-AI-V1-PREDICATE-2026-08-03.md, REGISTRY-GROWTH-POLICY-2026-07-21.md,
> SEED-RETURNS-2026-12-07.md. The membership predicate, the star bar and the publication order are unchanged.

## What was wrong
The growth policy says that every system that meets the predicate enters automatically. Three places in the
collectors broke that for systems already seen once:
- `activation_tranche.py` decided "already in the registry" by name. When a name had passed to another
  repository, the new repository was skipped and still marked `activated`. One member was lost this way on
  2026-10-05 and one on 2026-11-02.
- The same script marked a member `unavailable` when a lookup by name returned nothing. A failed request for
  a batch of 50 names looked the same as 50 deleted repositories.
- `census_ai_v1.py` carried `unavailable` and `activated` into every later census. A member that was live and
  met the predicate again stayed closed, also after its seed had been retired.

## Evidence
On 2026-12-07 every member with a closed status and no seed was asked for through
`https://api.github.com/repositories/<id>`. Twelve are public, not archived, not forks, have at least 500 stars,
and were admitted by the November census: 944414751, 837911756, 1305663861, 1039350096, 522563260, 899663167,
192547145, 1291503861, 1273054934, 1396688303, 1026850533, 1199809660.

SEED-RETURNS-2026-12-07.md says that repository 1396688303 can enter through a census. Before this fix it could not.

## Correction
1. A system is its repository id in the census as well: the id a seed is measured on, else the id it was
   admitted with. A lookup by name counts only if it returns the member's id; otherwise the id is asked.
2. Only 404, 410 or 451 for the id makes a member `unavailable`. An answer that decides nothing leaves it pending.
3. `unavailable` is not carried into a later census. `activated` is carried only while the system has a seed.
4. A system that returns keeps the seed key its series was measured under, so its entity id and history
   continue. A new system whose name is already a key of another system stays pending and is listed in the
   tranche record.

## Effect
The twelve systems are judged by the December census like every other repository. Those that meet the
predicate enter with the December activation. Published manifests and tranche records of earlier months are
not rewritten. Missed weeks stay missing. No score, threshold or axis changes.
Repository 1396688303 returns under the key its published series was measured on (`e_D6265A3SX69`). Repository
837911756, named in that card's first admission record, was never measured and enters as a system of its own.
