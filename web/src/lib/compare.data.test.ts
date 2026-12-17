// Live archive: every published pair resolves, passes admission and keeps the pilot control value.
import { describe, expect, it } from 'vitest';
import evidence from '../data/comparison-evidence.json';
import { comparisonPairs } from './compare-pairs';
import { MIN_FAMILIES, MIN_WEEKS } from './compare';

describe('static comparison pairs on the live archive', () => {
  it('builds every evidence pair and no other', () => {
    expect(comparisonPairs.map(c => c.ids.join('/'))).toEqual(evidence.pairs.map(p => p.ids.join('/')));
  });
  it('each pair has eight common weeks and three comparable families on identical windows', () => {
    for (const c of comparisonPairs) {
      expect(c.window.length).toBeGreaterThanOrEqual(MIN_WEEKS);
      expect(c.admission.families.length).toBeGreaterThanOrEqual(MIN_FAMILIES);
      for (const points of Object.values(c.families)) for (const p of points!) expect(c.window).toContain(p.date);
    }
  });
  it('pilot Ollama and llama.cpp: dependents difference 1,051 on the 2026-12-12 snapshot', () => {
    const pilot = comparisonPairs.find(c => c.ids.join('/') === 'e_TRJN6D7V12H/e_Z7YDNC4F139')!;
    const dec12 = pilot.families.dependents!.find(p => p.date === '2026-12-12')!;
    expect(dec12.difference).toBe(1051);
    expect(pilot.answer).toContain('1,051');
  });
});
