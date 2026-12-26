---
schema_ver: 1.0
entity_id: e_YTYXW2BB5AP
entity_type: repo
name: "DeepChem"
slug: deepchem
homepage: "https://deepchem.io/"
ids:
  github_repo: "deepchem/deepchem"
  openalex_work_ids: ["W2594183968"]
classification:
  domain: ai
  industry: ai-for-science
  sub_niche: drug-discovery
score:  # DERIVED — never edited by hand; rebuilt from data each snapshot
  methodology_version: m5
  snapshot_id: 91e7df2d4d9b
  captured_at: 2026-12-26T03:50:47+00:00
  period: 2026-w52
  momentum: 34.1
  percentile: 17
  confidence: medium
  axes_present: ["github_commit_velocity", "openalex_citation_momentum", "deps_direct_dependents_momentum"]
  convergent_axes: []
  rising: false
  status: tracked
  axes:
    github_commit_velocity: {"slope": -0.03713818611170383, "cohort_z": -2.86, "recent_weekly_commits": 0.0, "stars_not_scored": 7221}
    openalex_citation_momentum: {"status": "present", "slope": 0.43201893793649976, "cohort_z": -0.95, "total_citations": 4909, "by_year": {"2026": 1522, "2025": 933, "2024": 663, "2023": 548, "2022": 427, "2021": 312, "2020": 258, "2019": 150, "2018": 80, "2017": 14, "2012": 2}, "proxy": "MoleculeNet (the standard DeepChem citation)"}
    deps_direct_dependents_momentum: {"status": "scored", "slope": 0.002505, "theil_sen": 0.0, "cohort_z": 0.0, "latest": 8, "points": 36, "points_reconstructable": 15, "as_of_partition": "2026-12-07", "unstable": true, "rising_vote": false}
---

# DeepChem

Evidaxis measures **DeepChem** on methodology m5. Momentum 34.1/100; 3 axes present, 0 axes converging.

This axis measures the trajectory of a system's own packages: declared in its own tree, published under that name, and not attributed by deps.dev to another repository. A package with no repository link is unverified and stays. The self-name exclusion list is fixed at the v2h.1 panel. Systems with no admitted package are not measured on this axis. Points that cannot be derived exactly are withheld, and the series restarts after a withheld point.
