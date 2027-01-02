---
schema_ver: 1.0
entity_id: e_BTT9Q5KW4YN
entity_type: product
name: "OpenCode"
slug: opencode
homepage: "https://opencode.ai"
ids:
  github_repo: "anomalyco/opencode"
  openalex_work_ids: []
classification:
  domain: ai
  industry: developer-tools
  sub_niche: coding-agents
score:  # DERIVED — never edited by hand; rebuilt from data each snapshot
  methodology_version: m5
  snapshot_id: 413fd4d8a158
  captured_at: 2027-01-02T03:49:16+00:00
  period: 2026-w53
  momentum: 72.1
  percentile: 89
  confidence: medium
  axes_present: ["github_commit_velocity", "deps_direct_dependents_momentum"]
  convergent_axes: ["github_commit_velocity"]
  rising: false
  status: watch
  axes:
    github_commit_velocity: {"slope": 0.10360852342520799, "cohort_z": 2.74, "recent_weekly_commits": 759.8, "stars_not_scored": 238722}
    openalex_citation_momentum: {"status": "absent", "slope": null, "cohort_z": null, "total_citations": 0, "by_year": null, "proxy": null}
    deps_direct_dependents_momentum: {"status": "scored", "slope": 0.032608, "theil_sen": 0.031091, "cohort_z": 0.801, "latest": 2300, "points": 37, "points_reconstructable": 15, "as_of_partition": "2026-12-14", "unstable": false, "rising_vote": false}
note: "batch#01 2026-07-01 (taxonomy v1, provisional, not-yet-deployed)"
---

# OpenCode

Evidaxis measures **OpenCode** on methodology m5. Momentum 72.1/100; 2 axes present, 1 axes converging.

This axis measures the trajectory of a system's own packages: declared in its own tree, published under that name, and not attributed by deps.dev to another repository. A package with no repository link is unverified and stays. The self-name exclusion list is fixed at the v2h.1 panel. Systems with no admitted package are not measured on this axis. Points that cannot be derived exactly are withheld, and the series restarts after a withheld point.
