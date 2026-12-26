---
schema_ver: 1.0
entity_id: e_97SYW64PA3G
entity_type: repo
name: "AgentScope"
slug: agentscope
homepage: "https://docs.agentscope.io"
ids:
  github_repo: "agentscope-ai/agentscope"
  openalex_work_ids: ["W4392126161"]
classification:
  domain: ai
  industry: ai-agents
  sub_niche: agent-frameworks
score:  # DERIVED — never edited by hand; rebuilt from data each snapshot
  methodology_version: m5
  snapshot_id: 91e7df2d4d9b
  captured_at: 2026-12-26T03:50:47+00:00
  period: 2026-w52
  momentum: 64.2
  percentile: 88
  confidence: medium
  axes_present: ["github_commit_velocity", "deps_direct_dependents_momentum"]
  convergent_axes: ["github_commit_velocity"]
  rising: false
  status: watch
  axes:
    github_commit_velocity: {"slope": 0.07392572224170617, "cohort_z": 1.408, "recent_weekly_commits": 58.3, "stars_not_scored": 38028}
    openalex_citation_momentum: {"status": "insufficient", "slope": null, "cohort_z": null, "total_citations": 229, "by_year": {"2026": 145, "2025": 71, "2024": 13}, "proxy": null}
    deps_direct_dependents_momentum: {"status": "scored", "slope": 0.032684, "theil_sen": 0.024898, "cohort_z": 0.872, "latest": 35, "points": 36, "points_reconstructable": 15, "as_of_partition": "2026-12-07", "unstable": false, "rising_vote": false}
note: "paper_ref: 2402.14034; batch#01 2026-07-01 (taxonomy v1, provisional, not-yet-deployed)"
---

# AgentScope

Evidaxis measures **AgentScope** on methodology m5. Momentum 64.2/100; 2 axes present, 1 axes converging.

This axis measures the trajectory of a system's own packages: declared in its own tree, published under that name, and not attributed by deps.dev to another repository. A package with no repository link is unverified and stays. The self-name exclusion list is fixed at the v2h.1 panel. Systems with no admitted package are not measured on this axis. Points that cannot be derived exactly are withheld, and the series restarts after a withheld point.
