// Person-free repository reference in hand-written evidence (FUNCTIONAL-FACTS-POLICY-2026-12-16):
// gh:<repo_id> for a repository, gh:<repo_id>/<path>@<40-hex revision> for a file at a revision.
export const GH_REF = /^gh:(\d+)(?:\/([^@\s]+)@([0-9a-f]{40}))?$/;
