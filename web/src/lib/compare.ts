// Comparison of two systems (site plan П13, governance/COMPARISON-ADMISSION-2026-12-16.md).
// Pure functions only: the pages assemble archive readings in compare-pairs.ts.
import { GH_REF } from './public-source-ref';

/** Tool readings: one value per measure for the latest snapshot. */
export type ComparisonReading = { value: number | null; date: string | null; window: string };
export type ComparisonSystem = { id: string; name: string; readings: ComparisonReading[]; snapshot?: string };
/** Capture day of a weekly snapshot. The snapshot label names the release; GitHub and OpenAlex
 * readings carry the day they were captured (governance/NOTE-2026-10-18-snapshot-2026-10-10-capture-date.md). */
export const captureDate = (s: { captured_at?: unknown }): string | null =>
  typeof s.captured_at === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s.captured_at) ? s.captured_at.slice(0, 10) : null;

/** Tool input: an entity ID, "Name (e_ID)" or a name. A name shared by several systems
 * returns every candidate, so the reader chooses an ID instead of getting one at random. */
export type SystemMatch<T> = { system: T } | { candidates: T[] } | null;
export function resolveSystem<T extends { id: string; name: string }>(text: string, systems: T[]): SystemMatch<T> {
  const value = text.trim();
  const id = /^e_[0-9A-Z]+$/.test(value) ? value : value.match(/\((e_[0-9A-Z]+)\)\s*$/)?.[1];
  if (id) { const hit = systems.find(s => s.id === id); return hit ? { system: hit } : null; }
  const named = systems.filter(s => s.name.toLowerCase() === value.toLowerCase());
  return named.length === 1 ? { system: named[0] } : named.length > 1 ? { candidates: named } : null;
}

// A difference is meaningful only for the same observation date and window.
export function comparisonRows(left: ComparisonSystem, right: ComparisonSystem) {
  if (left.id === right.id) throw new Error('Choose two different systems');
  return left.readings.map((a, i) => {
    const b = right.readings[i];
    const comparable = !!b && a.value !== null && b.value !== null && !!a.date && a.date === b.date && a.window === b.window;
    return { left: a, right: b, difference: comparable ? a.value! - b.value! : null };
  });
}

export const FAMILIES = ['commits', 'citations', 'dependents', 'stars'] as const;
export type Family = typeof FAMILIES[number];
export const FAMILY_META: Record<Family, { label: string; unit: string; window: string; source: string }> = {
  commits: { label: 'Commits per week', unit: 'commits/wk', window: 'trailing 12-week average', source: 'GitHub' },
  citations: { label: 'Citing works', unit: 'citing works', window: 'all years, indexed to date', source: 'OpenAlex' },
  dependents: { label: 'Direct dependents', unit: 'packages', window: 'weekly partition', source: 'deps.dev' },
  stars: { label: 'Stars', unit: 'stars', window: 'count at capture', source: 'GitHub' },
};
// Relaxed 2026-12-17 (governance/COMPARISON-ADMISSION-2026-12-16.md, amendment): two common weekly
// snapshots and one measured family publish a pair; missing families are named on the page.
export const MIN_WEEKS = 2;
export const MIN_FAMILIES = 1;
/** Monthly Google US searches a pair needs (largest of the latest month and the annual average). */
export const MIN_DEMAND = 10;

/** One recorded value. `date` is the Evidaxis snapshot; `sourceDate` the date the source value refers to. */
export type Observation = {
  family: Family; date: string; value: number | null; window: string; unit: string;
  sourceDate: string | null; source: string;
};
export type Point = {
  family: Family; date: string; sourceDate: string; left: number; right: number; difference: number;
  leftSource: string; rightSource: string;
};

/** Pair two observations. Different dates, windows, units or source dates are not comparable. */
export function pairedValue(a: Observation, b: Observation): Point {
  if (a.family !== b.family) throw new Error(`Different measures: ${a.family} and ${b.family}`);
  if (a.date !== b.date) throw new Error(`Different snapshot dates: ${a.date} and ${b.date}`);
  if (a.window !== b.window || a.unit !== b.unit) throw new Error(`Different windows for ${a.family}: ${a.window} and ${b.window}`);
  if (!a.sourceDate || !b.sourceDate) throw new Error(`Undated ${a.family} reading on ${a.date}`);
  if (a.sourceDate !== b.sourceDate) throw new Error(`Different source dates for ${a.family}: ${a.sourceDate} and ${b.sourceDate}`);
  if (a.value === null || b.value === null) throw new Error(`Missing ${a.family} reading on ${a.date}`);
  return { family: a.family, date: a.date, sourceDate: a.sourceDate, left: a.value, right: b.value,
    difference: a.value - b.value, leftSource: a.source, rightSource: b.source };
}

