---
schema_ver: 1.0
entity_id: e_77AC6K7XEWB
entity_type: repo
name: "SGLang"
slug: sglang
homepage: "https://sglang.io"
ids:
  github_repo: "sgl-project/sglang"
  openalex_work_ids: ["W4415797413"]
classification:
  domain: ai
  industry: ml-infrastructure
  sub_niche: llm-inference-serving
score:  # DERIVED — never edited by hand; rebuilt from data each snapshot
  methodology_version: m5
  snapshot_id: 91e7df2d4d9b
  captured_at: 2026-12-26T03:50:47+00:00
  period: 2026-w52
  momentum: 53.7
  percentile: 69
  confidence: medium
  axes_present: ["github_commit_velocity", "deps_direct_dependents_momentum"]
  convergent_axes: []
  rising: false
  status: tracked
  axes:
    github_commit_velocity: {"slope": 0.04762489101289635, "cohort_z": 0.586, "recent_weekly_commits": 949.1, "stars_not_scored": 40213}
    openalex_citation_momentum: {"status": "present", "slope": 2.748584112646601, "cohort_z": null, "total_citations": 2982, "by_year": {"2026": 2427, "2025": 487, "2024": 66, "2023": 1, "2017": 1}, "proxy": null}
    deps_direct_dependents_momentum: {"status": "scored", "slope": 0.024009, "theil_sen": 0.021753, "cohort_z": 0.0, "latest": 16, "points": 36, "points_reconstructable": 15, "as_of_partition": "2026-12-07", "unstable": false, "rising_vote": false}
note: "paper_ref: 2312.07104; batch#01 2026-07-01 (taxonomy v1, provisional, not-yet-deployed)"
---

# SGLang

Evidaxis measures **SGLang** on methodology m5. Momentum 53.7/100; 2 axes present, 0 axes converging.

This axis measures the trajectory of a system's own packages: declared in its own tree, published under that name, and not attributed by deps.dev to another repository. A package with no repository link is unverified and stays. The self-name exclusion list is fixed at the v2h.1 panel. Systems with no admitted package are not measured on this axis. Points that cannot be derived exactly are withheld, and the series restarts after a withheld point.
