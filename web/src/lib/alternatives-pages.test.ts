// Failure paths of the alternatives builder on fixed in-memory records (review 2026-12-17).
// The resolver and the readings are fakes, so a gap or rename in the live archive cannot change them.
import { describe, expect, it } from 'vitest';
import evidence from '../data/replacement-evidence.json';
import { alternativesHref, buildAlternativesPage, type Measured } from './alternatives-pages';
import type { AlternativesPage, Resolver } from './alternatives';

const langchain = (evidence.pages as AlternativesPage[]).find(p => p.source.id === 'e_SW0DQ4N81NG')!;
const claims = [langchain.source, ...langchain.replacements, ...(langchain.rejected ?? []).map(r => ({ ...r, repo_id: 1 }))];
const registry = (notCurrent: Set<string>): Resolver => id => {
  const c = claims.find(x => x.id === id);
  return c ? { name: c.name, repo_id: c.repo_id, stars: id === langchain.source.id ? 150_000 : 5_000, current: !notCurrent.has(id) } : null;
};
const reading = (value: number) => ({ value, date: '2026-12-14', source: 'https://api.github.com/repositories/1' });
const measure = (id: string): Measured => ({
  id, name: claims.find(x => x.id === id)!.name, snapshot: '2026-12-12', captured: '2026-12-14', card: `/e/${id}/`,
  repoLabel: 'fixture', repoUrl: null, commits: reading(1), stars: reading(2), dependents: null,
});
const HAYSTACK = 'e_32QX0FNB0V3';

describe('a replacement without a current measurement', () => {
  it('is dropped and listed as not measured; the page still builds with the rest', () => {
    const page = buildAlternativesPage(langchain, registry(new Set([HAYSTACK])), measure);
    if ('excluded' in page) throw new Error(page.reasons.join('; '));
    expect(page.items.map(i => i.id)).not.toContain(HAYSTACK);
    expect(page.items).toHaveLength(langchain.replacements.length - 1);
    expect(page.rejected.find(r => r.id === HAYSTACK)?.reason).toBe('not_measured');
    expect(page.csv).not.toContain(HAYSTACK);
  });
  it('excludes the page without throwing or reading measurements when fewer than two remain', () => {
    const gone = new Set(langchain.replacements.slice(1).map(r => r.id));
    const page = buildAlternativesPage(langchain, registry(gone), () => { throw new Error('an excluded page reads no measurement'); });
    expect('excluded' in page && page.reasons.join(' ')).toMatch(/fewer than 2/);
  });
  it('excludes the page when the source itself has no current measurement', () => {
    const page = buildAlternativesPage(langchain, registry(new Set([langchain.source.id])), measure);
    expect('excluded' in page && page.reasons.join(' ')).toMatch(/no activity measurement/);
  });
});

describe('card links', () => {
  it('a page that is not built this week gives its card no link', () => {
    // The unit fixture archive holds none of the sources, so every page is excluded here.
    expect(alternativesHref('e_TRJN6D7V12H')).toBeNull();
  });
});
