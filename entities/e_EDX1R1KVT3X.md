---
schema_ver: 1.0
entity_id: e_EDX1R1KVT3X
entity_type: repo
name: "AutoGen"
slug: autogen
homepage: "https://microsoft.github.io/autogen/"
ids:
  github_repo: "microsoft/autogen"
  openalex_work_ids: []
classification:
  domain: ai
  industry: ai-agents
  sub_niche: agent-frameworks
score:  # DERIVED — never edited by hand; rebuilt from data each snapshot
  methodology_version: m5
  snapshot_id: 0823521c13fa
  captured_at: 2026-12-19T03:46:54+00:00
  period: 2026-w51
  momentum: 39.7
  percentile: 19
  confidence: medium
  axes_present: ["github_commit_velocity", "deps_direct_dependents_momentum"]
  convergent_axes: []
  rising: false
  status: calibration
  axes:
    github_commit_velocity: {"slope": 0.007820122037086564, "cohort_z": -0.732, "recent_weekly_commits": 0.2, "stars_not_scored": 62006}
    openalex_citation_momentum: {"status": "absent", "slope": null, "cohort_z": null, "total_citations": 0, "by_year": null, "proxy": null}
    deps_direct_dependents_momentum: {"status": "scored", "slope": 0.009113, "theil_sen": 0.007977, "cohort_z": -0.919, "latest": 157, "points": 35, "points_reconstructable": 15, "as_of_partition": "2026-11-30", "unstable": false, "rising_vote": false}
note: "paper_ref: 2308.08155; incumbent (calibration); batch#01 2026-07-01 (taxonomy v1, provisional, not-yet-deployed)"
---

# AutoGen

Evidaxis measures **AutoGen** on methodology m5. Momentum 39.7/100; 2 axes present, 0 axes converging.

This axis measures the trajectory of a system's own packages: declared in its own tree, published under that name, and not attributed by deps.dev to another repository. A package with no repository link is unverified and stays. The self-name exclusion list is fixed at the v2h.1 panel. Systems with no admitted package are not measured on this axis. Points that cannot be derived exactly are withheld, and the series restarts after a withheld point.
