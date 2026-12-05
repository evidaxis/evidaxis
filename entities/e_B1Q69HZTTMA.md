---
schema_ver: 1.0
entity_id: e_B1Q69HZTTMA
entity_type: repo
name: "TRL"
slug: trl
homepage: "https://huggingface.co/docs/trl"
ids:
  github_repo: "huggingface/trl"
  openalex_work_ids: []
classification:
  domain: ai
  industry: ml-infrastructure
  sub_niche: post-training-rl
score:  # DERIVED — never edited by hand; rebuilt from data each snapshot
  methodology_version: m5
  snapshot_id: 3407fedb0f00
  captured_at: 2026-12-05T03:45:58+00:00
  period: 2026-w49
  momentum: 54.9
  percentile: 64
  confidence: medium
  axes_present: ["github_commit_velocity", "deps_direct_dependents_momentum"]
  convergent_axes: []
  rising: false
  status: calibration
  axes:
    github_commit_velocity: {"slope": 0.03026035347181888, "cohort_z": 0.78, "recent_weekly_commits": 73.0, "stars_not_scored": 19903}
    openalex_citation_momentum: {"status": "absent", "slope": null, "cohort_z": null, "total_citations": 0, "by_year": null, "proxy": null}
    deps_direct_dependents_momentum: {"status": "scored", "slope": 0.008373, "theil_sen": 0.00671, "cohort_z": 0.0, "latest": 161, "points": 33, "points_reconstructable": 15, "as_of_partition": "2026-11-16", "unstable": false, "rising_vote": false}
note: "paper_ref: 2402.03300; incumbent (calibration); batch#01 2026-07-01 (taxonomy v1, provisional, not-yet-deployed)"
---

# TRL

Evidaxis measures **TRL** on methodology m5. Momentum 54.9/100; 2 axes present, 0 axes converging.

This axis measures the trajectory of a system's own packages: declared in its own tree, published under that name, and not attributed by deps.dev to another repository. A package with no repository link is unverified and stays. The self-name exclusion list is fixed at the v2h.1 panel. Systems with no admitted package are not measured on this axis. Points that cannot be derived exactly are withheld, and the series restarts after a withheld point.
