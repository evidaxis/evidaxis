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
  snapshot_id: 1369d5074de2
  captured_at: 2026-12-12T03:41:23+00:00
  period: 2026-w50
  momentum: 39.5
  percentile: 31
  confidence: medium
  axes_present: ["github_commit_velocity", "deps_direct_dependents_momentum"]
  convergent_axes: ["github_commit_velocity"]
  rising: false
  status: calibration
  axes:
    github_commit_velocity: {"slope": 0.06115808300968704, "cohort_z": 1.05, "recent_weekly_commits": 1177.8, "stars_not_scored": 98689}
    openalex_citation_momentum: {"status": "present", "slope": 2.0660326236453668, "cohort_z": null, "total_citations": 12092, "by_year": {"2026": 8207, "2025": 3002, "2024": 832, "2023": 48, "2022": 1, "2019": 1, "2017": 1}, "proxy": null}
    deps_direct_dependents_momentum: {"status": "scored", "slope": 0.004145, "theil_sen": 0.004715, "cohort_z": -2.723, "latest": 155, "points": 34, "points_reconstructable": 15, "as_of_partition": "2026-11-23", "unstable": false, "rising_vote": false}
note: "paper_ref: 2309.06180; incumbent (calibration); batch#01 2026-07-01 (taxonomy v1, provisional, not-yet-deployed)"
---

# vLLM

Evidaxis measures **vLLM** on methodology m5. Momentum 39.5/100; 2 axes present, 1 axes converging.

This axis measures the trajectory of a system's own packages: declared in its own tree, published under that name, and not attributed by deps.dev to another repository. A package with no repository link is unverified and stays. The self-name exclusion list is fixed at the v2h.1 panel. Systems with no admitted package are not measured on this axis. Points that cannot be derived exactly are withheld, and the series restarts after a withheld point.
