---
schema_ver: 1.0
entity_id: e_X9JA7ZTD6TF
entity_type: repo
name: "DSPy"
slug: dspy
homepage: "https://dspy.ai"
ids:
  github_repo: "stanfordnlp/dspy"
  openalex_work_ids: ["W4387430850"]
classification:
  domain: ai
  industry: ai-agents
  sub_niche: agent-frameworks
score:  # DERIVED — never edited by hand; rebuilt from data each snapshot
  methodology_version: m5
  snapshot_id: 1369d5074de2
  captured_at: 2026-12-12T03:41:23+00:00
  period: 2026-w50
  momentum: 51.2
  percentile: 56
  confidence: medium
  axes_present: ["github_commit_velocity", "openalex_citation_momentum", "deps_direct_dependents_momentum"]
  convergent_axes: []
  rising: false
  status: tracked
  axes:
    github_commit_velocity: {"slope": 0.04487594605857678, "cohort_z": 0.582, "recent_weekly_commits": 14.6, "stars_not_scored": 39492}
    openalex_citation_momentum: {"status": "present", "slope": 1.8831773831411132, "cohort_z": 0.499, "total_citations": 1596, "by_year": {"2026": 1071, "2025": 388, "2024": 129, "2023": 8}, "proxy": null}
    deps_direct_dependents_momentum: {"status": "scored", "slope": 0.01065, "theil_sen": 0.00979, "cohort_z": -0.801, "latest": 177, "points": 34, "points_reconstructable": 15, "as_of_partition": "2026-11-23", "unstable": false, "rising_vote": false}
note: "paper_ref: 2310.03714; batch#01 2026-07-01 (taxonomy v1, provisional, not-yet-deployed)"
---

# DSPy

Evidaxis measures **DSPy** on methodology m5. Momentum 51.2/100; 3 axes present, 0 axes converging.

This axis measures the trajectory of a system's own packages: declared in its own tree, published under that name, and not attributed by deps.dev to another repository. A package with no repository link is unverified and stays. The self-name exclusion list is fixed at the v2h.1 panel. Systems with no admitted package are not measured on this axis. Points that cannot be derived exactly are withheld, and the series restarts after a withheld point.
