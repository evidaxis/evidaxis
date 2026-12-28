# m3-v2h live-quarantine log (append-only)

> Dated keeper journal of the forward (live) phase of the m3-v2h dependents-axis
> candidate. Governed by `AXIS3-DEPS-V2-HYBRID-SUPERSESSION-2026-07-16.md`.
> Baseline (14 pre-record snapshots, ending 2026-07-06; non-gating) is frozen and
> immutable — see `data/observations/backfill/axis3-deps-v2/baseline_manifest.json`
> and its evaluation artifact. This file records each NEW distinct upstream
> `SnapshotAt` captured after the record, its cutoff evaluation, and keeper
> decisions. Append only; never rewrite prior blocks (drift-never-amends).

## Live floor status

- Promotion needs ALL of: **≥4 new distinct SnapshotAt** captured after the record
  (2026-07-16 17:33:29) via `collectors/t2_deps_package_collect.py`; **≥28 days**
  from the first live capture commit; criteria #1,#2,#4,#5,#6 PASS at EVERY cutoff;
  criterion #3 (flip) PASS on all ≥3 fully-forward transitions (S1→S2,S2→S3,S3→S4).
- Captures so far: **1 / ≥4**. 28-day clock start: 2026-07-21 → earliest verdict
  window ≈ **2026-08-18**.

---

## Cutoff #1 — SnapshotAt 2026-07-13 (captured 2026-07-21)

**Capture.** `t2_deps_package_collect.py --snapshot 2026-07-13`, project
`evidaxis-analytics` (person-free job ids). 31 matched / 10 not-in-snapshot / 96
unpinned repos over the frozen 41-pin panel. Dry-run preflight: 550.96 GB
processed (PRECISE), ~$3.44 billed, under the 600 GB circuit breaker.
- observations: `data/observations/2026-07-21/deps_v2.jsonl`
  (observations_sha256 `d0dcf6645acbf115…`)
- BigQuery job `bqjob_r479b9120fee7c11_0000019f844e5f9e_1`
- query_sha256 `ae33e49ac6c84a58…`

