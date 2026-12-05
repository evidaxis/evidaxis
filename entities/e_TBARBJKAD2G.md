---
schema_ver: 1.0
entity_id: e_TBARBJKAD2G
entity_type: repo
name: "Aider"
slug: aider
homepage: "https://aider.chat/"
ids:
  github_repo: "paul-gauthier/aider"
  openalex_work_ids: []
classification:
  domain: ai
  industry: developer-tools
  sub_niche: coding-agents
score:  # DERIVED — never edited by hand; rebuilt from data each snapshot
  methodology_version: m5
  snapshot_id: 3407fedb0f00
  captured_at: 2026-12-05T03:45:58+00:00
  period: 2026-w49
  momentum: 48.8
  percentile: 44
  confidence: medium
  axes_present: ["github_commit_velocity", "deps_direct_dependents_momentum"]
  convergent_axes: []
  rising: false
  status: tracked
  axes:
    github_commit_velocity: {"slope": 0.0, "cohort_z": 0.026, "recent_weekly_commits": 0.0, "stars_not_scored": 50367}
    openalex_citation_momentum: {"status": "absent", "slope": null, "cohort_z": null, "total_citations": 0, "by_year": null, "proxy": null}
    deps_direct_dependents_momentum: {"status": "scored", "slope": 0.008226, "theil_sen": 0.006772, "cohort_z": -0.225, "latest": 19, "points": 33, "points_reconstructable": 15, "as_of_partition": "2026-11-16", "unstable": false, "rising_vote": false}
note: "No academic paper; axis-2 absent."
---

# Aider

Evidaxis measures **Aider** on methodology m5. Momentum 48.8/100; 2 axes present, 0 axes converging.

This axis measures the trajectory of a system's own packages: declared in its own tree, published under that name, and not attributed by deps.dev to another repository. A package with no repository link is unverified and stays. The self-name exclusion list is fixed at the v2h.1 panel. Systems with no admitted package are not measured on this axis. Points that cannot be derived exactly are withheld, and the series restarts after a withheld point.
