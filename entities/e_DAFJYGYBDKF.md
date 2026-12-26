---
schema_ver: 1.0
entity_id: e_DAFJYGYBDKF
entity_type: repo
name: "mini-swe-agent"
slug: mini-swe-agent
homepage: "https://github.com/SWE-agent/mini-swe-agent"
ids:
  github_repo: "SWE-agent/mini-swe-agent"
  openalex_work_ids: ["W7103754783"]
classification:
  domain: ai
  industry: developer-tools
  sub_niche: coding-agents
score:  # DERIVED — never edited by hand; rebuilt from data each snapshot
  methodology_version: m5
  snapshot_id: 91e7df2d4d9b
  captured_at: 2026-12-26T03:50:47+00:00
  period: 2026-w52
  momentum: 58.2
  percentile: 78
  confidence: medium
  axes_present: ["github_commit_velocity", "openalex_citation_momentum", "deps_direct_dependents_momentum"]
  convergent_axes: ["deps_direct_dependents_momentum"]
  rising: false
  status: watch
  axes:
    github_commit_velocity: {"slope": -0.02597178857485577, "cohort_z": -0.299, "recent_weekly_commits": 1.8, "stars_not_scored": 10907}
    openalex_citation_momentum: {"status": "present", "slope": 2.787974551573158, "cohort_z": -0.052, "total_citations": 4794, "by_year": {"2026": 4176, "2025": 527, "2024": 90, "2023": 1}, "proxy": null}
    deps_direct_dependents_momentum: {"status": "scored", "slope": 0.034405, "theil_sen": 0.03372, "cohort_z": 2.326, "latest": 10, "points": 36, "points_reconstructable": 15, "as_of_partition": "2026-12-07", "unstable": false, "rising_vote": true}
note: "No canonical paper / paper has 0 citations indexed; axis-2 structurally absent."
---

# mini-swe-agent

Evidaxis measures **mini-swe-agent** on methodology m5. Momentum 58.2/100; 3 axes present, 1 axes converging.

This axis measures the trajectory of a system's own packages: declared in its own tree, published under that name, and not attributed by deps.dev to another repository. A package with no repository link is unverified and stays. The self-name exclusion list is fixed at the v2h.1 panel. Systems with no admitted package are not measured on this axis. Points that cannot be derived exactly are withheld, and the series restarts after a withheld point.
