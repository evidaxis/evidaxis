import { describe, expect, it } from 'vitest';
import evidence from '../data/replacement-evidence.json';
import {
  MIN_REPLACEMENTS, SAME_JOB, admitPage, checkReplacement, groupReplacements, normalisePage, systemsCsv, CSV_HEAD,
  type AlternativesPage, type CsvRow, type ReplacementClaim, type Resolver,
} from './alternatives';

const pages = evidence.pages as AlternativesPage[];
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
// The registry as the evidence describes it; the live archive check is alternatives.data.test.ts.
const registry: Resolver = id => {
  const source = pages.find(p => p.source.id === id)?.source;
  if (source) return { name: source.name, repo_id: source.repo_id, stars: 50_000, current: true };
  for (const p of pages) {
    const r = p.replacements.find(x => x.id === id);
    if (r) return { name: r.name, repo_id: r.repo_id, stars: 5_000, current: true };
    const c = p.rejected?.find(x => x.id === id);
    if (c) return { name: c.name, repo_id: 1, stars: 5_000, current: true };
  }
  return null;
};
const ollama = () => clone(pages.find(p => p.source.id === 'e_TRJN6D7V12H')!);

describe('replacement-evidence.json', () => {
  it('every published page passes admission with at least two replacements', () => {
    expect(pages.length).toBeGreaterThanOrEqual(1);
    for (const p of pages) {
      expect(admitPage(p, registry).admitted).toBe(true);
      expect(p.replacements.length).toBeGreaterThanOrEqual(MIN_REPLACEMENTS);
    }
  });
  it('rejected pages keep a reason and never appear as pages', () => {
    const sources = new Set(pages.map(p => p.source.id));
    for (const r of evidence.rejected_pages) {
      expect(r.reason).toMatch(/^(fewer_than_two_replacements|fewer_than_three_replacements|unresolved_namesake|different_product|no_confirmed_reason|below_threshold)$/);
      expect(r.note.length).toBeGreaterThan(40);
      expect(sources.has(r.source_id)).toBe(false);
    }
  });
});

describe('complements are not replacements', () => {
  it('fails when a complement is presented as a replacement', () => {
    const page = ollama();
    const complement: ReplacementClaim = { ...clone(page.replacements[0]), id: 'e_TGDR0TRHEZZ', name: 'lms', repo_id: 786925690, relation: 'complement' };
    const resolve: Resolver = id => id === 'e_TGDR0TRHEZZ' ? { name: 'lms', repo_id: 786925690, stars: 5483, current: true } : registry(id);
    expect(() => checkReplacement(complement, page)).toThrow(/complement/);
    page.replacements.push(complement);
    expect(() => admitPage(page, resolve)).toThrow(/complement/);
  });
  it('fails when a listed system needs the source to run', () => {
    const page = ollama();
    page.replacements[0].requires_source = true;
    expect(() => admitPage(page, registry)).toThrow(/complement/);
  });
});

describe('same name, different product', () => {
  it('fails when the ID resolves to another repository with the same name', () => {
    const page = clone(pages.find(p => p.source.id === 'e_SW0DQ4N81NG')!);
    // The .NET port is also called LangChain; its repository ID differs.
    const namesake: Resolver = id => id === 'e_SW0DQ4N81NG' ? { name: 'LangChain', repo_id: 648854280, stars: 150_000, current: true } : registry(id);
    const result = admitPage(page, namesake);
    expect(result.admitted).toBe(false);
    expect(result.reasons.join(' ')).toMatch(/same name/);
  });
  it('fails on a replacement marked as an unconfirmed namesake', () => {
    const page = ollama();
    page.replacements[0].identity = 'unresolved';
    expect(() => admitPage(page, registry)).toThrow(/namesake/);
  });
});

describe('page admission', () => {
  it('fails with fewer than two valid replacements', () => {
    const page = ollama();
    page.replacements = page.replacements.filter(r => r.reason === 'throughput').slice(0, 1);
    page.reasons = page.reasons!.filter(r => r.key === 'throughput');
    expect(page.replacements).toHaveLength(1);
    const result = admitPage(page, registry);
    expect(result.admitted).toBe(false);
    expect(result.reasons.join(' ')).toMatch(/fewer than 2/);
  });
  it('fails below 5,000 stars, below 30 searches or without a licence', () => {
    const small = admitPage(ollama(), id => ({ ...registry(id)!, stars: 4_999 }));
    expect(small.admitted).toBe(false);
    expect(small.reasons.join(' ')).toMatch(/stars/);
    const quiet = ollama(); quiet.demand.value = 20;
    expect(() => admitPage(quiet, registry)).toThrow(/demand/);
    const unlicensed = ollama(); unlicensed.replacements[0].licence.text = '';
    expect(() => admitPage(unlicensed, registry)).toThrow(/licence/);
  });
  it('fails with a judgement word or winner wording', () => {
    const judged = ollama(); judged.replacements[0].purpose = 'llama.cpp looks abandoned.';
    expect(() => admitPage(judged, registry)).toThrow(/judgement/);
    const winner = ollama(); winner.replacements[0].use = 'The best choice for local inference.';
    expect(() => admitPage(winner, registry)).toThrow(/winner/);
  });
});