const comparable = (a: Observation, b: Observation | undefined): b is Observation => !!b && a.family === b.family
  && a.date === b.date && a.window === b.window && a.unit === b.unit && !!a.sourceDate && a.sourceDate === b.sourceDate
  && a.value !== null && b.value !== null;

/** Matched points of one measure inside the window; undated or unmatched observations are left out. */
export function alignFamily(left: Observation[], right: Observation[], window: string[]): Point[] {
  const dates = new Set(window);
  return left.filter(a => dates.has(a.date))
    .map(a => ({ a, b: right.find(b => b.family === a.family && b.date === a.date) }))
    .filter(({ a, b }) => comparable(a, b))
    .map(({ a, b }) => pairedValue(a, b!))
    .sort((x, y) => x.date.localeCompare(y.date));
}

/** Canonical order: ASCII order of entity IDs. Identical IDs are not a comparison. */
export function canonicalIds(a: string, b: string): [string, string] {
  if (!/^e_[0-9A-Z]+$/.test(a) || !/^e_[0-9A-Z]+$/.test(b)) throw new Error(`Not an entity ID: ${a}, ${b}`);
  if (a === b) throw new Error('Choose two different systems');
  return a < b ? [a, b] : [b, a];
}
export const pairPath = (a: string, b: string) => { const [x, y] = canonicalIds(a, b); return `/compare/${x}/${y}/`; };

/** Weekly window: common snapshot dates within the 13 weeks that end at the latest common date. */
export function commonWindow(left: string[], right: string[], weeks = 13): string[] {
  const shared = left.filter(d => right.includes(d)).sort();
  const last = shared.at(-1);
  if (!last) return [];
  const start = new Date(Date.parse(`${last}T00:00:00Z`) - (weeks - 1) * 604800000).toISOString().slice(0, 10);
  return shared.filter(d => d >= start);
}

/** Admission rule 4 (amended 2026-12-17): at least MIN_WEEKS common weekly dates and MIN_FAMILIES measure
 * families with at least MIN_WEEKS matched readings each. */
export function admitPair(window: string[], families: Partial<Record<Family, Point[]>>) {
  const admitted = FAMILIES.filter(f => (families[f]?.length ?? 0) >= MIN_WEEKS);
  const reasons = [
    ...(window.length < MIN_WEEKS ? [`${window.length} common weekly dates, fewer than ${MIN_WEEKS}`] : []),
    ...(admitted.length < MIN_FAMILIES ? [`${admitted.length} comparable measure families, fewer than ${MIN_FAMILIES}`] : []),
  ];
  return { admitted: reasons.length === 0, families: admitted, reasons };
}

const JUDGEMENT = /\b(?:dead|abandoned|dormant|stale|unmaintained|declining|suspended)\b/i;
// Wording may describe values and roles, never designate a winner.
const WINNER = /\b(?:winners?|wins?|won|beats?|better|best|worse|worst|superior|inferior|outperform\w*|leader|leads|leading|ahead|champion|losers?|preferred|recommended)\b|\b(?:faster|slower|stronger|weaker|more popular|less popular) than\b/i;

export function assertNeutralText(text: string, where = 'comparison text'): string {
  if (/\u2014/.test(text)) throw new Error(`${where}: contains U+2014`);
  const judgement = text.match(JUDGEMENT);
  if (judgement) throw new Error(`${where}: judgement word "${judgement[0]}"`);
  const winner = text.match(WINNER);
  if (winner) throw new Error(`${where}: winner wording "${winner[0]}"`);
  return text;
}

/** Both series share stroke width, colour and opacity; only dash and marker shape tell them apart. */
export const SERIES_STYLES = [
  { stroke: '#20272a', width: 2, opacity: 1, dash: '', marker: 'circle' },
  { stroke: '#20272a', width: 2, opacity: 1, dash: '6 4', marker: 'square' },
] as const;
export type SeriesStyle = { stroke: string; width: number; opacity: number; dash: string; marker: string };

export function assertEqualEmphasis(styles: readonly SeriesStyle[]) {
  const [a, ...rest] = styles;
  for (const b of rest) {
    if (b.stroke !== a.stroke || b.width !== a.width || b.opacity !== a.opacity) throw new Error('Series differ in emphasis');
  }
}

