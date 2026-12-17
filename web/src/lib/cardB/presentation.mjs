import { legacyReleases, wasTemplateA } from './published.mjs';
import { isProtectedShell } from './policy.mjs';

export const baselineDate = '2026-12-12';
export const collisionId = 'f1f2495d518d';

// P8a, CARD-PRESENTATION-POLICY-2026-12-16: the former A cards move to template B.
// `snapshot` is the first snapshot they are published in B; their individual dated
// files start there. `released` is the day the B presentation went live, the
// sitemap lastmod of every converted card. Both record the production boundary:
// the release change sets them, never the build clock, and the next snapshot
// never advances them.
export const FORMER_A_MIGRATION = Object.freeze({ snapshot: '2026-12-12', released: '2026-12-17' });

// Explicit per-system transitions take precedence over the recorded migration.
export const transitions = new Map();

// A former A is a system with dated badges and no b1 download in the reviewed
// inventory, outside the 48 protected shells. Never inferred from the assignment.
export function transitionOf(id) {
  if (transitions.has(id)) return transitions.get(id);
  return wasTemplateA(id) && !isProtectedShell(id) ? FORMER_A_MIGRATION.snapshot : undefined;
}

// The converted page changed on the release day; later snapshots move it on
// as for every other card. All other cards keep their last measured date.
export function cardLastmod(id, lastMeasured) {
  return transitionOf(id) !== undefined && lastMeasured < FORMER_A_MIGRATION.released ? FORMER_A_MIGRATION.released : lastMeasured;
}

// Capture timestamps and partition labels alone do not create feed events.
export function readingValues(metrics, entity, weekly, daily) {
  return { ...metrics, weekly_commits: weekly,
    citations_by_year: entity.axes?.openalex_citation_momentum?.by_year ?? null,
    daily_dependents: daily ?? null };
}

// The transition publishes the last known measurement once, even if the
// system is absent that day. Earlier readings still point to their snapshots.
export function releaseDate(id, date) {
  const transition = transitionOf(id);
  return transition && date < transition ? transition : date;
}

export function assetVersion(id, date, sid, ambiguous) {
  const published = legacyReleases(id);
  // The published July pair stays dated even in a partial replay.
  if (published) return published.has(sid) && sid !== collisionId && !ambiguous?.has(sid) ? 'b1' : 'b2';
  const start = transitionOf(id);
  if (start) return date >= start ? 'b2' : null;
  return wasTemplateA(id) ? null : 'b2';
}
