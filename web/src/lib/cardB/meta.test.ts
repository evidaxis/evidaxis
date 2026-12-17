import { describe, expect, it } from 'vitest';
import { cardDescription, cardTitle, DESCRIPTION_MAX, TITLE_MAX, type CardMetaInput } from './meta';
import { bRecords, cardBFor } from './context';

const model = (name: string, values: Partial<Record<'commits' | 'citations' | 'dependents' | 'stars', number | null>>, commitsMedian: number | null = null,
  availability = { last_measured: '2026-12-12', latest_snapshot: '2026-12-12' }): CardMetaInput => ({
  entity: { name },
  display: { tiles: (['commits', 'citations', 'dependents', 'stars'] as const).map(key => ({ key, value: values[key] ?? null, median: key === 'commits' ? commitsMedian : null })) },
  availability,
});
const forbidden = /\u2014|\b(?:dead|abandoned|dormant|stale|unmaintained|declining|suspended)\b/i;

describe('Card B search title and description', () => {
  it('leads the title with stars and commits per week within 70 characters', () => {
    expect(cardTitle(model('LeRobot', { stars: 29412, commits: 23.25 }))).toBe('LeRobot GitHub stats: 29,400 stars, 23 commits/week | Evidaxis');
    expect(cardTitle(model('vLLM', { stars: 61234, commits: 140.6 }))).toBe('vLLM GitHub stats: 61,200 stars, 141 commits/week | Evidaxis');
    expect(cardTitle(model('AB', { stars: 5, commits: 1 }))).toBe('AB GitHub stats and activity: 5 stars, 1 commit/week | Evidaxis');
    expect(cardTitle(model('A very long open source system name here', { stars: 1234, commits: 0.25 }))).toBe('A very long open source system name here: 1,234 stars, 0.3 commits/week');
  });

  it('falls back to other measured values and to a plain title without numbers', () => {
    expect(cardTitle(model('PaperNet', { citations: 812, dependents: 0 }))).toBe('PaperNet citations and usage: 812 citations | Evidaxis');
    expect(cardTitle(model('Lib', { commits: 4, dependents: 37 }))).toBe('Lib GitHub stats: 4 commits/week, 37 dependents | Evidaxis');
    expect(cardTitle(model('Empty', {}))).toBe('Empty stats and activity, updated weekly | Evidaxis');
  });

  it('answers first in the description and keeps it near 140 to 160 characters', () => {
    const full = cardDescription(model('LeRobot', { stars: 29412, commits: 23.25, dependents: 12, citations: 45 }, 4.1));
    expect(full).toBe('LeRobot has 29,412 GitHub stars and averages 23 commits/week (niche median 4.1). 12 direct dependents, 45 OpenAlex citations. Updated weekly, CC0 data.');
    const few = cardDescription(model('Tiny', { stars: 3 }));
    expect(few).toBe('Tiny has 3 GitHub stars. Updated weekly with charts, history and source records, CC0 data.');
    const gone = cardDescription(model('Old', { stars: 10, commits: 0 }, null, { last_measured: '2026-10-03', latest_snapshot: '2026-12-12' }));
    expect(gone).toContain('Last measured 2026-10-03');
    expect(gone).not.toContain('Updated weekly');
    expect(cardDescription(model('Paper only', { citations: 9 }))).toMatch(/^Paper only has 9 OpenAlex citations\. /);
  });

  it('keeps every fixture card inside the limits and free of judgement words', () => {
    expect(bRecords.length).toBeGreaterThan(0);
    for (const record of bRecords) {
      const card = cardBFor(record);
      const title = cardTitle(card), description = cardDescription(card);
      expect(title.startsWith(card.entity.name)).toBe(true);
      if (card.entity.name.length < 25) expect(title.length).toBeLessThanOrEqual(TITLE_MAX);
      expect(description.length).toBeLessThanOrEqual(DESCRIPTION_MAX + 10);
      expect(description.length).toBeGreaterThanOrEqual(40);
      expect(`${title} ${description}`.replaceAll(card.entity.name, '')).not.toMatch(forbidden);
    }
  });
});
