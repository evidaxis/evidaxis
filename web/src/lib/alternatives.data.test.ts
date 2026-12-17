// Live archive: every evidence page is built or excluded with a reason, and built pages show
// the readings they come from. Only invariants of any valid archive state are asserted; failure
// paths run on fixed records in alternatives-pages.test.ts.
import { describe, expect, it } from 'vitest';
import evidence from '../data/replacement-evidence.json';
import { alternativesHref, alternativesPages, excludedAlternatives } from './alternatives-pages';
import { archiveEntityById } from './archive';
import { captureDate } from './compare';
import { comparisonPairs } from './compare-pairs';
import { MIN_REPLACEMENTS, MIN_STARS, type AlternativesPage } from './alternatives';

const pages = evidence.pages as AlternativesPage[];

describe('alternatives pages on the live archive', () => {
  it('builds or excludes each evidence page, with a reason for every exclusion', () => {
    expect([...alternativesPages.map(p => p.id), ...excludedAlternatives.map(p => p.id)].sort()).toEqual(pages.map(p => p.source.id).sort());
    for (const x of excludedAlternatives) {
      expect(x.reasons.length).toBeGreaterThan(0);
      expect(alternativesHref(x.id)).toBeNull();
    }
    for (const p of alternativesPages) expect(alternativesHref(p.id)).toBe(`/alternatives/${p.id}/`);
  });
  it('each built page keeps at least three replacements and a source above the star threshold', () => {
    for (const p of alternativesPages) {
      expect(p.items.length).toBeGreaterThanOrEqual(MIN_REPLACEMENTS);
      expect(p.source.stars.value).toBeGreaterThanOrEqual(MIN_STARS);
    }
  });
  it('readings equal the latest archived record; GitHub values carry the capture day, not the label', () => {
    for (const p of alternativesPages) {
      for (const m of [p.source, ...p.items]) {
        const record = archiveEntityById.get(m.id)!;
        expect(record.lastSeenSnapshot).toBe(record.latestSnapshot);
        expect(m.snapshot).toBe(record.snapshot.snapshot_date);
        expect(m.commits.date).toBe(captureDate(record.snapshot));
        expect(m.stars.date).toBe(captureDate(record.snapshot));
        expect(m.commits.value).toBe(record.entity.axes?.github_commit_velocity?.recent_weekly_commits ?? null);
        expect(m.stars.value).toBe(record.entity.axes?.github_commit_velocity?.stars_not_scored ?? null);
      }
    }
  });
  it('links to a comparison only when the pair is published', () => {
    const published = new Set(comparisonPairs.map(c => c.path));
    for (const p of alternativesPages) for (const i of p.items) {
      if (i.compare) expect(published.has(i.compare)).toBe(true);
    }
  });
  it('systems.csv has a header, the source and every replacement', () => {
    for (const p of alternativesPages) {
      const lines = p.csv.trim().split('\n');
      expect(lines).toHaveLength(p.items.length + 2);
      for (const i of p.items) expect(p.csv).toContain(`,${i.id},`);
    }
  });
});
