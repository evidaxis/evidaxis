// Live archive: every evidence page is built or excluded with a reason, and built pages show
// the readings they come from. No value is pinned: each weekly snapshot changes the readings.
import { describe, expect, it } from 'vitest';
import evidence from '../data/replacement-evidence.json';
import { alternativesHref, alternativesPages, buildAlternativesPage, excludedAlternatives, resolveFromArchive } from './alternatives-pages';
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

describe('a replacement without a current measurement (review 2026-12-17)', () => {
  const langchain = pages.find(p => p.source.id === 'e_SW0DQ4N81NG')!;
  it('is dropped and the page still builds when three or more remain', () => {
    const skipped = (id: string) => { const r = resolveFromArchive(id); return r && id === 'e_32QX0FNB0V3' ? { ...r, current: false } : r; };
    const page = buildAlternativesPage(langchain, skipped);
    expect('excluded' in page).toBe(false);
    if (!('excluded' in page)) {
      expect(page.items.map(i => i.id)).not.toContain('e_32QX0FNB0V3');
      expect(page.rejected.map(r => r.id)).toContain('e_32QX0FNB0V3');
    }
  });
  it('excludes the page without throwing when fewer than three remain', () => {
    const keep = new Set(langchain.replacements.slice(0, 2).map(r => r.id));
    const sparse = (id: string) => { const r = resolveFromArchive(id); return r && id !== langchain.source.id && !keep.has(id) ? { ...r, current: false } : r; };
    const page = buildAlternativesPage(langchain, sparse);
    expect('excluded' in page && page.reasons.join(' ')).toMatch(/fewer than 3/);
  });
});
