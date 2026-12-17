import { assertPublicText } from './facets';

// Search-facing <title> and meta description of a template-B card. They lead
// with the measured values the card already shows (stars, commits per week,
// dependents, citations) in the words people search with. The protected
// headline-experiment shells never reach this module; JSON-LD and H1 keep
// their own wording.
type Tile = { key: string; value: number | null; median: number | null };
export type CardMetaInput = {
  entity: { name: string };
  display: { tiles: Tile[] };
  availability?: { last_measured: string; latest_snapshot: string };
};

export const TITLE_MAX = 70;
export const DESCRIPTION_MAX = 160;

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const whole = (n: number) => Math.round(n).toLocaleString('en-US');
// Weekly rates: one decimal below ten, whole numbers above.
const rate = (n: number) => n >= 10 ? whole(n) : Number(n.toFixed(1)).toLocaleString('en-US');
const perWeek = (n: number) => `${rate(n)} ${rate(n) === '1' ? 'commit' : 'commits'}/week`;
// Titles round large star counts to three significant figures (29,412 -> 29,400)
// so a weekly drift of a few stars does not churn the title.
const roughly = (n: number) => {
  if (n < 10000) return whole(n);
  const step = 10 ** (Math.floor(Math.log10(n)) - 2);
  return whole(Math.round(n / step) * step);
};

function readings(m: CardMetaInput) {
  const tile = (key: string) => m.display.tiles.find(t => t.key === key);
  const value = (key: string) => { const v = tile(key)?.value; return finite(v) ? v : null; };
  const positive = (key: string) => { const v = value(key); return v !== null && v > 0 ? v : null; };
  const median = tile('commits')?.median;
  return {
    stars: value('stars'), commits: value('commits'), dependents: positive('dependents'), citations: positive('citations'),
    commitsMedian: finite(median) ? median : null,
  };
}

const fitting = (candidates: string[], max: number) => candidates.find(c => c.length <= max) ?? candidates.at(-1)!;

export function cardTitle(m: CardMetaInput): string {
  const name = m.entity.name;
  const r = readings(m);
  const github = r.stars !== null || r.commits !== null;
  const facts: string[] = [];
  if (r.stars !== null) facts.push(`${roughly(r.stars)} stars`);
  if (r.commits !== null) facts.push(perWeek(r.commits));
  if (facts.length < 2 && r.dependents !== null) facts.push(`${whole(r.dependents)} dependents`);
  if (facts.length < 2 && r.citations !== null) facts.push(`${whole(r.citations)} citations`);
  let candidates: string[];
  if (!facts.length) {
    const topic = github ? 'GitHub stats and activity' : 'stats and activity';
    candidates = [`${name} ${topic}, updated weekly | Evidaxis`, `${name} ${topic} | Evidaxis`, `${name} stats | Evidaxis`];
  } else {
    const topics = github ? ['GitHub stats and activity', 'GitHub stats']
        : r.citations !== null && r.dependents !== null ? ['citations and dependents', 'stats']
          : r.citations !== null ? ['citations and usage', 'citations'] : ['dependents and usage', 'stats'];
    const tail = facts.join(', ');
    candidates = [...topics.map(t => `${name} ${t}: ${tail} | Evidaxis`), `${name}: ${tail} | Evidaxis`, `${name}: ${tail}`];
  }
  return assertPublicText(fitting(candidates, TITLE_MAX), name);
}

export function cardDescription(m: CardMetaInput): string {
  const name = m.entity.name;
  const r = readings(m);
  const usage = (openalex: boolean) => [
    r.dependents !== null ? `${whole(r.dependents)} direct ${r.dependents === 1 ? 'dependent' : 'dependents'}` : null,
    r.citations !== null ? `${whole(r.citations)} ${openalex ? 'OpenAlex ' : ''}${r.citations === 1 ? 'citation' : 'citations'}` : null,
  ].filter((s): s is string => s !== null);
  const lead = (withMedian: boolean) => {
    const median = withMedian && r.commitsMedian !== null ? ` (niche median ${rate(r.commitsMedian)})` : '';
    if (r.stars !== null && r.commits !== null) return `${name} has ${whole(r.stars)} GitHub stars and averages ${perWeek(r.commits)}${median}.`;
    if (r.stars !== null) return `${name} has ${whole(r.stars)} GitHub stars.`;
    if (r.commits !== null) return `${name} averages ${perWeek(r.commits)}${median}.`;
    return null;
  };
  const second = (openalex: boolean) => {
    const list = usage(openalex);
    if (!list.length) return null;
    return lead(false) === null ? `${name} has ${list.join(' and ')}.` : `${list.join(', ')}.`;
  };
  const stale = m.availability && m.availability.last_measured !== m.availability.latest_snapshot;
  const tails = stale
    ? [`Last measured ${m.availability!.last_measured}, with charts, history and source records, CC0 data.`,
      `Last measured ${m.availability!.last_measured}, with source records, CC0 data.`, `Last measured ${m.availability!.last_measured}, CC0 data.`]
    : ['Updated weekly with charts, history and source records, CC0 data.', 'Updated weekly with source records, CC0 data.', 'Updated weekly, CC0 data.'];
  const fallback = `${name}: weekly measurements of commits, stars, dependents and citations.`;
  const build = (withMedian: boolean, openalex: boolean, withUsage: boolean, tail: string) => {
    const first = lead(withMedian), next = withUsage ? second(openalex) : null;
    return [first ?? (next ? null : fallback), next, tail].filter(Boolean).join(' ');
  };
  // Richest wording first: each step drops the least important detail, and
  // within a step the longest closing sentence that still fits wins.
  const steps: [boolean, boolean, boolean][] = [[true, true, true], [true, false, true], [false, false, true], [true, false, false], [false, false, false]];
  const candidates = steps.flatMap(([median, openalex, withUsage]) => tails.map(tail => build(median, openalex, withUsage, tail)));
  return assertPublicText(fitting(candidates, DESCRIPTION_MAX), name);
}