/** Rendered pair markup must not single out either system. */
export function assertNoWinnerHighlight(html: string) {
  if (/<mark\b/i.test(html)) throw new Error('Highlighted value (<mark>)');
  if (/class="[^"]*\b(?:winner|leader|highlight|best|top)\b[^"]*"/i.test(html) || /data-winner/i.test(html)) throw new Error('Winner class on a value');
  if (/<td\b[^>]*>(?:(?!<\/td>)[\s\S])*<(?:strong|b)\b/i.test(html)) throw new Error('Emphasised table value');
  const widths = new Set([...html.matchAll(/<(?:path|polyline)\b[^>]*data-series[^>]*stroke-width="([\d.]+)"/g)].map(m => m[1]));
  if (widths.size > 1) throw new Error('Chart series drawn with different stroke widths');
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ');
  assertNeutralText(text, 'pair page');
}

export type EvidenceSystem = {
  name: string; repository: string; repo_id: number; identity: string; identity_note: string;
  purpose: string; source: string; checked: string;
  /** One line naming another archived system with the same name, when the query could mean it. */
  namesake?: string;
};
export const RELATIONS = { same_task: 'Shared task', layers_of_one_task: 'One task, two layers', related: 'Where they meet' } as const;
export type EvidencePair = {
  ids: string[]; query: string; relation: string; task: string; scenarios?: string[];
  demand: { value: number; month: string; annual_average: number; measured: string; market: string; meets: string };
  difference?: { text: string; sources: string[] };
  systems: Record<string, EvidenceSystem>;
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** An https URL or a person-free repository reference gh:<repo_id>[/<path>@<revision>]. */
const isSource = (u: string) => u.startsWith('https://') || GH_REF.test(u);
const sentences = (s: string) => s.split(/(?<=[.!?])\s+(?=[A-Z])/).filter(Boolean).length;

/** Evidence checks that need no archive: canonical IDs, confirmed identity, sourced roles, measured demand. */
export function checkEvidencePair(p: EvidencePair): EvidencePair {
  const where = `pair ${p.query}`;
  const [a, b] = canonicalIds(p.ids[0], p.ids[1]);
  if (p.ids.length !== 2 || p.ids[0] !== a || p.ids[1] !== b) throw new Error(`${where}: IDs must be two distinct IDs in ASCII order`);
  if (Object.keys(p.systems).sort().join() !== [a, b].join()) throw new Error(`${where}: systems must describe exactly the two IDs`);
  if (!(p.demand?.value >= MIN_DEMAND) || !ISO.test(p.demand.measured) || !/^\d{4}-\d{2}$/.test(p.demand.month)) throw new Error(`${where}: demand below ${MIN_DEMAND} searches or undated`);
  if (!(p.relation in RELATIONS) || !p.task) throw new Error(`${where}: shared task missing`);
  // Use cases and a difference beyond the counters are optional; when given, the difference is sourced.
  if (p.scenarios && p.scenarios.length < 2) throw new Error(`${where}: list two use cases or none`);
  if (p.difference && (!p.difference.text || !p.difference.sources.length || p.difference.sources.some(u => !isSource(u)))) throw new Error(`${where}: sourced difference required`);
  for (const id of [a, b]) {
    const s = p.systems[id];
    if (s.identity !== 'confirmed') throw new Error(`${where}: ${s.name} (${id}) is an unconfirmed namesake`);
    if (!Number.isInteger(s.repo_id) || !s.repository.includes('/')) throw new Error(`${where}: ${id} lacks a repository ID`);
    if (!s.purpose || sentences(s.purpose) > 2) throw new Error(`${where}: purpose of ${id} must be one or two sentences`);
    if (!isSource(s.source) || !ISO.test(s.checked)) throw new Error(`${where}: purpose of ${id} needs a source and check date`);
    assertNeutralText(s.purpose, `${where} purpose ${id}`);
    if (s.namesake !== undefined) assertNeutralText(s.namesake, `${where} namesake ${id}`);
  }
  for (const text of [p.task, ...(p.scenarios ?? []), ...(p.difference ? [p.difference.text] : [])]) assertNeutralText(text, where);
  return p;
}

const fmtNumber = (n: number) => Number(n.toFixed(1)).toLocaleString('en-US', { maximumFractionDigits: 1 });
export const fmt = (n: number | null) => n === null ? 'no reading' : fmtNumber(n);

/** Rounded upper bound shared by both series, so neither gets its own scale. */
export function sharedScale(points: Point[]): number {
  const max = Math.max(0, ...points.flatMap(p => [p.left, p.right]));
  if (max === 0) return 1;
  const step = 10 ** Math.floor(Math.log10(max));
  return [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map(m => m * step).find(v => v >= max)!;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Small line chart: both systems on one scale from zero, dates on a shared axis. */
export function familyChart(family: Family, points: Point[], window: string[], names: [string, string]): string {
  const W = 400, H = 210, L = 56, R = 104, T = 16, B = 34;
  const max = sharedScale(points);
  const x = (date: string) => L + (window.length < 2 ? 0 : window.indexOf(date) / (window.length - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const meta = FAMILY_META[family];
  const series = ([0, 1] as const).map(side => {
    const style = SERIES_STYLES[side];
    const pts = points.map(p => [x(p.date), y(side === 0 ? p.left : p.right)] as const);
    const d = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`).join(' ');
    const markers = pts.map(([px, py]) => style.marker === 'circle'
      ? `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="3" fill="#fff" stroke="${style.stroke}" stroke-width="1.5"/>`
      : `<rect x="${(px - 3).toFixed(1)}" y="${(py - 3).toFixed(1)}" width="6" height="6" fill="#fff" stroke="${style.stroke}" stroke-width="1.5"/>`).join('');
    return { d, markers, style, last: pts.at(-1) };
  });
  // Direct labels at the line ends, pushed apart when the two values nearly coincide.
  const lastPoint = points.at(-1)!;
  let [ya, yb] = series.map(s => s.last?.[1] ?? 0);
  if (Math.abs(ya - yb) < 26) { const mid = (ya + yb) / 2, up = ya <= yb ? -13 : 13; ya = mid + up; yb = mid - up; }
  const label = (side: 0 | 1, yy: number) => `<text x="${W - R + 8}" y="${(yy - 2).toFixed(1)}" class="cmp-label">${esc(names[side])}</text><text x="${W - R + 8}" y="${(yy + 12).toFixed(1)}" class="cmp-value">${esc(fmt(side === 0 ? lastPoint.left : lastPoint.right))}</text>`;
  // The axis names weekly snapshots; the last reading carries its own source date, as in the answer and CSV.
  const alt = `${meta.label}, ${meta.source}, weekly snapshots ${window[0]} to ${window.at(-1)}, one scale from 0 to ${fmt(max)}. ${names[0]}: ${fmt(lastPoint.left)}; ${names[1]}: ${fmt(lastPoint.right)}, recorded on ${lastPoint.sourceDate}.`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(alt)}" class="cmp-chart-svg" xmlns="http://www.w3.org/2000/svg"><title>${esc(alt)}</title>`
    + `<line x1="${L}" y1="${y(max)}" x2="${W - R}" y2="${y(max)}" class="cmp-grid"/><line x1="${L}" y1="${y(0)}" x2="${W - R}" y2="${y(0)}" class="cmp-axis"/>`
    + `<text x="${L - 6}" y="${y(max) + 4}" text-anchor="end" class="cmp-tick">${esc(fmt(max))}</text><text x="${L - 6}" y="${y(0) + 4}" text-anchor="end" class="cmp-tick">0</text>`
    + `<text x="${L}" y="${H - 10}" class="cmp-tick">${esc(window[0])}</text><text x="${W - R}" y="${H - 10}" text-anchor="end" class="cmp-tick">${esc(window.at(-1)!)}</text>`
    + series.map((s, i) => `<path d="${s.d}" fill="none" data-series="${i}" stroke="${s.style.stroke}" stroke-width="${s.style.width}" stroke-opacity="${s.style.opacity}"${s.style.dash ? ` stroke-dasharray="${s.style.dash}"` : ''}/>${s.markers}`).join('')
    + label(0, ya) + label(1, yb) + `</svg>`;
}

const csvCell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

/** values.csv: every matched weekly value of the admitted measures, first minus second. */
export function pairCsv(ids: [string, string], names: [string, string], families: Partial<Record<Family, Point[]>>): string {
  const head = ['snapshot_date', 'measure', 'unit', 'window', 'source_date', 'first_id', 'first_name', 'first_value',
    'second_id', 'second_name', 'second_value', 'difference_first_minus_second', 'first_source', 'second_source'];
  const rows = FAMILIES.flatMap(f => (families[f] ?? []).map(p => [p.date, FAMILY_META[f].label, FAMILY_META[f].unit, FAMILY_META[f].window,
    p.sourceDate, ids[0], names[0], p.left, ids[1], names[1], p.right, Number(p.difference.toFixed(3)), p.leftSource, p.rightSource]));
  return [head, ...rows].map(r => r.map(csvCell).join(',')).join('\n') + '\n';
}
