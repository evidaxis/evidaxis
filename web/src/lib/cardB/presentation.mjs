import { legacyReleases, wasTemplateA } from './published.mjs';

export const baselineDate = '2026-12-12';
export const collisionId = 'f1f2495d518d';

// P8 records the first B snapshot for each former A here. Never infer it
// from today's assignment or advance it when the next snapshot arrives.
export const transitions = new Map();

// Capture timestamps and partition labels alone do not create feed events.
export function readingValues(metrics, entity, weekly, daily) {
  return { ...metrics, weekly_commits: weekly,
    citations_by_year: entity.axes?.openalex_citation_momentum?.by_year ?? null,
    daily_dependents: daily ?? null };
}

// The transition publishes the last known measurement once, even if the
// system is absent that day. Earlier readings still point to their snapshots.
export function releaseDate(id, date) {
  const transition = transitions.get(id);
  return transition && date < transition ? transition : date;
}

export function assetVersion(id, date, sid, ambiguous) {
  const published = legacyReleases(id);
  // The published July pair stays dated even in a partial replay.
  if (published) return published.has(sid) && sid !== collisionId && !ambiguous?.has(sid) ? 'b1' : 'b2';
  const start = transitions.get(id);
  if (start) return date >= start ? 'b2' : null;
  return wasTemplateA(id) ? null : 'b2';
}
