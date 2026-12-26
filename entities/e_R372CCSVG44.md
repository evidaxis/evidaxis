---
schema_ver: 1.0
entity_id: e_R372CCSVG44
entity_type: repo
name: "vLLM"
slug: vllm
homepage: "https://vllm.ai"
ids:
  github_repo: "vllm-project/vllm"
  openalex_work_ids: ["W4387321091"]
classification:
  domain: ai
  industry: ml-infrastructure
  sub_niche: llm-inference-serving
score:  # DERIVED — never edited by hand; rebuilt from data each snapshot
  methodology_version: m5
  snapshot_id: 91e7df2d4d9b
  captured_at: 2026-12-26T03:50:47+00:00
  period: 2026-w52
  momentum: 38.1
  percentile: 0
  confidence: medium
  axes_present: ["github_commit_velocity", "deps_direct_dependents_momentum"]
  convergent_axes: []
  rising: false
  status: calibration
  axes:
    github_commit_velocity: {"slope": 0.061069977527187166, "cohort_z": 0.899, "recent_weekly_commits": 1268.4, "stars_not_scored": 99604}
    openalex_citation_momentum: {"status": "present", "slope": 2.028007029777277, "cohort_z": null, "total_citations": 13351, "by_year": {"2026": 9434, "2025": 3022, "2024": 842, "2023": 49, "2022": 2, "2019": 1, "2017": 1}, "proxy": null}
    deps_direct_dependents_momentum: {"status": "scored", "slope": 0.003701, "theil_sen": 0.003252, "cohort_z": -2.804, "latest": 154, "points": 36, "points_reconstructable": 15, "as_of_partition": "2026-12-07", "unstable": false, "rising_vote": false}
note: "paper_ref: 2309.06180; incumbent (calibration); batch#01 2026-07-01 (taxonomy v1, provisional, not-yet-deployed)"
---

# vLLM

Evidaxis measures **vLLM** on methodology m5. Momentum 38.1/100; 2 axes present, 0 axes converging.

This axis measures the trajectory of a system's own packages: declared in its own tree, published under that name, and not attributed by deps.dev to another repository. A package with no repository link is unverified and stays. The self-name exclusion list is fixed at the v2h.1 panel. Systems with no admitted package are not measured on this axis. Points that cannot be derived exactly are withheld, and the series restarts after a withheld point.