**Keeper decision — 2026-07-13 is LIVE #1, not a late-arriving baseline point
(decided BLIND, before any value was read).** The 2026-07-13 partition's nominal
`SnapshotAt` (≈2026-07-13 21:00) precedes the record commit (2026-07-16 17:33),
but the partition had NOT landed in `bigquery-public-data.deps_dev_v1.Dependents`
at record time (the latest available partition on 2026-07-16 was 2026-07-06 — the
baseline's last point). Grounds for classifying it live:
1. The supersession's estimand is explicitly capture-availability based —
   the frozen baseline "reproduces the state a **pure-forward candidate** would
   have at **first eligibility**." Such a candidate, eligible at the record, could
   only observe through 2026-07-06; it captures 2026-07-13 as its first NEW point
   when the partition appears — which is exactly what happened here.
2. The baseline sample is immutable ("Later pin growth NEVER changes the baseline
   sample"; any amendment ⇒ a new superseding record + live-floor restart). It
   cannot absorb 2026-07-13 retroactively.
3. Promotion gate item 1 reads literally: a NEW distinct upstream `SnapshotAt`
   **captured after this record, through the real capture path** — 2026-07-13 is
   distinct from all 14 baseline snapshots and was captured 2026-07-21 via the
   live path. Both readings converge.
This classification does not change the promotion verdict (c1 fails structurally
regardless — see below); it only sets the live-floor counter to 1/4. Recallable
by a dated note if later judged wrong; the data point itself is immutable and
reconstructable from the public dataset.

**Evaluation at cutoff #1** — `evaluate_axis3_v2.py --as-of 2026-07-13 --label live`
(series = 14 baseline + 1 live = 15 distinct snapshots; 22 voting / 1 rising).
Artifact: `data/quarantine/axis3-deps-v2/eval/live-2026-07-13-40a4b825f5d2.json`
(sha256 `40a4b825f5d2…`), axes snapshot pinned `2026-07-11`.

| Criterion | Verdict | Value | vs baseline |
|---|---|---|---|
| c1 coverage (≥30 gate-capable) | **FAIL** | 22 | ~same (was 20); structural to the 41-pin panel |
| c2 independence (\|r(z3,z1)\|<0.5) | **PASS** | r=0.4854, 8 pairs | flipped from FAIL (+0.614) — but fragile (barely under 0.5; all pairs in agent-frameworks) |
| c3 flip (<0.30) | **PASS (preliminary)** | 07-06→07-13 flip=0.0455, churn=0.091 | not yet the gate condition (needs 3 fully-forward live→live transitions) |
| c4 non-degeneracy ((0%,40%) per cohort) | **FAIL** | agent-frameworks 0.125; other 6 cohorts 0.0 | ~same; panel-wide negative-slope regime persists |
| c5 floors / c6 no-look-ahead | **PASS** | structural | — |

**Read.** Promotion is NOT earnable on the current frozen panel: c1 (gate-capable
22 < 30) is structurally unreachable at 41 pins, and c4 stays degenerate (unique-
direct dependents flat/declining for ~all systems). c2 improved to a fragile PASS.
The axis is **NOT killed** — no construct failure surfaced; c2/c3 moved the right
way. It remains in live quarantine. The known lever (pin expansion: conda / HF-hub
/ Go / monorepo packages, to lift c1 and add c2 pairs outside the one dense cohort)
would be a query/identity change ⇒ a NEW superseding record + live-floor restart,
so it is deliberately NOT applied mid-floor. Continue capturing new snapshots as
they land (next expected ≈ weekly; 2026-07-20 partition not yet in BigQuery as of
2026-07-21).

### Data-integrity finding — 2026-07-21 (dated correction; supersedes the c4 read above)

A free diagnostic over the committed 15-snapshot series (no new BigQuery reads)
found that **the c4 verdict — and in fact the entire cutoff-1 scoring — is
contaminated by two corrupt upstream partitions: 2026-06-11 and 2026-06-15.**

Evidence (raw `unique_direct` trajectories):
- langgraph: …06-01=1313 → **06-11=16 → 06-15=12** → 06-23=1361…
- crewAI: …241 → **1 → 4** → 250… · ollama: …967 → **15 → 6** → 977… · vllm: …151 → **3 → 2** → 151…

A package's direct-dependent count cannot fall ~99% in one week and fully recover
the next; these two snapshots are partial/mid-recompute (matched coverage 22 and
25 of 31 vs 31 on every clean partition; both off the ~weekly cadence — 06-11 at
22:24, off-cycle). The evaluator's `votes_at_cutoff` has no anomaly guard, so it
fits `slope(log1p)` across these two deep mid-series dips, which sit right of the
series centre and drag the least-squares slope negative for nearly every entity.
Result: **only 2/22 voting entities show positive slope** even though **26/31
matched packages are rising endpoint-to-endpoint** (langgraph 1008→1451, ollama
847→1021, crewAI 168→278). "0% rising per cohort" is therefore an artifact of the
two bad weeks, NOT a property of the systems, and NOT a strict-gate effect.

**Corrections to prior notes (append-only; earlier text left intact):**
- The cutoff-1 table above ("c4 … panel-wide negative-slope regime persists";
  "unique-direct flat/declining for ~all systems") is a MIS-DIAGNOSIS. The metric
  is healthy and near-monotonically rising; the failure is contaminated slopes.
- Because c2 and c3 are computed on the same poisoned slopes/z-scores, the
  cutoff-1 verdicts for c2 (r=0.4854) and c3 are also **not trustworthy**. No
  criterion verdict from this cutoff should be relied on.
- The 2026-07-16 baseline note's "panel-wide negative slope regime / unique-direct
  падает у ВСЕХ" carries the same error.

**Implication.** Capturing further live snapshots on top of this contaminated
baseline is pointless. The disciplined fix is a NEW superseding record that
(1) adds a PRE-REGISTERED anomalous-partition guard (exclude partitions whose
panel-wide value collapses and recovers — a physically-impossible-drop rule,
fixed on principle, not tuned to results; disclosed) and, since the floor
restarts anyway, (2) expands the pin panel (conda / HF-hub / Go / monorepo + more
systems) to lift c1. Per the change-discipline this restarts the live floor
(new baseline backfill ≈ $48, + live). Because it alters a pre-registered scoring
+ panel on seen data, it goes through an adversarial spar (external review) BEFORE
commit — not a unilateral edit. A clean re-score is deliberately NOT computed here
to keep the exclusion rule blind to its own effect until pre-registered. Live
floor is HELD pending the keeper's decision on the restart.

### Council review + retraction + gate implementation — 2026-07-21 (same day, later)

**7-model adversarial council** reviewed the incident, the keeper post-mortem and
DRAFT v1 (roster: ChatGPT 5.6 Sol xhigh · GLM 5.2 · Kimi K3 · Grok 4.5 ·
MiniMax M3 · Claude Opus 4.8 · DeepSeek V4 Pro; synthesis judged in the keeper's
planning layer). Verdict highlights: DRAFT v1's hand-set constants and drop-only
direction REJECTED (a drop-only filter in a positive-only institute =
positive-momentum laundering risk); replacement = typed evaluation state machine
+ two-stage direction-neutral gate + verdict-layer canary + provisional-last-point
policy + procedure-derived thresholds with the two bad partitions as challenge
cases (challenge != holdout); restart fork = clean+expand in one cycle, 7/7, with
a value-blind expansion manifest and dual-rationale record. Operative rewrite:
`DRAFT-data-sanity-gate.md` v2.

**Executed same day:**
- **Retraction:** both evaluation artifacts (baseline + cutoff #1) retagged
  INVALID_INPUT — `eval/RETRACTION-2026-07-21.md`. No m3-v2h criteria verdict
  stands; the "1/4 live floor" state above is void with them.
- **Gate implemented:** `collectors/data_sanity_gate.py` (two-stage, symmetric,
  corpus-calibrated: 71 clean transitions across 3 series; move bound 3.0x,
  panel threshold 0.214). **Kill-bar PASS:** flags exactly {2026-06-11,
  2026-06-15}, zero clean partitions. 06-11 fires BOTH stages (coverage 22<30
  pre-registered floor + reversal-share 1.0 vs 0.214 threshold); 06-15 fires the
  stage-1 contract (25<30; the second partition of a consecutive corrupt pair is
  invisible to a 1-step shape rule — RECOVERY_WINDOW=2 now covers the pair class).
- **Free row-count sentinel measured** (INFORMATION_SCHEMA, $0, 169 partitions
  2023-04..2026-07): the 2026-06 incident had NORMAL total_rows (ratio 1.039) —
  content corruption at normal cardinality; row counts alone are insufficient,
  panel contracts are load-bearing. Upstream history DOES contain
  truncated/inflated partitions (2024-02..03 at ratio ~0.4; 2023-11 / 2024-08
  spikes 2-3x) — the sentinel catches that other class for free.

**Next (in order):** value-blind expansion manifest (metadata-only pin
eligibility, frozen before any value query) → superseding record v2h.1 (state
machine + gate + canary + provisional-last-point + expansion, dual-rationale)
→ new baseline backfill (14 most recent CONFIRMED-CLEAN partitions, ~$48) →
live floor restarts. Earliest promotion verdict shifts to ~late September 2026
(4 confirmed-clean live snapshots + 28 days from restart).

### v2h.1 baseline EXECUTED on the expanded panel — 2026-07-21 (evening)

**Burn:** 17 partitions (2026-03-16 … 2026-07-13) with the ENRICHED scan
(fingerprints + sketch64 + per-package + eco_top + canaries in the same
$3.44/partition). Two incidents during the burn, both caught by design:
(1) a GROUPING-SETS alias-shadowing bug produced zero parsed canaries on the
first partition — the canary fail-fast principle stopped the series at $3.44
of waste; fixed (pkg_out alias), smoke-verified, resumed; (2) the pre-existing
"<30" coverage contract is panel-relative and would have missed 06-15 on the
90-system panel (50 matched > 30) — the council-approved relative-coverage
layer (matched < threshold x series median, threshold calibration-derived,
floor 0.90) was implemented and calibrated.

**Gate on the new series (17 partitions): KILL-BAR PASS** — flags exactly
{2026-06-11 (SUSPECT_CORRUPT share=1.0 + coverage 46 < 0.9x63),
2026-06-15 (INVALID_COVERAGE 50 < 0.9x63)}, zero false positives on 14 clean;
negative controls (t2 x2, v1): zero firings. Check artifact
`sanity-check-631597ae6555.json`, calibration `sanity-calibration-e8580af09a18.json`.

**First honest evaluation (baseline, non-gating), evaluator v2h.1:**
confirmed-clean prefix = 14 partitions (03-16…07-06, corrupt pair excluded),
official cutoff 2026-07-06, 07-13 PROVISIONAL (diagnostics only).
47 voting / 9 rising / 1 unstable-vetoed (LOO). **c1 PASS 46>=30** (expansion
repaired the structural under-power) · **c2 PASS r=+0.2985 on 38 pooled pairs**
(was +0.61 poisoned / 0.49 fragile — now far from the bound and multi-cohort) ·
c3 PASS (last clean transition flip 0.19) · **c4 FAIL** — but the failure mode
CHANGED CLASS: agent-frameworks 23.5% and coding-agents 27.3% are alive and
in-band; the fail comes from small cohorts (n=1-5) at 0% and robotics-embodied
at exactly 0.40 (boundary). This is small-cohort granularity, not the poisoned
panel-wide-zero regime. Verdict-layer canary: agreement 0.91-1.0 across all
cohorts, zero HOLDs. c5/c6 PASS.

**Read:** the axis is alive on the expanded panel; 4/6 criteria pass at
baseline with a healthy verdict layer. c4's small-cohort behavior is a known
structural property to watch at live cutoffs (baseline is non-gating either
way). Live floor: first live capture = the next upstream partition (~2026-07-20,
expected in BigQuery within days); promotion window ≈ late August 2026
(4 confirmed-clean live snapshots + 28 days + successor confirmation lag).

## 2026-07-27 — FIRST LIVE CAPTURE (weekly cadence, ritual A13)

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-07-20` — the first live partition
under the v2h.1 record. 63/90 systems matched, 10/12 canaries, job
`bqjob_r418517b49bb53e9e_0000019fa2d20c34_1`. Coverage 63 is **the clean-series median**
(`coverage_series_median_clean: 63` in the sanity calibration), not a shortfall: the panel
declares 90 systems, but only those with dependents present in a given partition are
measurable. Reading 63/90 as "coverage drop" would have been exactly the m3-class error
the sanity gate exists to prevent — the gate, not the operator, classifies partitions.

**Sidecar** (`--sidecar 2026-07-20`): PV2P 1131 rows, Projects 119 rows, retention tripwire
`earliest 2023-04-10 · latest 2026-07-20 · n=170 · rows_total 987,298,245,180` — upstream
history is not being rewritten or pruned at this observation.

**Sanity gate** (`--check sanity-calibration-e8580af09a18.json --series v2h1`):
17 partitions classified. **KILL-BAR PASS** — flagged exactly the two known-bad partitions
(`2026-06-11 SUSPECT_CORRUPT cov=46 share=1.0`, `2026-06-15 INVALID_COVERAGE cov=50`),
no false positives, negative control intact. **2026-07-13 promoted PROVISIONAL → CLEAN**
(the 07-20 capture is its successor confirmation); **2026-07-20 is PROVISIONAL** as the
newest partition, per the record's necessarily-provisional rule.
Artifact: `data/quarantine/axis3-deps-v2/sanity-check-0e3e9a2d8420.json`.

**Evaluation** (`evaluate_axis3_v2h1.py --as-of 2026-07-13 --label live`):
status EVALUATED, official cutoff **2026-07-13**, 48 voting / 7 rising, 0 unstable-vetoed.
**c1 PASS · c2 PASS · c3 PASS · c4 FAIL · c5 PASS · c6 PASS** — 5/6, and the c4 failure is
the same small-cohort granularity already characterised at baseline (n=1-5 cohorts at 0%,
robotics-embodied at the 0.40 boundary), not the poisoned panel-wide-zero regime.
Artifact: `eval/v2h1-live-2026-07-13-406d06d7e660.json` (sha256 406d06d7e660…).

**Promotion accounting.** Gate requires ≥4 NEW confirmed-clean partitions captured via the
live path after the record, plus ≥28 days of live quarantine. This week contributes **one**
capture (2026-07-20), still PROVISIONAL until its successor lands (~2026-07-27, next ritual).
Nothing about the axis verdict changes today; promotion window remains late August 2026.
Cost this week: $3.44 capture + ~$0.08 sidecar.

## Live capture 2026-07-27 (ritual 2026-08-03, recovered late)

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-07-27` — 63/90 matched, 10 canaries,
job `bqjob_r3c3b9046b980c837_0000019fc769416c_1`, snapshot_at `2026-07-27 21:01:02`.
Panel manifest `026eaa45377a…` unchanged from the previous week, so coverage is comparable
by construction. 63 is the clean-series median (`coverage_series_median_clean: 63`), i.e.
the expected panel size, not a shortfall.

**Sidecar** (`--sidecar 2026-07-27`): PV2P 1132 rows, Projects 122 rows, retention tripwire
`{earliest: 20230410, latest: 20260727, n: 171}` — no history attrition detected.

**Sanity gate** (`--check sanity-calibration-e8580af09a18.json --series v2h1`): 19 partitions
checked, **KILL-BAR PASS** — flagged exactly `['2026-06-11', '2026-06-15']`, the two known
corrupt partitions, and nothing else. 2026-07-20 **promoted CLEAN**; 2026-07-27 PROVISIONAL
per the necessarily-provisional rule for the newest partition.
Artifact: `data/quarantine/axis3-deps-v2/sanity-check-9698fea08fe1.json`.

**Evaluation** (`evaluate_axis3_v2h1.py --as-of 2026-07-20 --label live`): status EVALUATED,
official cutoff **2026-07-20**, 48 voting / 9 rising (was 7 at the 07-13 cutoff),
0 unstable-vetoed.
**c1 PASS · c2 PASS · c3 PASS · c4 FAIL · c5 PASS · c6 PASS** — 5/6, and c4 is again the
small-cohort granularity characterised at baseline, not the poisoned panel-wide-zero regime.
Artifact: `eval/v2h1-live-2026-07-20-a801727c8d6b.json` (sha256 a801727c8d6b…).

**Promotion accounting.** Two confirmed-clean live partitions (2026-07-13, 2026-07-20) of the
four required; 2026-07-27 stays provisional until its successor lands (~2026-08-03, next
ritual). Promotion window remains late August 2026.
Cost this week: $3.44 capture + ~$0.08 sidecar.

**Process note — why this is dated 08-03 and not 07-27.** The 2026-08-03 weekly ritual did
not run component A13 at all; the gap surfaced only when the whole ritual was audited against
its artifacts afterwards. The repo's own staleness check (`.github/workflows/
axis-staleness-check.yml`, fires above 8 days) had not yet triggered — it would have caught
this on 08-04, after the fact rather than before. The capture itself is unaffected: deps.dev
partitions are addressable by snapshot day, so a late capture recovers the same data. What a
miss actually costs is calendar time in the 28-day live-quarantine clock, not data.

## Live capture 2026-08-03 (ritual 2026-08-10)

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-08-03` — 63/90 matched (clean-series
median), 10 canaries, job `bqjob_r33a035eade0e1c47_0000019feae67b03_1`. Panel manifest
`026eaa45377a…` unchanged — coverage comparable by construction.

**Sidecar** (`--sidecar 2026-08-03`): PV2P 1133 rows, Projects 122 rows, retention tripwire
`{earliest: 20230410, latest: 20260803, n: 172}` — no history attrition.

**Same-day capture attempt (process note).** A `--snapshot 2026-08-10` call was also made and
was aborted by the canary-absence guard ("zero canaries parsed — query/parse broken; aborting
before burning more partitions"). That is the guard working as designed: the deps.dev partition
for the current Monday has not landed yet. The weekly tact captures the PREVIOUS Monday's
partition; no partitions were burned.

**Sanity gate** (`--check sanity-calibration-…9817.json --series v2h1`): KILL-BAR PASS —
flagged exactly `['2026-06-11', '2026-06-15']` and nothing else. **2026-07-27 promoted CLEAN**;
2026-08-03 PROVISIONAL per the necessarily-provisional rule.
Artifact: `data/quarantine/axis3-deps-v2/sanity-check-e4ee7a2d62ab.json`.

**Evaluation** (`--as-of 2026-07-27 --label live`): status EVALUATED, official cutoff
**2026-07-27**, 48 voting / 9 rising, 0 unstable-vetoed.
**c1 PASS · c2 PASS · c3 PASS · c4 FAIL · c5 PASS · c6 PASS** — 5/6; c4 is again the
small-cohort granularity characterised at baseline, not the poisoned panel-wide-zero regime.
Artifact: `data/quarantine/axis3-deps-v2/eval/v2h1-live-2026-07-27-302bfb08cef9.json`
(sha256 302bfb08cef9329d…).

**Promotion accounting.** Three confirmed-clean live partitions (2026-07-13, 2026-07-20,
2026-07-27) of the four required; 2026-08-03 stays provisional until its successor lands
(~2026-08-17, next ritual). Promotion window remains late August 2026.
Cost this week: $3.44 capture + ~$0.08 sidecar.

**Weekly card activation (policy REGISTRY-GROWTH-POLICY-2026-07-21, first tranche).** NOT run
in the ritual chat: no activation pipeline exists yet (policy defines the formula, no script or
publish path). Per the ritual's own rule, non-routine goes to a dedicated Evidaxis chat — the
first tranche is a build task (manifest → live cards → deploy), routed there.

## Live capture 2026-08-10 (ritual 2026-08-17)

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-08-10` — 66/93 matched, 10 canaries
(panel 93 systems / 631 packages, manifest 026eaa45377a…, job bqjob_r1605ef5733587e07…).

**Sidecar** (`--sidecar 2026-08-10`): PV2P 1141 rows, Projects 132 rows, retention tripwire
{earliest 20230410 · latest 20260810 · n 173}.

**Sanity gate** (`--check sanity-calibration-3e51319d9817.json --series v2h1`): KILL-BAR PASS —
flagged exactly `['2026-06-11', '2026-06-15']` and nothing else. **2026-08-03 promoted CLEAN**
(cov=63, share=0.0); 2026-08-10 PROVISIONAL per the necessarily-provisional rule (cov=66).
Artifact: `data/quarantine/axis3-deps-v2/sanity-check-961a42fc06f2.json`.

**Evaluation** (`--as-of 2026-08-03 --label live --gate-check sanity-check-961a42fc06f2.json`):
status EVALUATED, official cutoff **2026-08-03**, 48 voting / 7 rising, 0 unstable-vetoed.
**c1 PASS · c2 PASS · c3 PASS · c4 FAIL · c5 PASS · c6 PASS** — 5/6; c4 is again the
small-cohort granularity characterised at baseline.
Artifact: `data/quarantine/axis3-deps-v2/eval/v2h1-live-2026-08-03-ef7b1b3a402d.json`
(sha256 ef7b1b3a402df736…).

**Promotion accounting — GATE MET.** Four confirmed-clean live partitions
(2026-07-13, 2026-07-20, 2026-07-27, 2026-08-03) of the four required. The promotion act
itself (supersession record + panel verdict) is a governance step, not a ritual step —
routed to a dedicated Evidaxis chat per the non-routine rule.
Cost this week: $3.44 capture + ~$0.08 sidecar.

## 2026-08-18 — Promotion adjudication: NOT promoted; c4 re-specified forward-only (v2h.2)

**Correction to the 2026-08-17 entry.** "Promotion accounting — GATE MET (4/4)" was wrong
in two ways. (1) The count included 2026-07-13, a partition captured inside the v2h.1
BASELINE run; the record forbids the baseline from promoting. Forward-captured
confirmed-clean partitions are **three** (07-20, 07-27, 08-03); 08-10 becomes clean at the
2026-08-24 tact. (2) The count was never the whole gate: clause 3 requires c1/c2/c4/c5/c6
PASS at EVERY confirmed-clean live cutoff, and **c4 has FAILED at all four cutoffs** — the
"5/6" reported weekly was itself the gate not being met.

**Adjudication:** NOT PROMOTED; axis remains in live quarantine. Termination not
triggered (criterion-construct failure, not axis death). Full record:
`AXIS3-DEPS-V2H2-SUPERSESSION-2026-08-18.md` — c4 was unsatisfiable by construction for
6 of 10 cohorts (n<=2 admits no share inside the open band (0, 0.40); smallest attaining
n is 3), and re-specified as c4′: panel-level share in (0, 40%) + risers in >=2 cohorts,
per-cohort shares demoted to diagnostics with an attainability flag. Evaluator bumped to
`axis3_v2h1_eval_2`; artifacts name the governing record.

**Forward window:** partitions 2026-08-17 / 08-24 / 08-31, captured at the 08-24 / 08-31 /
09-07 tacts, each confirmed clean by its successor → promotion window **~2026-09-14**.

**Diagnostics (disclosed, never gate evidence):** under c4′ all four existing cutoffs
evaluate 6/6 (`v2h1-diagnostic-2026-07-13-9cffdd563740` · `…-07-20-6212857b0a3a` ·
`…-07-27-d6307865ce42` · `…-08-03-e3debb70249a`; panel shares 0.146/0.188/0.188/0.146,
rising cohorts 2/3/3/2). Recorded so the forward window is not read as waiting for a
different answer — the change is forward-only precisely because it would decide the
outcome retroactively.

## Live capture 2026-08-17 (ritual 2026-08-24)

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-08-17` — 71/97 matched, 10 canaries
(panel 97 systems / 635 packages, manifest 026eaa45377a…, job bqjob_r543478b297e0f773…).

**Sidecar** (`--sidecar 2026-08-17`): PV2P 1147 rows, Projects 151 rows, retention tripwire
{earliest 20230410 · latest 20260817 · n 174}.

**Sanity gate** (`--check sanity-calibration-3e51319d9817.json --series v2h1`): KILL-BAR PASS —
flagged exactly `['2026-06-11', '2026-06-15']` and nothing else. **2026-08-10 promoted CLEAN**
(cov=66, share=0.0); 2026-08-17 PROVISIONAL per the necessarily-provisional rule (cov=71).
Artifact: `data/quarantine/axis3-deps-v2/sanity-check-5c9212a1ea6e.json`.

**Evaluation** (`--as-of 2026-08-10 --label live --gate-check sanity-check-5c9212a1ea6e.json`,
evaluator `axis3_v2h1_eval_2` per the v2h.2 record): status EVALUATED, official cutoff
**2026-08-10**, 48 voting / 8 rising, 0 unstable-vetoed.
**c1 PASS · c2 PASS · c3 PASS · c4′ PASS · c5 PASS · c6 PASS — 6/6**, the first live cutoff
evaluated fully green under the re-specified panel-level c4′ (gating, not diagnostic).
Artifact: `data/quarantine/axis3-deps-v2/eval/v2h1-live-2026-08-10-6ce2bdea386e.json`
(sha256 6ce2bdea386e5983…).

**Promotion accounting (v2h.2 forward window).** Forward-captured confirmed-clean partitions
toward the window: **2026-08-10 is the first of the three** (08-17 and 08-24 follow, each
confirmed clean by its successor at the 08-31 / 09-07 tacts) → promotion window **~2026-09-14**
unchanged. Nothing published, no registry change.
Cost this week: ~$3.44 capture + ~$0.08 sidecar.

## Live capture 2026-08-24 (ritual 2026-09-01)

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-08-24` — 71/97 matched, 10 canaries
(panel 97 systems / 635 packages, manifest 026eaa45377a…, job bqjob_r3ecc0ef9b6bcbf16…).

**Sidecar** (`--sidecar 2026-08-24`): PV2P 1156 rows, Projects 161 rows, retention tripwire
{earliest 20230410 · latest 20260831 · n 176}.

**Sanity gate** (`--check data/quarantine/axis3-deps-v2/sanity-calibration-3e51319d9817.json
--series v2h1`): KILL-BAR PASS — flagged exactly `['2026-06-11', '2026-06-15']` and nothing
else. **2026-08-17 promoted CLEAN** (cov=71, share=0.0); 2026-08-24 PROVISIONAL per the
necessarily-provisional rule (cov=71).
Artifact: `data/quarantine/axis3-deps-v2/sanity-check-98bab4ff31d3.json`.

**Evaluation** (`--as-of 2026-08-17 --label live --gate-check sanity-check-98bab4ff31d3.json`,
evaluator `axis3_v2h1_eval_2`): status EVALUATED, official cutoff **2026-08-17**,
48 voting / 8 rising, 0 unstable-vetoed.
**c1 PASS · c2 PASS · c3 PASS · c4′ PASS · c5 PASS · c6 PASS — 6/6.**
Artifact: `data/quarantine/axis3-deps-v2/eval/v2h1-live-2026-08-17-2da01f9e926f.json`
(sha256 2da01f9e926f0337…).

**Promotion accounting (v2h.2 forward window).** Forward-captured confirmed-clean partitions
toward the window: **2026-08-10 and 2026-08-17 — two of the three required** (2026-08-24
follows, confirmed clean by its successor at the 2026-09-07 tact) → promotion window
**~2026-09-14** unchanged. Nothing published, no registry change.
Cost this week: ~$3.44 capture + ~$0.08 sidecar.

## Live capture 2026-08-31 (ritual 2026-09-07)

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-08-31` — 73/99 matched, 10 canaries
(panel 99 systems / 637 packages, manifest 026eaa45377a…, job bqjob_r5bbc999652c05474…).

**Sidecar** (`--sidecar 2026-08-31`): PV2P 1161 rows, Projects 167 rows, retention tripwire
{earliest 20230410 · latest 20260831 · n 176}.

**Sanity gate** (`--check data/quarantine/axis3-deps-v2/sanity-calibration-3e51319d9817.json
--series v2h1`): KILL-BAR PASS — flagged exactly `['2026-06-11', '2026-06-15']` and nothing
else. **2026-08-24 promoted CLEAN** (cov=71, share=0.0); 2026-08-31 PROVISIONAL per the
necessarily-provisional rule (cov=73).
Artifact: `data/quarantine/axis3-deps-v2/sanity-check-9ec385dfa6be.json`.

**Evaluation** (`--as-of 2026-08-24 --label live --gate-check sanity-check-9ec385dfa6be.json`,
evaluator `axis3_v2h1_eval_2`): status EVALUATED, official cutoff **2026-08-24**,
47 voting / 6 rising, 0 unstable-vetoed.
**c1 PASS · c2 PASS · c3 PASS · c4′ PASS · c5 PASS · c6 PASS — 6/6.**
Artifact: `data/quarantine/axis3-deps-v2/eval/v2h1-live-2026-08-24-4cd020c1add4.json`
(sha256 4cd020c1add47f86…).

**Promotion accounting (v2h.2 forward window).** With 2026-08-24 confirmed clean by its
successor at this tact, the forward-captured confirmed-clean partitions are
**2026-08-10, 2026-08-17 and 2026-08-24 — three of the three required**. The promotion
window **~2026-09-14** is now fully backed by captures; the verdict itself is a governance
act (five-point gate, read by act — not by the partition counter) and belongs to its own
session. Nothing published, no registry change at this tact.
Cost this week: ~$3.44 capture + ~$0.08 sidecar.

## Tact 2026-09-14 (weekly ritual; run by Claude after Codex sandbox could not reach gcloud credentials)

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-09-07` — 74/100 matched, 10 canaries
(panel 100 systems / 638 packages, manifest 026eaa45377a…, job bqjob_r40343eab610ecb2f…).

**Sidecar** (`--sidecar 2026-09-07`): PV2P 1167 rows, Projects 186 rows, retention tripwire
{earliest 20230410 · latest 20260907 · n 177}.

**Sanity gate** (`--check data/quarantine/axis3-deps-v2/sanity-calibration-3e51319d9817.json
--series v2h1`): 25 partitions checked; **2026-08-31 promoted CLEAN** (cov=73, share=0.0);
2026-09-07 PROVISIONAL per the necessarily-provisional rule (cov=74).
Artifact: `data/quarantine/axis3-deps-v2/sanity-check-3ce743562e36.json`.

**Evaluation** (`--as-of 2026-08-31 --label live --gate-check sanity-check-3ce743562e36.json`,
evaluator `axis3_v2h1_eval_2`): status EVALUATED, official cutoff **2026-08-31**,
47 voting / 6 rising, 0 unstable-vetoed.
**c1 PASS · c2 PASS · c3 PASS · c4′ PASS · c5 PASS · c6 PASS — 6/6.**
Artifact: `data/quarantine/axis3-deps-v2/eval/v2h1-live-2026-08-31-e34f80ae4f53.json`
(sha256 e34f80ae4f535d03…).

**Promotion accounting.** Confirmed-clean forward partitions now 2026-08-10, 08-17, 08-24, 08-31
(four; three were required). The verdict window ~2026-09-14 is open; the verdict itself remains a
governance act for its own session — nothing published, no registry change at this tact.
Cost this week: ~$3.44 capture + ~$0.08 sidecar.

## 2026-09-14 — VERDICT: promotion gate MET (v2h.2); the axis leaves live quarantine

**Correction to the 2026-09-07 and 2026-09-14 tact entries.** Forward confirmed-clean
partitions are **three** (2026-08-17, 08-24, 08-31), not four. 2026-08-10 was captured in
`eb918a11` eleven minutes before the v2h.2 record (`b69bbf28`) and cannot count toward that
record's forward floor, the same error class as the 2026-08-17 correction. The 2026-09-07
entry's "three of the three" was one week early for the same reason.

**Verdict:** all five gate clauses MET on committed artifacts. 6/6 at each forward cutoff
(08-17 / 08-24 / 08-31), zero canary HOLDs, zero fragility vetoes, c3 PASS on all six
fully-forward transitions (max flip 0.0638). Record with the five-section promotion
artifact: `AXIS3-DEPS-V2H2-VERDICT-2026-09-14.md`. Nothing published changes at this
commit; the axis enters scoring only through a separate m3 record. The methodology freeze
ends.

**Disclosed, non-material (replayed with committed evidence):** (A) the collector admitted
post-freeze pins, so captures from partition 2026-08-10 carried extra systems AND their
package names in the panel-wide self-dependent exclusion. A BigQuery-backed replay finds
exactly one effect on a frozen count (`langchain` excluded as a dependent of `langgraph`,
one of ~1,700) and reproduces every vote and every criterion PASS/FAIL outcome
(`data/quarantine/axis3-deps-v2/verdict-2026-09-14/replay-results.json`; pull ≈ $12.9).
Collector brought back into conformance:
`ERRATUM-2026-09-14-v2h1-collector-panel-drift.md`. (C) The canary floor 0.8 was never
re-derived; a HOLD would have needed a floor above 13/14 ≈ 0.9286.

**Expect at the 2026-09-21 tact** (first capture after the fix): panel 90 systems / 628
packages again, matched ~64 (not a coverage drop: the post-freeze systems are out), and
`langgraph` counted without the drift exclusion, one dependent more than the drifted query
would have returned on the same partition (its week-over-week change is not predicted).
Partition 2026-09-07 was captured with the drift and was not reconstructed. Second opinion
(Codex, blind): SLIP first, then PROMOTE 0.94 after the closure evidence; verdict record §6.
Cost this session: ≈ $12.9 one-time pull.

## 2026-09-14 — m3 implementation shipped (activation 2026-09-19)

**Record:** `METHODOLOGY-M3-2026-09-14.md` (implementation record; closes the verdict's
recall window). Code commit `128df50b`: `collectors/score_m3.py` (post-step),
`methodology/m3.json` (fingerprint `sha256:1aaae899…`), `collectors/axis3_forward_count.py`,
`collectors/axis3_canary_floor.py`; the web renders axes per snapshot version. Rights: dated
append to `RIGHTS-BASIS.md`. Canary: `CANARY-PROTOCOL-AMENDMENT-2026-09-14.md`.

**Standing instructions for the next tacts:**
- **Saturday 2026-09-19 (weekly snapshot):** first m3 snapshot; axis 3 should use cutoff
  2026-08-31. If the scoring step fails, the workflow fails before the snapshot id is minted,
  so nothing publishes half-scored.
- **First production deploy rendering the 2026-09-19 snapshot:** the canary clock starts
  (amendment); record the deploy time in this log.
- **Monday 2026-09-21 tact:** capture partition 2026-09-14 as usual (the collector captures
  the frozen 90 again: expect ~64 matched). If the 2026-09-19 snapshot has Rising systems,
  write the first-Rising disclosure record (per riser: points, reconstructed points, latest
  dependents, slope, z, veto checks, dependent-ecosystem composition from `eco_top`).
- **Every tact:** `python3 collectors/score_m3.py --verify` must pass on the latest snapshot.

**Addendum 2026-09-15 (chat audit): the canary analytic set has no code yet.**
`CANARY-PROTOCOL-AMENDMENT-2026-09-14.md` fixes the rule and says the list "is computed by
code at the reset and committed"; no such script exists. At the first production deploy that
renders the 2026-09-19 snapshot: pull weekly Google Search Console impressions per page for the
48 canary URLs over 2026-08-20 … the day before that deploy, keep the pairs in which both pages
averaged at least one impression per week, and commit the list with its query window (for
example `web/src/data/canary-analytic-set-2026-09-19.json`) in the same tact, before any
post-reset impressions are read.

## 2026-09-21 — canary clock start recorded; analytic set filed

**Clock start: 2026-09-19T11:23:39Z**, `deploy-web` on commit `17a3513b`, conclusion success.
That is the first production deploy rendering the 2026-09-19 m3 snapshot, so it closes the
standing instruction above ("record the deploy time in this log"). Verdict date: 2026-10-31.

**Analytic set filed:** `web/src/data/canary-analytic-set-2026-09-19.json`, 6 analytic pairs of
24, computed by the fixed rule over the closed baseline window 2026-08-20 to 2026-09-18 with no
post-clock data read. This closes the 2026-09-15 addendum. The pull also surfaced a collapse in
qualifying pairs (24 would have qualified at assignment) and a downward drift of the treatment
arm that these data cannot separate from regression to the mean. Both, plus a structural defect
in the normalisation window and a dated limit on what the verdict may claim, are recorded in
`CANARY-ANALYTIC-SET-2026-09-19.md`. The protocol itself is unchanged.

## 2026-09-21 — tact: partition 2026-09-14, first m3 tact, 6/6

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-09-14` ran at 06:51 UTC and its three
artifacts sat uncommitted on the working copy until this session found them. Panel **90 systems /
628 packages** again, **64/90 matched**, 12 canaries, manifest `026eaa45377a…`, job
`bqjob_r6f6c4b631fb00cb7…`. That is exactly what the 2026-09-14 verdict predicted for this tact
after the collector panel-drift fix: the panel is the frozen 90 and the lower match count is the
post-freeze systems leaving, not a coverage drop.

**Sidecar** (`--sidecar 2026-09-14`): PV2P 1148 rows, Projects 199 rows, retention tripwire
{earliest 20230410 · latest 20260914 · n 178 · rows_total 1,052,374,340,722}.

**Sanity gate** (`--check data/quarantine/axis3-deps-v2/sanity-calibration-3e51319d9817.json
--series v2h1`): 26 partitions checked; **2026-09-07 promoted CLEAN** (cov=74); 2026-09-14
PROVISIONAL per the necessarily-provisional rule (cov=64). KILL-BAR PASS, flagged exactly the two
known-bad partitions. Artifact `data/quarantine/axis3-deps-v2/sanity-check-59e0898aa91a.json`.

**Evaluation** (`--as-of 2026-09-07 --label live --gate-check sanity-check-59e0898aa91a.json`,
evaluator `axis3_v2h1_eval_2`): status EVALUATED, official cutoff **2026-09-07**, 47 voting /
6 rising, 0 unstable-vetoed. **c1 PASS · c2 PASS · c3 PASS · c4 PASS · c5 PASS · c6 PASS — 6/6.**
Artifact `data/quarantine/axis3-deps-v2/eval/v2h1-live-2026-09-07-e31a124a6157.json`.

**`score_m3.py --verify`:** files match recomputation.

**First Rising disclosure filed.** The 2026-09-19 snapshot carries two Rising systems, Qwen Code
and AgentScope, the same two the 2026-09-12 dry run named. Evidence per system, with the small
counts, the single-ecosystem dependent base and the missing citation axis stated as limits:
`FIRST-RISING-UNDER-M3-2026-09-19.md`.

**Note for the next tact.** The capture-then-leave-uncommitted pattern has now happened twice
(2026-08-17, 2026-09-21). Both times the artifacts were intact and the recovery was cheap, and
both times the tact was only finished because someone went looking. Cost this tact: capture was
already paid at 06:51, sidecar ~$0.08.

## 2026-09-28 — tact: partition 2026-09-21, 6/6

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-09-21` — panel **90 systems / 628 packages**,
**64/90 matched**, 10 canaries, manifest `026eaa45377a…`, job `bqjob_r6d0a911b3081b850…`. Same
frozen panel and match count as the 2026-09-14 partition, so no drift this week.

**Sidecar** (`--sidecar 2026-09-21`): PV2P 1150 rows, Projects 4192 rows, retention tripwire
{earliest 20230410 · latest 20260921 · n 179 · rows_total 1,060,613,381,352}.

**Sanity gate** (same calibration, `--series v2h1`): 27 partitions checked; **2026-09-14 promoted
CLEAN** (cov=64); 2026-09-21 PROVISIONAL (cov=64). KILL-BAR PASS, flagged exactly the two
known-bad partitions. Artifact `data/quarantine/axis3-deps-v2/sanity-check-dac1cf338243.json`.

**Evaluation** (`--as-of 2026-09-14 --label live`, evaluator `axis3_v2h1_eval_2`): status
EVALUATED, official cutoff **2026-09-14**, 48 voting / 8 rising, 0 unstable-vetoed.
**c1–c6 PASS — 6/6.** Artifact `data/quarantine/axis3-deps-v2/eval/v2h1-live-2026-09-14-043e04997d11.json`.

**`score_m3.py --verify`:** files match recomputation.

**Tranche.** Not run in this tact: since the 2026-09-20 amendment `activation_tranche.py` needs
`--size N` from the capacity dry run; routed to a separate session. Artifacts committed in the same
tact (the capture-then-leave-uncommitted pattern of 08-17 and 09-21 did not repeat).

## 2026-10-05 — tact: partition 2026-09-28, 6/6; score_m3 --verify DRIFT (1 system)

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-09-28` — panel **90 systems / 628 packages**,
**64/90 matched**, 10 canaries, manifest `026eaa45377a…`, job `bqjob_r6800042e81d74470…`. Same
frozen panel and match count as the two previous partitions.

**Sidecar** (`--sidecar 2026-09-28`): PV2P 1154 rows, Projects 4227 rows, retention tripwire
{earliest 20230410 · latest 20260928 · n 180 · rows_total 1,068,869,495,761}.

**Sanity gate** (same calibration, `--series v2h1`): **2026-09-21 promoted CLEAN** (cov=64);
2026-09-28 PROVISIONAL (cov=64). KILL-BAR PASS, flagged exactly the two known-bad partitions.
Artifact `data/quarantine/axis3-deps-v2/sanity-check-e916ba393abf.json`.

**Evaluation** (`--as-of 2026-09-21 --label live`, evaluator `axis3_v2h1_eval_2`): status
EVALUATED, official cutoff **2026-09-21**, 48 voting / 7 rising, 0 unstable-vetoed.
**c1–c6 PASS — 6/6.** Artifact `data/quarantine/axis3-deps-v2/eval/v2h1-live-2026-09-21-8f9b00d8ae3c.json`.

**`score_m3.py --verify`: DRIFT** on the 2026-10-03 snapshot (4 files). One system differs:
`e_MB6DQ5PDDKH` (Kokoro-82M) — published `deps_direct_dependents_momentum.cohort_z` −0.674,
recomputation 0.0 → momentum 46.6 published vs 50.8 recomputed; percentile swaps with
`e_R2KZCZM6TGV` (36↔29). Files: `data/snapshots/2026-10-03/snapshot.json`, the two entity cards,
`data/history/e_MB6DQ5PDDKH.jsonl`. Not caused by this tact's capture: `observation_rows` drops rows
captured after the snapshot's `captured_at` (2026-10-04T02:32Z), and the new sanity artifact is
uncommitted, so `sanity_as_of` cannot see it. Candidates not checked here: the 6ac880704 card repair
(run crossing 00:00 UTC), the October census activation (b160809ce). The published snapshot is left
untouched (immutable); diagnosis routed to a separate session.

## 2026-10-12 — tact: partition 2026-10-05, 6/6; score_m3 --verify DRIFT (same known case)

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-10-05` — panel **90 systems / 628 packages**,
**64/90 matched**, 10 canaries, manifest `026eaa45377a…`, job `bqjob_r1e9b93d4aef93e09…` (6 min 13 s).
Same frozen panel and match count as the three previous partitions. The partition is dated before
the m4 activation (2026-10-10), so it uses the v2h.1 mapping (METHODOLOGY-M4 §4: the switch follows
the partition date).

**Sidecar** (`--sidecar 2026-10-05`): PV2P 1154 rows, Projects 4244 rows, retention tripwire
{earliest 20230410 · latest 20261005 · n 181 · rows_total 1,077,185,065,428}.

**Sanity gate** (same calibration, `--series v2h1`): 29 partitions checked; **2026-09-28 promoted
CLEAN** (cov=64); 2026-10-05 PROVISIONAL (cov=64). KILL-BAR PASS, flagged exactly the two
known-bad partitions. Artifact `data/quarantine/axis3-deps-v2/sanity-check-375341ddb0de.json`.

**Evaluation** (`--as-of 2026-09-28 --label live`, evaluator `axis3_v2h1_eval_2`): status
EVALUATED, official cutoff **2026-09-28**, 48 voting / 7 rising, 0 unstable-vetoed.
**c1–c6 PASS — 6/6.** Rising set vs the 2026-09-21 evaluation: MuJoCo in, OpenCode out, six kept.
Artifact `data/quarantine/axis3-deps-v2/eval/v2h1-live-2026-09-28-c517699fa382.json`.

**`score_m3.py --verify`: DRIFT** on the latest published snapshot, 2026-10-03 (same 4 files as the
2026-10-05 tact). Recomputation differs in exactly the case of
`ERRATUM-2026-10-05-axis3-two-member-rounding.md`: Kokoro-82M (`e_MB6DQ5PDDKH`) axis-3 `cohort_z`
-0.674 published vs 0.0, momentum 46.6 vs 50.8, and the FLUX.1 (`e_R2KZCZM6TGV`) percentile 36 vs 29;
no other record, no snapshot-level field. The erratum states that on a platform other than the one
that built a snapshot `--verify` can show this drift for a two-member cohort, and that the exact
arithmetic ships as a PATCH version from the 2026-10-17 snapshot. Nothing new; the published
snapshot is untouched.

**m4 check.** No record in `governance/` or `methodology/` changes a tact command. METHODOLOGY-M4
§7: "m3 keeps `score_m3.py --verify` over 2026-09-19 … 2026-10-03"; `score_m3.py` is the same
entrypoint for m4 snapshots dated 2026-10-10 and later. No such snapshot exists yet (see below), so
verify ran on 2026-10-03. Next tact: the partition 2026-10-12 is the first one captured under the m4
mapping (`panel_for_partition` switches at 2026-10-10).

**Off-tact finding.** The weekly snapshot run for 2026-10-10 (the first m4 snapshot, run
38052906586) failed: "11 seeded repositories are gone on GitHub (REST 404/410/451)". The latest
published snapshot is still 2026-10-03; the feed and capture-freshness checks on the repository
are alerting (feed.json 8 days old, newest archive snapshot over budget). Not part of this tact and
not touched; uncommitted edits in `.github/workflows/weekly-snapshot.yml`, `collectors/gh_graphql.py`
and `collectors/owner_classify.py` in the working tree belong to another session and are not in
this commit. Artifacts of this tact are committed in the same tact.

## 2026-10-19 — tact: partition 2026-10-12, first m4 partition, 6/6; score_m3 --verify PASS

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-10-12` — panel manifest `026eaa45377a…`
(90 systems / 628 packages + 12 canaries), job `bqjob_r1b2b94d08593563b_000001a1531f8331_1`.
The partition is dated after the m4 activation (2026-10-10), so `panel_for_partition` maps only
admitted packages: **57/79 matched**, 10 canaries. The drop from 64/90 is the mapping switch
(METHODOLOGY-M4 §4), not a data loss.

**Sidecar** (`--sidecar 2026-10-12`): PV2P 1154 rows, Projects 4457 rows, retention tripwire
{earliest 20230410 · latest 20261012 · n 182 · rows_total 1,085,558,261,849}.

**Sanity gate** (same calibration, `--series v2h1`): 30 partitions checked; **2026-10-05 promoted
CLEAN** (cov=64); 2026-10-12 PROVISIONAL (cov=57). KILL-BAR PASS, flagged exactly the two
known-bad partitions. Artifact `data/quarantine/axis3-deps-v2/sanity-check-c2ee6b575d7d.json`.

**Evaluation** (`--as-of 2026-10-05 --label live`, evaluator `axis3_v2h1_eval_2`): status
EVALUATED, official cutoff **2026-10-05**, 48 voting / 8 rising, 1 unstable vetoed.
**c1–c6 PASS — 6/6.** Rising set vs the 2026-09-28 evaluation: Strands Agents (`e_3K17NV4B0JF`)
and CAMEL (`e_VBBNJDDB0DA`) in; Unsloth (`e_J16JY8N155H`) out by the one-way fragility veto;
six kept. Artifact `data/quarantine/axis3-deps-v2/eval/v2h1-live-2026-10-05-f76e61bc5198.json`.

**`score_m3.py --verify`: PASS** — "files match recomputation". The two-member rounding drift of
the 2026-10-05 and 2026-10-12 tacts is gone; snapshots 2026-10-10 and 2026-10-17 now exist.

**Next tact:** partition 2026-10-19; the first m4 partition 2026-10-12 becomes eligible for CLEAN.
Observation files `data/observations/2026-10-19/` and the artifacts above are committed in this tact.

## 2026-10-26 — tact: partition 2026-10-19, caught-up panel, 6/6; score_m3 --verify PASS

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-10-19` — panel manifest `026eaa45377a…`
(90 systems / 628 frozen packages + 12 canaries); the partition is mapped through the value-blind
panel catch-up of 1c465c7d6a, so **1200/2432 matched**, 10 canaries. The jump from 57/79 is the
catch-up (more admitted packages), not a change of the frozen panel.

**Operational incident.** The first live query (`bqjob_r7799fbece0e08c05_000001a177e4bb18_1`) ran
37 min 16 s in BigQuery (578.5 GB billed). The collector's 600 s client wait killed the client while
the job kept running. After the job finished, the same command returned the cached result in 3 s
(0 bytes billed, `bqjob_r109f99af3a851b19_000001a178074045_1`): one billing for the tact. Fix in the
same commit: the client wait for live queries is `BQ_QUERY_TIMEOUT_S = 3600`; query text, byte
ceilings and results are unchanged; collector tests pass.

**Sidecar** (`--sidecar 2026-10-19`): PV2P 1154 rows, Projects 4477 rows, retention tripwire
{earliest 20230410 · latest 20261019 · n 183 · rows_total 1,093,843,533,891}.

**Sanity gate** (same calibration, `--series v2h1`): 31 partitions checked; **2026-10-12 promoted
CLEAN** (cov=57); 2026-10-19 PROVISIONAL (cov=1200). KILL-BAR PASS, flagged exactly the two
known-bad partitions. Artifact `data/quarantine/axis3-deps-v2/sanity-check-99573636c5cb.json`.

**Evaluation** (`--as-of 2026-10-12 --label live`, evaluator `axis3_v2h1_eval_2`): status
EVALUATED, official cutoff **2026-10-12**, 47 voting / 7 rising, 0 unstable vetoed.
**c1–c6 PASS — 6/6.** Rising set vs the 2026-10-05 evaluation: Unsloth (`e_J16JY8N155H`) back in;
Strands Agents (`e_3K17NV4B0JF`) and CAMEL (`e_VBBNJDDB0DA`) out; six kept. Artifact
`data/quarantine/axis3-deps-v2/eval/v2h1-live-2026-10-12-849975d3362a.json`.

**`score_m3.py --verify`: PASS** — "files match recomputation".

**Next tact:** partition 2026-10-26; 2026-10-19 (first caught-up partition, cov=1200) becomes
eligible for CLEAN — check that the sanity calibration still classifies it on coverage, not as a
step change. Observation files `data/observations/2026-10-26/` and the artifacts above are
committed in this tact.

## 2026-11-02 — tact: partition 2026-10-26, caught-up panel, 6/6; score_m3 --verify PASS

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-10-26` — panel manifest `026eaa45377a…`
(90 systems / 628 frozen packages + 12 canaries): **1206/2432 matched**, 10 canaries
(`bqjob_r2ed7a5665850aeb1_000001a19bb8e8c5_1`). Coverage holds at the caught-up level (1200 → 1206).

**Sidecar** (`--sidecar 2026-10-26`): PV2P 1155 rows, Projects 4480 rows, retention tripwire
{earliest 20230410 · latest 20261026 · n 184 · rows_total 1,102,314,867,473}.

**Sanity gate** (same calibration, `--series v2h1`): 32 partitions checked; **2026-10-19 promoted
CLEAN** (cov=1200) — the calibration classified the caught-up partition on coverage, not as a step
change; 2026-10-26 PROVISIONAL (cov=1206). KILL-BAR PASS, flagged exactly the two known-bad
partitions. Artifact `data/quarantine/axis3-deps-v2/sanity-check-d3754dff9529.json`.

**Evaluation** (`--as-of 2026-10-19 --label live`, evaluator `axis3_v2h1_eval_2`): status
EVALUATED, official cutoff **2026-10-19**, 47 voting / 9 rising, 0 unstable vetoed.
**c1–c6 PASS — 6/6.** Rising set vs the 2026-10-12 evaluation: Strands Agents (`e_3K17NV4B0JF`),
CAMEL (`e_VBBNJDDB0DA`) and `e_SV60T2QMXGE` in; `e_X33782S1M13` out; six kept. Artifact
`data/quarantine/axis3-deps-v2/eval/v2h1-live-2026-10-19-6291942c176a.json`.

**`score_m3.py --verify`: PASS** — "files match recomputation".

**Next tact:** partition 2026-11-02; 2026-10-26 becomes eligible for CLEAN.

## 2026-11-12 — tact: partition 2026-11-02 (late: the 2026-11-09 tact was missed), 6/6; score_m3 --verify PASS

**Late tact.** The weekly tact due 2026-11-09 did not run; `axis-staleness-check` flagged 9 days on
2026-11-11. This tact captures the partition that tact would have captured (2026-11-02); no partition
is skipped. Files land under `data/observations/2026-11-12/`.

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-11-02` — panel manifest `026eaa45377a…`
(90 systems / 628 frozen packages + 12 canaries): **1208/2432 matched**, 10 canaries
(`bqjob_r63be485d7ebb1599_000001a1cfd9f646_1`). Coverage holds at the caught-up level (1206 → 1208).

**Sidecar** (`--sidecar 2026-11-02`): PV2P 1155 rows, Projects 4614 rows. The retention tripwire
values were not printed by this run and are not recorded here.

**Sanity gate** (same calibration `sanity-calibration-3e51319d9817.json`, `--series v2h1`): 33 partitions
checked; **2026-10-26 promoted CLEAN** (cov=1206); 2026-11-02 PROVISIONAL (cov=1208). KILL-BAR PASS,
flagged exactly the two known-bad partitions. Artifact
`data/quarantine/axis3-deps-v2/sanity-check-788c1364ad04.json`.

**Evaluation** (`--as-of 2026-10-26 --label live`, evaluator `axis3_v2h1_eval_2`): status
EVALUATED, official cutoff **2026-10-26**, 48 voting / 8 rising, 0 unstable vetoed.
**c1–c6 PASS — 6/6.** Rising set vs the 2026-10-19 evaluation: `e_Z7YDNC4F139` in;
`e_JA1TAYFFAHR` and `e_JBM5J6NVTF7` out; seven kept. Artifact
`data/quarantine/axis3-deps-v2/eval/v2h1-live-2026-10-26-46448ac54749.json`.

**`score_m3.py --verify`: PASS** — "files match recomputation".

**Next tact:** Monday 2026-11-16, partition 2026-11-09; 2026-11-02 becomes eligible for CLEAN.

## 2026-11-16 — tact: partition 2026-11-09, 6/6; score_m3 --verify PASS

On schedule (weekly ritual). Files land under `data/observations/2026-11-16/`.

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-11-09` — panel manifest `026eaa45377a…`
(90 systems / 628 frozen packages + 12 canaries): **1210/2432 matched**, 10 canaries
(`bqjob_r739b43d72d11de28_000001a1e35aadec_1`, ~40 min, in line with 2026-11-12). Coverage
1208 → 1210.

**Sidecar** (`--sidecar 2026-11-09`): PV2P 1155 rows, Projects 4619 rows. Retention tripwire:
earliest 20230410, latest 20261109, n 186.

**Sanity gate** (calibration `sanity-calibration-3e51319d9817.json`, `--series v2h1`): 34 partitions
checked; **2026-11-02 promoted CLEAN** (cov=1208); 2026-11-09 PROVISIONAL (cov=1210). KILL-BAR PASS,
flagged exactly the two known-bad partitions. Artifact
`data/quarantine/axis3-deps-v2/sanity-check-b431fff8ba2d.json`.

**Evaluation** (`--as-of 2026-11-02 --label live`, evaluator `axis3_v2h1_eval_2`): status
EVALUATED, official cutoff **2026-11-02**, 48 voting / 7 rising, 1 unstable vetoed
(`e_J16JY8N155H`, one-way fragility: LOO flip or robust-sign disagreement).
**c1–c6 PASS — 6/6.** Rising set vs the 2026-10-26 evaluation: none in; `e_J16JY8N155H` out
(the veto); seven kept. Artifact
`data/quarantine/axis3-deps-v2/eval/v2h1-live-2026-11-02-6edafe5b0058.json`.

**`score_m3.py --verify`: PASS** — "files match recomputation".

**Next tact:** Monday 2026-11-23, partition 2026-11-16; 2026-11-09 becomes eligible for CLEAN.

## 2026-11-23 — tact: partition 2026-11-16, 6/6; score_m3 --verify PASS

On schedule (weekly ritual). Files land under `data/observations/2026-11-23/`.

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-11-16` — panel manifest `026eaa45377a…`
(90 systems / 628 frozen packages + 12 canaries): **1207/2432 matched**, 10 canaries
(`bqjob_r71251b0050b569ae_000001a20836d7a3_1`, ~51 min). Manifest
`deps_v2h1-2026-11-16-manifest.json`: `captured_at` 2026-11-23T12:33:51Z, `partition_day`
2026-11-16, upstream SnapshotAt 2026-11-16 21:01:07, observations sha256 `5ce02f48b9bb…`.
Coverage 1210 → 1207.

**Sidecar** (`--sidecar 2026-11-16`): PV2P 1156 rows, Projects 4620 rows. Retention tripwire:
earliest 20230410, latest 20261116, n 187.

**Sanity gate** (calibration `sanity-calibration-3e51319d9817.json`, `--series v2h1`): 35 partitions
checked; **2026-11-09 promoted CLEAN** (cov=1210); 2026-11-16 PROVISIONAL (cov=1207). KILL-BAR PASS,
flagged exactly the two known-bad partitions. Artifact
`data/quarantine/axis3-deps-v2/sanity-check-4ea14ad0e01c.json`.

**Evaluation** (`--as-of 2026-11-09 --label live`, evaluator `axis3_v2h1_eval_2`): status
EVALUATED, official cutoff **2026-11-09**, 48 voting / 7 rising, 1 unstable vetoed
(`e_J16JY8N155H`, same as 2026-11-02). **c1–c6 PASS — 6/6.** Rising set identical to the
2026-11-02 evaluation (none in, none out). Artifact
`data/quarantine/axis3-deps-v2/eval/v2h1-live-2026-11-09-090e72ee3197.json`.

**`score_m3.py --verify`: PASS** — "files match recomputation".

**Next tact:** Monday 2026-11-30, partition 2026-11-23; 2026-11-16 becomes eligible for CLEAN.

## 2026-11-30 — tact: partition 2026-11-23, 6/6; score_m3 --verify PASS

On schedule (weekly ritual; run over SSH from the home server on the laptop's Evidaxis copy). Files land under `data/observations/2026-11-30/`.

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-11-23` — panel manifest `026eaa45377a…`
(90 systems / 628 frozen packages + 12 canaries): **1207/2432 matched**
(`bqjob_r238bc51523908d93_000001a22e82436b_1`, ~41 min). Manifest
`deps_v2h1-2026-11-23-manifest.json`: `captured_at` 2026-11-30T22:51:57Z, `partition_day`
2026-11-23, upstream SnapshotAt 2026-11-23 21:00:54, observations sha256 `522a509cf60a…`.
Coverage 1207 → 1207. A first attempt the same evening failed before any query (`bq` not on the
non-login SSH PATH); it wrote nothing to the tree and was re-run with `/opt/homebrew/bin` on PATH.

**Sidecar** (`--sidecar 2026-11-23`): PV2P 1156 rows, Projects 4623 rows. Retention tripwire:
earliest 20230410, latest 20261123, n 188.

**Sanity gate** (calibration `sanity-calibration-3e51319d9817.json`, `--series v2h1`): 36 partitions
checked; **2026-11-16 promoted CLEAN** (cov=1207); 2026-11-23 PROVISIONAL (cov=1207). KILL-BAR PASS,
flagged exactly the two known-bad partitions. Artifact
`data/quarantine/axis3-deps-v2/sanity-check-d632363b3a7f.json`.

**Evaluation** (`--as-of 2026-11-16 --label live`, evaluator `axis3_v2h1_eval_2`): status
EVALUATED, official cutoff **2026-11-16**, 48 voting / 7 rising, 1 unstable vetoed
(`e_J16JY8N155H`, same as 2026-11-09). **c1–c6 PASS — 6/6.** Rising set identical to the
2026-11-09 evaluation (none in, none out). Artifact
`data/quarantine/axis3-deps-v2/eval/v2h1-live-2026-11-16-5e30e834142c.json`.

**`score_m3.py --verify`: PASS** — "files match recomputation".

**Next tact:** Monday 2026-12-07, partition 2026-11-30; 2026-11-23 becomes eligible for CLEAN.

## 2026-12-07 — tact: partition 2026-11-30, 6/6; score_m3 --verify PASS

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-11-30` — panel manifest `026eaa45377a…`
(90 systems / 628 frozen packages + 12 canaries): **1207/2432 matched**
(`bqjob_r68e35fc1501bd8e4_000001a24fbcc0da_1`, ~51 min). Manifest
`deps_v2h1-2026-11-30-manifest.json`: `captured_at` 2026-12-07T09:52:55Z, `partition_day`
2026-11-30, upstream SnapshotAt 2026-11-30 21:00:59, observations sha256 `358dd67bcc7e…`.
Coverage 1207 → 1207. First tact run from the Mac mini with its own BigQuery login.

**Sidecar** (`--sidecar 2026-11-30`): PV2P 1156 rows, Projects 4619 rows. Retention tripwire:
earliest 20230410, latest 20261130, n 189.

**Sanity gate** (calibration `sanity-calibration-3e51319d9817.json`, `--series v2h1`): 37 partitions
checked; **2026-11-23 promoted CLEAN** (cov=1207); 2026-11-30 PROVISIONAL (cov=1207). KILL-BAR PASS,
flagged exactly the two known-bad partitions. Artifact
`data/quarantine/axis3-deps-v2/sanity-check-40287f4cca94.json`.

**Evaluation** (`--as-of 2026-11-23 --label live`, evaluator `axis3_v2h1_eval_2`): status
EVALUATED, official cutoff **2026-11-23**, 48 voting / 6 rising, 1 unstable vetoed
(`e_J16JY8N155H`, same as 2026-11-16). **c1–c6 PASS — 6/6.** Artifact
`data/quarantine/axis3-deps-v2/eval/v2h1-live-2026-11-23-4f2831398a08.json`.

**Rising 7 → 6 is a lookup effect, not a change in the series.** `e_M5SCCQPBZ89` (Microsoft Agent
Framework) left the set with slope 0.0908 (0.0911 a week earlier) and latest 71 (unchanged). Its cohort
became `unknown` and its within-cohort z fell from 3.0 to 0.0, because the evaluator reads cohorts from
the site snapshot and the entity is absent from the snapshots of 2026-11-21, 2026-11-28 and 2026-12-05.
It is not listed in `dropped.json` for 2026-11-21. Between 2026-11-07 and 2026-12-05 twenty entities
left the snapshot with no `dropped.json` record, among them onnxruntime, Olive and GPT-SoVITS. Cause not
established in this tact; no data or code was changed for it.

**`score_m3.py --verify`: PASS** — "files match recomputation".

**Next tact:** Monday 2026-12-14, partition 2026-12-07; 2026-11-30 becomes eligible for CLEAN.

## 2026-12-14 — tact: partition 2026-12-07, 6/6; score_m3 --verify PASS

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-12-07` — panel manifest `026eaa45377a…`
(90 systems / 628 frozen packages + 12 canaries): **1207/2432 matched**
(`bqjob_rdb4dd108a318ab4_000001a273d405e1_1`, ~40 min, Mac mini). Manifest
`data/observations/2026-12-14/deps_v2h1-2026-12-07-manifest.json`: `captured_at` 2026-12-14T09:52:57Z,
`partition_day` 2026-12-07, upstream SnapshotAt 2026-12-07 21:01:04, observations sha256 `52d46d8866fe…`.
Coverage 1207 → 1207.

**Sidecar** (`--sidecar 2026-12-07`): PV2P 1157 rows, Projects 4819 rows. Retention tripwire:
earliest 20230410, latest 20261207, n 190.

**Sanity gate** (calibration `sanity-calibration-3e51319d9817.json`, `--series v2h1`): 38 partitions
checked; **2026-11-30 promoted CLEAN** (cov=1207); 2026-12-07 PROVISIONAL (cov=1207). KILL-BAR PASS,
flagged exactly the two known-bad partitions. Artifact
`data/quarantine/axis3-deps-v2/sanity-check-e03a34909ff9.json`.

**Evaluation** (`--as-of 2026-11-30 --label live`): status EVALUATED, official cutoff **2026-11-30**,
48 voting / 6 rising (`e_03QFRGK7VQX`, `e_3K17NV4B0JF`, `e_97SYW64PA3G`, `e_SV60T2QMXGE`,
`e_VBBNJDDB0DA`, `e_Z7YDNC4F139`). **c1–c6 PASS — 6/6.** Artifact
`data/quarantine/axis3-deps-v2/eval/v2h1-live-2026-11-30-668bf643e7a0.json`.

**`score_m3.py --verify`: PASS** — "files match recomputation".

**Next tact:** Monday 2026-12-21, partition 2026-12-14; 2026-12-07 becomes eligible for CLEAN.

## 2026-12-23 — tact: partition 2026-12-14, 6/6; score_m3 --verify PASS; query ceiling amended

**Operational incident.** On 2026-12-22 the capture stopped at the 600 GB ceiling: the query needs
610,436,907,008 bytes. Nothing was billed or captured. The ceiling was raised to 1,000 GB by
`AXIS3-DEPS-V2H1-CEILING-AMENDMENT-2026-12-23.md` before the capture; query text and panel unchanged.
Same commit: the collector now reports the BigQuery error text (it goes to stdout, not stderr).

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-12-14` — panel manifest `026eaa45377a…`
(90 systems / 628 frozen packages + 12 canaries): **1220/2432 matched**, 10 canaries
(`bqjob_r4969ef904a6b9749_000001a2a08033ab_1`, 610.4 GB billed, ~40 min, Mac mini). Manifest
`data/observations/2026-12-23/deps_v2h1-2026-12-14-manifest.json`: `captured_at` 2026-12-23T02:04:34Z,
`partition_day` 2026-12-14, upstream SnapshotAt 2026-12-14 21:00:58, observations sha256 `5fbdfe9d0e22…`.
Coverage 1207 → 1220.

**Sidecar** (`--sidecar 2026-12-14`, run on 2026-12-22): PV2P 1160 rows, Projects 4830 rows. Retention
tripwire: earliest 20230410, latest 20261221, n 192.

**Sanity gate** (calibration `sanity-calibration-3e51319d9817.json`, `--series v2h1`): 39 partitions
checked; **2026-12-07 promoted CLEAN** (cov=1207); 2026-12-14 PROVISIONAL (cov=1220). KILL-BAR PASS,
flagged exactly the two known-bad partitions. Artifact
`data/quarantine/axis3-deps-v2/sanity-check-cca7917760c5.json`.

**Evaluation** (`--as-of 2026-12-07 --label live`): status EVALUATED, official cutoff **2026-12-07**,
48 voting / 6 rising (`e_03QFRGK7VQX`, `e_3K17NV4B0JF`, `e_97SYW64PA3G`, `e_SV60T2QMXGE`, `e_VBBNJDDB0DA`, `e_Z7YDNC4F139`). **c1–c6 PASS — 6/6.** Artifact
`data/quarantine/axis3-deps-v2/eval/v2h1-live-2026-12-07-521eb1845721.json`.

**`score_m3.py --verify`: PASS** — "files match recomputation".

**Next tact:** Monday 2026-12-28, partition 2026-12-21; 2026-12-14 becomes eligible for CLEAN.

## 2026-12-28 — tact: partition 2026-12-21 captured; sanity gate KILL-BAR FAIL, evaluation withheld

**Capture.** `t2_deps_v2h1_collect.py --snapshot 2026-12-21` — panel manifest `026eaa45377a…`
(90 systems / 628 frozen packages + 12 canaries): **1218/2432 matched**, 10 canaries
(`bqjob_r1f79b343fc49492f_000001a2bc07bdf5_1`, ~40 min, Mac mini). Manifest
`data/observations/2026-12-28/deps_v2h1-2026-12-21-manifest.json`: `captured_at` 2026-12-28T10:22:16Z,
`partition_day` 2026-12-21, upstream SnapshotAt 2026-12-21 21:01:17, observations sha256 `adf6049a5097…`.
Coverage 1220 → 1218.

**Sidecar** (`--sidecar 2026-12-21`): PV2P 1163 rows, Projects 4840 rows. Retention tripwire:
earliest 20230410, latest 20261221, n 192.

**Sanity gate** (calibration `sanity-calibration-3e51319d9817.json`, `--series v2h1`): 40 partitions
checked; 2026-12-14 reads CLEAN (cov=1220), 2026-12-21 PROVISIONAL (cov=1218). **KILL-BAR FAIL**:
flagged 2026-06-11, 2026-06-15 and also **2026-10-12**, CLEAN in every earlier tact.
The 2026-10-12 data did not change (matched 57). The relative-coverage rule compares each partition with
0.90 × the median of the whole series, and that median moved from 63 to 64 as partitions of the larger m4
panel accumulated: 57 ≥ 56.7 before, 57 < 57.6 now. Left as is, the same rule will reject every
pre-m4 partition once m4 partitions become the majority.

**Evaluation withheld.** The evaluator ran on the failed gate; its output and the gate artifact are kept
outside the repository and are not an official cutoff. The last official cutoff stays **2026-12-07**.
`score_m3.py --verify`: PASS — "files match recomputation".

**Open:** an amendment that computes the reference median within a panel epoch (pre-m4 / m4), then a
re-run of the gate and the evaluation for cutoff 2026-12-14, before the Saturday snapshot 2027-01-02.

**Next tact:** Monday 2027-01-04, partition 2026-12-28.

## 2026-12-28 — amendment: coverage median per panel epoch; gate PASS, evaluation for 2026-12-14, 6/6

**Amendment.** `AXIS3-DEPS-V2H1-COVERAGE-MEDIAN-AMENDMENT-2026-12-28.md` closes the open item of the entry
above. The relative-coverage rule now compares a partition with the median of its own panel epoch, read from
`panel_manifest_sha256` in the capture manifest. The factor 0.90 and the calibration are unchanged.

**Correction to the entry above.** It called 2026-10-12 a pre-m4 partition. It is the first m4 partition
(entry of 2026-10-19), captured one week before the panel catch-up. The series has three epochs, not two:
27 / 1 / 10 reference partitions with medians 63 / 57 / 1207.

**Sanity gate** (`data_sanity_gate_2`, calibration `sanity-calibration-3e51319d9817.json`,
`--series v2h1`): 40 partitions checked; **2026-12-14 promoted CLEAN** (cov=1220); 2026-10-12 CLEAN again
(cov=57); 2026-12-21 PROVISIONAL (cov=1218). KILL-BAR PASS, flagged exactly the two known-bad partitions.
Artifact `data/quarantine/axis3-deps-v2/sanity-check-ebcd8c99de0a.json`.

**Evaluation** (`--as-of 2026-12-14 --label live`): status EVALUATED, official cutoff **2026-12-14**,
50 voting / 6 rising (`e_3K17NV4B0JF`, `e_97SYW64PA3G`, `e_M5SCCQPBZ89`, `e_SV60T2QMXGE`,
`e_VBBNJDDB0DA`, `e_Z7YDNC4F139`), 1 unstable vetoed (`e_J16JY8N155H`). **c1–c6 PASS — 6/6.** Rising set vs
the 2026-12-07 evaluation: `e_M5SCCQPBZ89` in, `e_03QFRGK7VQX` out, five kept. The withheld run on the failed
gate had the same voting count and rising set. Artifact
`data/quarantine/axis3-deps-v2/eval/v2h1-live-2026-12-14-2a846e12fcf6.json`.

**`score_m3.py --verify`: PASS** — "files match recomputation".

**Next tact:** Monday 2027-01-04, partition 2026-12-28; 2026-12-21 becomes eligible for CLEAN.
