import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import evidence from '../data/comparison-evidence.json';
import {
  FAMILIES, SERIES_STYLES, admitPair, alignFamily, assertEqualEmphasis, assertNeutralText, assertNoWinnerHighlight,
  canonicalIds, checkEvidencePair, commonWindow, comparisonRows, familyChart, pairCsv, pairPath, pairedValue, resolveSystem, sharedScale,
  type ComparisonSystem, type EvidencePair, type Family, type Observation,
} from './compare';

const here = dirname(fileURLToPath(import.meta.url));
const system = (id: string, date = '2026-10-17', window = 'weekly'): ComparisonSystem => ({
  id, name: id, readings: [{ value: 3, date, window }],
});
const obs = (family: Family, date: string, value: number | null, extra: Partial<Observation> = {}): Observation => ({
  family, date, value, window: 'w', unit: 'u', sourceDate: date, source: 'https://example.org/', ...extra,
});
const weeks = Array.from({ length: 13 }, (_, i) => new Date(Date.parse('2026-09-19T00:00:00Z') + i * 604800000).toISOString().slice(0, 10));
const pairs = evidence.pairs as EvidencePair[];
const clone = (p: EvidencePair): EvidencePair => JSON.parse(JSON.stringify(p));

describe('comparison readings (tool)', () => {
  it('rejects identical systems', () => expect(() => comparisonRows(system('a'), system('a'))).toThrow());
  it('does not subtract observations from different dates or windows', () => {
    expect(comparisonRows(system('a'), system('b', '2026-10-10'))[0].difference).toBeNull();
    expect(comparisonRows(system('a'), system('b', '2026-10-17', 'monthly'))[0].difference).toBeNull();
  });
  it('keeps a signed arithmetic difference without a ranking', () => {
    expect(comparisonRows(system('a'), system('b'))[0].difference).toBe(0);
  });
});

describe('pair identity and order', () => {
  it('fails on identical IDs', () => {
    expect(() => canonicalIds('e_TRJN6D7V12H', 'e_TRJN6D7V12H')).toThrow(/different/);
    expect(() => pairPath('e_TRJN6D7V12H', 'e_TRJN6D7V12H')).toThrow();
    const same = clone(pairs[0]);
    same.ids = [same.ids[0], same.ids[0]];
    expect(() => checkEvidencePair(same)).toThrow();
  });
  it('sorts IDs in ASCII order for the canonical path', () => {
    expect(pairPath('e_Z7YDNC4F139', 'e_TRJN6D7V12H')).toBe('/compare/e_TRJN6D7V12H/e_Z7YDNC4F139/');
    expect(canonicalIds('e_R372CCSVG44', 'e_77AC6K7XEWB')).toEqual(['e_77AC6K7XEWB', 'e_R372CCSVG44']);
  });
  it('fails on an unconfirmed namesake', () => {
    const namesake = clone(pairs[0]);
    namesake.systems[namesake.ids[1]].identity = 'unresolved';
    expect(() => checkEvidencePair(namesake)).toThrow(/namesake/);
  });
});

describe('time windows', () => {
  it('fails to pair readings with different windows, dates or partitions', () => {
    expect(() => pairedValue(obs('commits', weeks[0], 1), obs('commits', weeks[0], 2, { window: 'trailing 4 weeks' }))).toThrow(/windows/);
    expect(() => pairedValue(obs('commits', weeks[0], 1), obs('commits', weeks[1], 2))).toThrow(/dates/);
    expect(() => pairedValue(obs('dependents', weeks[0], 1, { sourceDate: '2026-09-01' }), obs('dependents', weeks[0], 2, { sourceDate: '2026-09-08' }))).toThrow(/source dates/);
    expect(() => pairedValue(obs('dependents', weeks[0], 1, { sourceDate: null }), obs('dependents', weeks[0], 2, { sourceDate: null }))).toThrow(/Undated/);
  });
  it('leaves unmatched observations out, so a pair with mismatched windows is not admitted', () => {
    const left = FAMILIES.flatMap(f => weeks.map(d => obs(f, d, 10)));
    const right = FAMILIES.flatMap(f => weeks.map(d => obs(f, d, 5, { window: 'other' })));
    const families = Object.fromEntries(FAMILIES.map(f => [f, alignFamily(left.filter(o => o.family === f), right.filter(o => o.family === f), weeks)]));
    expect(Object.values(families).every(p => p.length === 0)).toBe(true);
    expect(admitPair(weeks, families).admitted).toBe(false);
  });
  it('admits two common weeks and one family with two matched readings, not fewer (amendment 2026-12-17)', () => {
    const points = (n: number) => alignFamily(weeks.slice(0, n).map(d => obs('commits', d, 2)), weeks.slice(0, n).map(d => obs('commits', d, 1)), weeks);
    expect(admitPair(weeks.slice(0, 2), { stars: points(2) })).toMatchObject({ admitted: true, families: ['stars'] });
    expect(admitPair(weeks, { commits: points(13), stars: points(1) })).toMatchObject({ admitted: true, families: ['commits'] });
    expect(admitPair(weeks, { commits: points(1), stars: points(1) }).reasons).toEqual(['0 comparable measure families, fewer than 1']);
    expect(admitPair(weeks.slice(0, 1), { commits: points(1) }).reasons[0]).toMatch(/1 common weekly dates, fewer than 2/);
  });
  it('accepts demand of ten searches and optional use cases, and rejects nine', () => {
    const p = clone(pairs[0]);
    p.demand.value = 10; delete p.scenarios; delete p.difference;
    expect(() => checkEvidencePair(p)).not.toThrow();
    p.demand.value = 9;
    expect(() => checkEvidencePair(p)).toThrow(/demand below 10/);
  });
  it('keeps judgement wording out of a namesake line', () => {
    const p = clone(pairs[0]);
    p.systems[p.ids[0]].namesake = 'The namesake is abandoned.';
    expect(() => checkEvidencePair(p)).toThrow(/judgement/);
  });
  it('limits the window to the common weeks ending at the latest shared date', () => {
    expect(commonWindow([...weeks, '2026-12-19'], weeks.slice(2))).toEqual(weeks.slice(2));
    expect(commonWindow(['2026-06-27', ...weeks], ['2026-06-27', ...weeks])).toEqual(weeks);
  });
});

