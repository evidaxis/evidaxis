---
schema_ver: 1.0
entity_id: e_03QFRGK7VQX
entity_type: repo
name: "MuJoCo"
slug: mujoco
homepage: "https://mujoco.org/"
ids:
  github_repo: "google-deepmind/mujoco"
  openalex_work_ids: ["W2158782408"]
classification:
  domain: ai
  industry: robotics
  sub_niche: embodied-ai
score:  # DERIVED — never edited by hand; rebuilt from data each snapshot
  methodology_version: m5
  snapshot_id: 1369d5074de2
  captured_at: 2026-12-12T03:41:23+00:00
  period: 2026-w50
  momentum: 59.6
  percentile: 73
  confidence: medium
  axes_present: ["github_commit_velocity", "openalex_citation_momentum", "deps_direct_dependents_momentum"]
  convergent_axes: ["github_commit_velocity", "deps_direct_dependents_momentum"]
  rising: false
  status: calibration
  axes:
    github_commit_velocity: {"slope": 0.054003386475874535, "cohort_z": 1.835, "recent_weekly_commits": 115.5, "stars_not_scored": 18919}
    openalex_citation_momentum: {"status": "present", "slope": 0.45605727411794467, "cohort_z": -0.866, "total_citations": 9391, "by_year": {"2026": 2611, "2025": 1593, "2024": 1239, "2023": 987, "2022": 782, "2021": 709, "2020": 606, "2019": 391, "2018": 279, "2017": 118, "2016": 33, "2015": 20, "2014": 14, "2013": 7, "2012": 2}, "proxy": null}
    deps_direct_dependents_momentum: {"status": "scored", "slope": 0.020054, "theil_sen": 0.020038, "cohort_z": 1.327, "latest": 254, "points": 34, "points_reconstructable": 15, "as_of_partition": "2026-11-23", "unstable": false, "rising_vote": true}
note: "Mature incumbent — included as cohort calibration; measured but not badge-eligible (P5 inclusion rule)."
---

# MuJoCo

Evidaxis measures **MuJoCo** on methodology m5. Momentum 59.6/100; 3 axes present, 2 axes converging.

This axis measures the trajectory of a system's own packages: declared in its own tree, published under that name, and not attributed by deps.dev to another repository. A package with no repository link is unverified and stays. The self-name exclusion list is fixed at the v2h.1 panel. Systems with no admitted package are not measured on this axis. Points that cannot be derived exactly are withheld, and the series restarts after a withheld point.
