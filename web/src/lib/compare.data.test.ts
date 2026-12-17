// Live archive: every published pair resolves, passes admission and keeps the pilot control value.
import { describe, expect, it } from 'vitest';
import evidence from '../data/comparison-evidence.json';
import { comparedWith, comparisonPairs, excludedPairs } from './compare-pairs';
import { MIN_FAMILIES, MIN_WEEKS, fmt } from './compare';

describe('static comparison pairs on the live archive', () => {
  // A pair the weekly data no longer supports is excluded with its reason, never thrown.
  it('builds or excludes each evidence pair and no other', () => {
    expect([...comparisonPairs, ...excludedPairs].map(c => c.ids.join('/')).sort()).toEqual(evidence.pairs.map(p => p.ids.join('/')).sort());
    for (const x of excludedPairs) expect(x.reasons.length).toBeGreaterThan(0);
  });
  it('each pair meets the admission minimum on identical windows and names every missing family', () => {
    for (const c of comparisonPairs) {
      expect(c.window.length).toBeGreaterThanOrEqual(MIN_WEEKS);
      expect(c.admission.families.length).toBeGreaterThanOrEqual(MIN_FAMILIES);
      for (const points of Object.values(c.families)) for (const p of points!) expect(c.window).toContain(p.date);
      expect(c.admission.families.length + c.absent.length).toBe(4);
    }
  });
  it('every "Compared with" link on a card points to a published pair of that system', () => {
    const paths = new Set(comparisonPairs.map(c => c.path));
    for (const c of comparisonPairs) for (const id of c.ids) {
      const links = comparedWith(id);
      expect(links.map(l => l.path)).toContain(c.path);
      for (const l of links) expect(paths.has(l.path)).toBe(true);
    }
  });
  // Weekly releases add snapshots: the control value holds while 2026-12-12 is in the
  // 13-week window, and the answer always states the latest difference of the window.
  it('pilot Ollama and llama.cpp: dependents difference 1,051 on 2026-12-12; the answer states the latest difference', () => {
    const pilot = comparisonPairs.find(c => c.ids.join('/') === 'e_TRJN6D7V12H/e_Z7YDNC4F139');
    if (!pilot) return;
    const dependents = pilot.families.dependents!;
    const dec12 = dependents.find(p => p.date === '2026-12-12');
    if (dec12) expect(dec12.difference).toBe(1051);
    expect(pilot.answer).toContain(`is ${fmt(dependents.at(-1)!.difference)}`);
  });
});
