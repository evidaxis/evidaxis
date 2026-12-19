---
schema_ver: 1.0
entity_id: e_5WYRYN5H1XY
entity_type: repo
name: "Continue"
slug: continue
homepage: "https://continue.dev/"
ids:
  github_repo: "continuedev/continue"
  openalex_work_ids: []
classification:
  domain: ai
  industry: developer-tools
  sub_niche: coding-agents
score:  # DERIVED — never edited by hand; rebuilt from data each snapshot
  methodology_version: m5
  snapshot_id: 0823521c13fa
  captured_at: 2026-12-19T03:46:54+00:00
  period: 2026-w51
  momentum: 46.6
  percentile: 33
  confidence: medium
  axes_present: ["github_commit_velocity", "deps_direct_dependents_momentum"]
  convergent_axes: []
  rising: false
  status: tracked
  axes:
    github_commit_velocity: {"slope": -0.009353998123548616, "cohort_z": -0.213, "recent_weekly_commits": 0.0, "stars_not_scored": 36699}
    openalex_citation_momentum: {"status": "absent", "slope": null, "cohort_z": null, "total_citations": 0, "by_year": null, "proxy": null}
    deps_direct_dependents_momentum: {"status": "scored", "slope": 0.003904, "theil_sen": 0.0, "cohort_z": -0.337, "latest": 7, "points": 35, "points_reconstructable": 15, "as_of_partition": "2026-11-30", "unstable": true, "rising_vote": false}
note: "No academic paper; axis-2 absent."
---

# Continue

Evidaxis measures **Continue** on methodology m5. Momentum 46.6/100; 2 axes present, 0 axes converging.

This axis measures the trajectory of a system's own packages: declared in its own tree, published under that name, and not attributed by deps.dev to another repository. A package with no repository link is unverified and stays. The self-name exclusion list is fixed at the v2h.1 panel. Systems with no admitted package are not measured on this axis. Points that cannot be derived exactly are withheld, and the series restarts after a withheld point.