describe('no winner', () => {
  const points = alignFamily(weeks.map(d => obs('stars', d, 100)), weeks.map(d => obs('stars', d, 40)), weeks);
  const svg = familyChart('stars', points, weeks, ['Alpha', 'Beta']);
  it('draws both series on one scale with equal emphasis', () => {
    expect(sharedScale(points)).toBe(100);
    const widths = [...svg.matchAll(/data-series="\d" stroke="[^"]+" stroke-width="([\d.]+)"/g)].map(m => m[1]);
    expect(widths).toEqual(['2', '2']);
    expect(() => assertEqualEmphasis(SERIES_STYLES)).not.toThrow();
    expect(() => assertNoWinnerHighlight(`<table><tr><td>100</td><td>40</td></tr></table>${svg}`)).not.toThrow();
  });
  it('fails on a highlighted winner', () => {
    expect(() => assertNoWinnerHighlight('<table><tr><td><strong>100</strong></td><td>40</td></tr></table>')).toThrow(/Emphasised/);
    expect(() => assertNoWinnerHighlight('<td class="value winner">100</td>')).toThrow(/Winner class/);
    expect(() => assertNoWinnerHighlight('<p><mark>Alpha</mark> has 100 stars.</p>')).toThrow(/mark/);
    expect(() => assertNoWinnerHighlight(svg.replace('stroke-width="2"', 'stroke-width="4"'))).toThrow(/stroke widths/);
    expect(() => assertEqualEmphasis([SERIES_STYLES[0], { ...SERIES_STYLES[1], width: 4 }])).toThrow();
    expect(() => assertNeutralText('Alpha is the better choice for serving.')).toThrow(/winner/);
    expect(() => assertNeutralText('Alpha outperforms Beta on commits.')).toThrow(/winner/);
  });
  it('keeps U+2014 and system judgements out of the wording', () => {
    expect(() => assertNeutralText('Alpha \u2014 Beta')).toThrow(/U\+2014/);
    expect(() => assertNeutralText('Beta looks abandoned.')).toThrow(/judgement/);
  });
});

describe('comparison-evidence.json', () => {
  it('every published pair passes the evidence checks', () => {
    expect(pairs.length).toBeGreaterThanOrEqual(5);
    for (const p of pairs) expect(() => checkEvidencePair(p)).not.toThrow();
    expect(new Set(pairs.map(p => p.ids.join('/'))).size).toBe(pairs.length);
  });
  it('rejected pairs keep a reason and never reappear as pages', () => {
    const published = new Set(pairs.map(p => p.ids.join('/')));
    for (const r of evidence.rejected as { reason: string; ids: string[] }[]) {
      expect(r.reason).toMatch(/^(fewer_than_two_weeks|no_measured_family|not_in_archive)$/);
      expect(published.has([...r.ids].sort().join('/'))).toBe(false);
    }
  });
  it('the reverse order of each pair redirects permanently to the canonical URL', () => {
    const vercel = JSON.parse(readFileSync(resolve(here, '../../vercel.json'), 'utf8'));
    for (const p of pairs) {
      const [a, b] = p.ids;
      for (const source of [`/compare/${b}/${a}`, `/compare/${b}/${a}/`]) {
        expect(vercel.redirects).toContainEqual({ source, destination: `/compare/${a}/${b}/`, permanent: true });
      }
    }
  });
});

describe('values.csv', () => {
  it('lists every matched weekly value with source date and signed difference', () => {
    const points = alignFamily(weeks.map(d => obs('dependents', d, 1134, { sourceDate: '2026-11-23' })), weeks.map(d => obs('dependents', d, 83, { sourceDate: '2026-11-23' })), weeks);
    const csv = pairCsv(['e_A', 'e_B'], ['Alpha', 'Beta'], { dependents: points }).trim().split('\n');
    expect(csv).toHaveLength(14);
    expect(csv[0]).toMatch(/^snapshot_date,measure,unit,window,source_date,first_id/);
    expect(csv[1]).toContain(',2026-11-23,e_A,Alpha,1134,e_B,Beta,83,1051,');
  });
});

describe('tool: a shared name is not resolved silently (review 2026-12-17)', () => {
  const systems = [
    { id: 'e_RQT2A119WZV', name: 'LangChain' },
    { id: 'e_SW0DQ4N81NG', name: 'langchain' },
    { id: 'e_TRJN6D7V12H', name: 'Ollama' },
  ];
  it('returns every candidate for an ambiguous name', () => {
    const match = resolveSystem('langchain', systems);
    expect(match && 'candidates' in match && match.candidates.map(s => s.id)).toEqual(['e_RQT2A119WZV', 'e_SW0DQ4N81NG']);
  });
  it('resolves by entity ID, by "Name (ID)" and by a unique name', () => {
    expect(resolveSystem('e_SW0DQ4N81NG', systems)).toEqual({ system: systems[1] });
    expect(resolveSystem('LangChain (e_RQT2A119WZV)', systems)).toEqual({ system: systems[0] });
    expect(resolveSystem(' ollama ', systems)).toEqual({ system: systems[2] });
    expect(resolveSystem('nothing', systems)).toBeNull();
  });
});
