---
schema_ver: 1.0
entity_id: e_Y3HMWAG1BQZ
entity_type: repo
name: "robosuite"
slug: robosuite
homepage: "https://robosuite.ai"
ids:
  github_repo: "ARISE-Initiative/robosuite"
  openalex_work_ids: []
classification:
  domain: ai
  industry: robotics
  sub_niche: embodied-ai
score:  # DERIVED — never edited by hand; rebuilt from data each snapshot
  methodology_version: m5
  snapshot_id: 413fd4d8a158
  captured_at: 2027-01-02T03:49:16+00:00
  period: 2026-w53
  momentum: 49.7
  percentile: 40
  confidence: medium
  axes_present: ["github_commit_velocity", "deps_direct_dependents_momentum"]
  convergent_axes: []
  rising: false
  status: tracked
  axes:
    github_commit_velocity: {"slope": -0.009389848621094952, "cohort_z": -0.751, "recent_weekly_commits": 0.0, "stars_not_scored": 2776}
    openalex_citation_momentum: {"status": "absent", "slope": null, "cohort_z": null, "total_citations": 0, "by_year": null, "proxy": null}
    deps_direct_dependents_momentum: {"status": "scored", "slope": 0.021752, "theil_sen": 0.019593, "cohort_z": 0.698, "latest": 18, "points": 37, "points_reconstructable": 15, "as_of_partition": "2026-12-14", "unstable": false, "rising_vote": false}
note: "paper_ref: 2009.12293; batch#01 2026-07-01 (taxonomy v1, provisional, not-yet-deployed)"
---

# robosuite

Evidaxis measures **robosuite** on methodology m5. Momentum 49.7/100; 2 axes present, 0 axes converging.

This axis measures the trajectory of a system's own packages: declared in its own tree, published under that name, and not attributed by deps.dev to another repository. A package with no repository link is unverified and stays. The self-name exclusion list is fixed at the v2h.1 panel. Systems with no admitted package are not measured on this axis. Points that cannot be derived exactly are withheld, and the series restarts after a withheld point.
