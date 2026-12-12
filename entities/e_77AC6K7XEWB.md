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
  snapshot_id: 1369d5074de2
  captured_at: 2026-12-12T03:41:23+00:00
  period: 2026-w50
  momentum: 53.7
  percentile: 62
  confidence: medium
  axes_present: ["github_commit_velocity", "deps_direct_dependents_momentum"]
  convergent_axes: []
  rising: false
  status: tracked
  axes:
    github_commit_velocity: {"slope": 0.04744532632183234, "cohort_z": 0.599, "recent_weekly_commits": 875.5, "stars_not_scored": 39709}
    openalex_citation_momentum: {"status": "present", "slope": 2.741360044772908, "cohort_z": null, "total_citations": 2577, "by_year": {"2026": 2030, "2025": 480, "2024": 65, "2023": 1, "2017": 1}, "proxy": null}
    deps_direct_dependents_momentum: {"status": "scored", "slope": 0.025005, "theil_sen": 0.02279, "cohort_z": 0.0, "latest": 16, "points": 34, "points_reconstructable": 15, "as_of_partition": "2026-11-23", "unstable": false, "rising_vote": false}
note: "paper_ref: 2312.07104; batch#01 2026-07-01 (taxonomy v1, provisional, not-yet-deployed)"
---

# SGLang

Evidaxis measures **SGLang** on methodology m5. Momentum 53.7/100; 2 axes present, 0 axes converging.

This axis measures the trajectory of a system's own packages: declared in its own tree, published under that name, and not attributed by deps.dev to another repository. A package with no repository link is unverified and stays. The self-name exclusion list is fixed at the v2h.1 panel. Systems with no admitted package are not measured on this axis. Points that cannot be derived exactly are withheld, and the series restarts after a withheld point.
