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
  snapshot_id: 0823521c13fa
  captured_at: 2026-12-19T03:46:54+00:00
  period: 2026-w51
  momentum: 58.3
  percentile: 72
  confidence: medium
  axes_present: ["github_commit_velocity", "openalex_citation_momentum", "deps_direct_dependents_momentum"]
  convergent_axes: ["deps_direct_dependents_momentum"]
  rising: false
  status: watch
  axes:
    github_commit_velocity: {"slope": -0.02473796867428355, "cohort_z": -0.297, "recent_weekly_commits": 1.8, "stars_not_scored": 10688}
    openalex_citation_momentum: {"status": "present", "slope": 2.7860770160888824, "cohort_z": 0.001, "total_citations": 4254, "by_year": {"2026": 3638, "2025": 525, "2024": 90, "2023": 1}, "proxy": null}
    deps_direct_dependents_momentum: {"status": "scored", "slope": 0.034718, "theil_sen": 0.034281, "cohort_z": 2.283, "latest": 10, "points": 35, "points_reconstructable": 15, "as_of_partition": "2026-11-30", "unstable": false, "rising_vote": true}
note: "No canonical paper / paper has 0 citations indexed; axis-2 structurally absent."
---

# mini-swe-agent

Evidaxis measures **mini-swe-agent** on methodology m5. Momentum 58.3/100; 3 axes present, 1 axes converging.

This axis measures the trajectory of a system's own packages: declared in its own tree, published under that name, and not attributed by deps.dev to another repository. A package with no repository link is unverified and stays. The self-name exclusion list is fixed at the v2h.1 panel. Systems with no admitted package are not measured on this axis. Points that cannot be derived exactly are withheld, and the series restarts after a withheld point.