describe('grouping and CSV', () => {
  it('orders groups by reason and systems A to Z inside a group', () => {
    const page = ollama();
    const groups = groupReplacements(page.reasons, page.replacements);
    expect(groups.map(g => g.reason.key)).toEqual(page.reasons.map(r => r.key));
    for (const g of groups) {
      const names = g.items.map(i => i.name);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })));
    }
    expect(groups.find(g => g.reason.key === 'throughput')!.items.map(i => i.name)).toEqual(['SGLang', 'vLLM']);
  });
  it('writes one row per system with a header', () => {
    const row = Object.fromEntries(CSV_HEAD.map(k => [k, ''])) as unknown as CsvRow;
    const csv = systemsCsv([{ ...row, role: 'source', name: 'Alpha, Inc.' }, { ...row, role: 'replacement', stars: 12 }]).trim().split('\n');
    expect(csv).toHaveLength(3);
    expect(csv[0]).toBe(CSV_HEAD.join(','));
    expect(csv[1]).toContain('"Alpha, Inc."');
  });
});

describe('a replacement without a current measurement (review 2026-12-17)', () => {
  const byId = (id: string) => clone(pages.find(p => p.source.id === id)!);
  it('drops that replacement before admission and keeps a page with three or more', () => {
    const page = byId('e_SW0DQ4N81NG');
    const skipped: Resolver = id => id === 'e_32QX0FNB0V3' ? { ...registry(id)!, current: false } : registry(id);
    const result = admitPage(page, skipped);
    expect(result.admitted).toBe(true);
    expect(result.page.replacements.map(r => r.id)).not.toContain('e_32QX0FNB0V3');
    expect(result.page.replacements).toHaveLength(page.replacements.length - 1);
    expect(result.dropped).toEqual([{ id: 'e_32QX0FNB0V3', name: 'haystack', reason: expect.stringMatching(/measurement/) }]);
  });
  it('refuses the page without throwing when fewer than two remain', () => {
    const page = byId('e_126THNX952P');
    const gone = new Set(page.replacements.slice(1).map(r => r.id));
    let result: ReturnType<typeof admitPage> | undefined;
    expect(() => { result = admitPage(page, id => gone.has(id) ? { ...registry(id)!, current: false } : registry(id)); }).not.toThrow();
    expect(result!.admitted).toBe(false);
    expect(result!.reasons.join(' ')).toMatch(/fewer than 2/);
  });
});

describe('a short page (traffic-first amendment 2026-12-17)', () => {
  // Purpose, way of use, licence and source only: no reasons, roles or carry-over notes.
  const short = (): AlternativesPage => {
    const page = ollama();
    const reps = page.replacements.slice(0, 2).map(({ role, replaces, portability, reason, ...rest }) => rest);
    return { query: page.query, task: page.task, demand: page.demand, source: { ...page.source, boundary: undefined }, replacements: reps };
  };
  it('passes with two replacements and lists them in one group of systems that do the same job', () => {
    const result = admitPage(short(), registry);
    expect(result.admitted).toBe(true);
    expect(result.page.reasons.map(r => r.key)).toEqual([SAME_JOB]);
    expect(result.page.replacements.every(r => r.reason === SAME_JOB)).toBe(true);
    expect(groupReplacements(result.page.reasons, result.page.replacements)).toHaveLength(1);
  });
  it('still needs a way of use and a neutral purpose', () => {
    const noUse = short(); noUse.replacements[0].use = '';
    expect(() => admitPage(noUse, registry)).toThrow(/use is required/);
    const judged = short(); judged.replacements[0].purpose = 'It is unmaintained.';
    expect(() => admitPage(judged, registry)).toThrow(/judgement/);
  });
  it('refuses a short page with one replacement left this week without throwing', () => {
    const page = short();
    const gone = new Set([page.replacements[1].id]);
    let result: ReturnType<typeof admitPage> | undefined;
    expect(() => { result = admitPage(page, id => gone.has(id) ? { ...registry(id)!, current: false } : registry(id)); }).not.toThrow();
    expect(result!.admitted).toBe(false);
    expect(normalisePage(page).rejected).toEqual([]);
  });
});
