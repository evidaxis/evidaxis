// "X alternatives" pages (site plan §6.4, П14; governance/ALTERNATIVES-ADMISSION-2026-12-17.md).
// Pure checks only: the pages read archive measurements in alternatives-pages.ts.
import { assertNeutralText } from './compare';
import { GH_REF } from './public-source-ref';

// Traffic-first amendment of 2026-12-17: 5,000 stars and two replacements are enough.
export const MIN_STARS = 5_000;
export const MIN_DEMAND = 30;
export const MIN_REPLACEMENTS = 2;
/** A page without stated reasons to switch lists its replacements in this one group. */
export const SAME_JOB = 'same-job';

export type Licence = { spdx: string | null; text: string; source: string; checked: string };
export type SourceClaim = {
  id: string; name: string; repo_id: number; identity: string; identity_note: string;
  function: string; boundary?: string; source: string; checked: string; licence: Licence;
};
export type Reason = { key: string; title: string; text: string; sources: string[] };
export type ReplacementClaim = {
  id: string; name: string; repo_id: number; identity: string;
  /** Only "replacement" is published. A complement or a port is listed under rejected candidates. */
  relation: string;
  /** True when the system needs the source to run, for example as its backend. */
  requires_source: boolean;
  /** Optional on pages without reasons to switch: such a page has one group, SAME_JOB. */
  reason?: string; role?: string; replaces?: string; purpose: string; use: string; portability?: string;
  source: string; checked: string; licence: Licence;
};
export type Demand = { value: number; month: string; annual_average: number; measured: string; market: string; file: string };
export type RejectedCandidate = { id: string; name: string; reason: string; note: string };
export type AlternativesPage = {
  query: string; task: string; demand: Demand; source: SourceClaim; reasons?: Reason[];
  replacements: ReplacementClaim[]; rejected?: RejectedCandidate[];
};
/** A page after defaults: reasons, a reason on every replacement and a rejected list are always present. */
export type NormalPage = Omit<AlternativesPage, 'reasons' | 'replacements' | 'rejected'> & {
  reasons: Reason[]; replacements: (ReplacementClaim & { reason: string })[]; rejected: RejectedCandidate[];
};

/** Fills the defaults of a short page: one group of systems that do the same job. */
export function normalisePage(page: AlternativesPage): NormalPage {
  const reasons = page.reasons?.length ? page.reasons : [{
    key: SAME_JOB, title: 'Systems that do the same job',
    text: `Each system below covers ${page.task} on its own, without ${page.source.name} underneath.`,
    sources: [page.source.source],
  }];
  return {
    ...page, reasons, rejected: page.rejected ?? [],
    replacements: page.replacements.map(r => ({ ...r, reason: r.reason ?? (page.reasons?.length ? '' : SAME_JOB) })),
  };
}
/** What the registry says about an ID: public name, repository ID, stars, whether the latest snapshot holds it. */
export type Resolved = { name: string; repo_id: number | null; stars: number | null; current: boolean };
export type Resolver = (id: string) => Resolved | null;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^e_[0-9A-Z]+$/;
const sentences = (s: string) => s.split(/(?<=[.!?])\s+(?=[A-Z])/).filter(Boolean).length;
const https = (u: string) => typeof u === 'string' && u.startsWith('https://');
/** A source is an https URL or a person-free repository reference gh:<repo_id>[/<path>@<revision>]. */
const isSource = (u: string) => https(u) || GH_REF.test(u);

function checkLicence(l: Licence | undefined, where: string) {
  // An explicit absence is allowed ("No licence file"), an empty field is not.
  if (!l || !l.text || !https(l.source) || !ISO.test(l.checked)) throw new Error(`${where}: licence or its explicit absence needs a text, a source and a check date`);
}

/** Same name is not enough: the registry ID must resolve to the claimed repository and name.
 * Returns the reason a system cannot be shown this week, or null. Data can change weekly, so
 * this never throws: the caller drops the system or refuses the page. */
function identityProblem(id: string, name: string, repoId: number, resolve: Resolver): string | null {
  const r = resolve(id);
  if (!r) return `${name} (${id}) is not in the registry`;
  if (r.repo_id !== repoId) return `${id} resolves to repository ID ${r.repo_id}, not ${repoId}; a product with the same name is not this system`;
  if (r.name.toLowerCase() !== name.toLowerCase()) return `${id} is named ${r.name}, not ${name}`;
  if (!r.current) return `${name} (${id}) has no activity measurement in the latest snapshot`;
  return null;
}

/** Evidence written by hand: a wrong claim is an authoring error and fails loudly. */
export function checkReplacement(r: ReplacementClaim, page: NormalPage): ReplacementClaim {
  const where = `${page.query}: ${r.name}`;
  if (r.relation !== 'replacement' || r.requires_source) throw new Error(`${where}: a complement of ${page.source.name} is presented as a replacement`);
  if (r.id === page.source.id) throw new Error(`${where}: the source cannot replace itself`);
  if (!ID.test(r.id)) throw new Error(`${where}: ${r.id} is not an entity ID`);
  if (r.identity !== 'confirmed') throw new Error(`${where}: ${r.name} (${r.id}) is an unconfirmed namesake`);
  if (!page.reasons.some(x => x.key === r.reason)) throw new Error(`${where}: reason ${r.reason} is not one of the page's reasons to switch`);
  if (!r.use?.trim()) throw new Error(`${where}: use is required`);
  for (const [field, value] of Object.entries({ role: r.role, replaces: r.replaces, portability: r.portability })) {
    if (value !== undefined && !value.trim()) throw new Error(`${where}: ${field} is empty`);
  }
  if (!r.purpose || sentences(r.purpose) > 2) throw new Error(`${where}: purpose must be one or two sentences`);
  if (!isSource(r.source) || !ISO.test(r.checked)) throw new Error(`${where}: purpose and way of use need a source and a check date`);
  checkLicence(r.licence, where);
  for (const text of [r.role, r.replaces, r.purpose, r.use, r.portability, r.licence.text]) if (text !== undefined) assertNeutralText(text, where);
  return r;
}

export type Dropped = { id: string; name: string; reason: string };
export type Admission = { admitted: boolean; page: NormalPage; dropped: Dropped[]; reasons: string[] };

/** Admission of one page. Authoring errors throw; weekly data only drops a replacement or refuses the page. */
export function admitPage(input: AlternativesPage, resolve: Resolver): Admission {
  const page = normalisePage(input);
  const s = page.source, where = page.query;
  if (!ID.test(s.id)) throw new Error(`${where}: ${s.id} is not an entity ID`);
  if (s.identity !== 'confirmed') throw new Error(`${where}: ${s.name} (${s.id}) is an unconfirmed namesake`);
  if (page.query !== `${s.name.toLowerCase()} alternatives`) throw new Error(`${where}: the query must be "{name} alternatives"`);
  const d = page.demand;
  if (!(d?.value >= MIN_DEMAND) || !ISO.test(d.measured) || !/^\d{4}-\d{2}$/.test(d.month)) throw new Error(`${where}: demand below ${MIN_DEMAND} searches a month or undated`);
  if (!s.function?.trim() || !page.task?.trim() || (s.boundary !== undefined && !s.boundary.trim())) throw new Error(`${where}: the replaced function is required and a stated boundary cannot be empty`);
  if (!isSource(s.source) || !ISO.test(s.checked)) throw new Error(`${where}: the source description needs a source and a check date`);
  checkLicence(s.licence, where);
  if (!page.reasons.length) throw new Error(`${where}: at least one confirmed reason to switch is required`);
  for (const reason of page.reasons) {
    if (!reason.title || !reason.text || !reason.sources.length || !reason.sources.every(isSource)) throw new Error(`${where}: reason ${reason.key} needs a title, a text and sources`);
    if (!page.replacements.some(r => r.reason === reason.key)) throw new Error(`${where}: reason ${reason.key} has no replacement`);
  }
  for (const text of [page.task, s.function, s.boundary ?? '', ...page.reasons.flatMap(x => [x.title, x.text])]) assertNeutralText(text, where);
  page.replacements.forEach(r => checkReplacement(r, page));
  const ids = page.replacements.map(r => r.id);
  if (new Set(ids).size !== ids.length) throw new Error(`${where}: a replacement is listed twice`);
  for (const c of page.rejected) {
    if (!c.reason || !c.note) throw new Error(`${where}: rejected candidate ${c.name} needs a reason`);
    if (ids.includes(c.id)) throw new Error(`${where}: ${c.name} is both a replacement and rejected`);
  }

  const reasons: string[] = [];
  const sourceProblem = identityProblem(s.id, s.name, s.repo_id, resolve);
  if (sourceProblem) reasons.push(sourceProblem);
  const stars = resolve(s.id)?.stars;
  if (!sourceProblem && !(typeof stars === 'number' && stars >= MIN_STARS)) reasons.push(`the source has ${stars ?? 'no'} stars, fewer than ${MIN_STARS.toLocaleString('en-US')}`);
  const dropped: Dropped[] = [];
  const kept = page.replacements.filter(r => {
    const problem = identityProblem(r.id, r.name, r.repo_id, resolve);
    if (problem) dropped.push({ id: r.id, name: r.name, reason: problem });
    return !problem;
  });
  if (kept.length < MIN_REPLACEMENTS) reasons.push(`${kept.length} valid replacements, fewer than ${MIN_REPLACEMENTS}; the page is not published`);
  return { admitted: reasons.length === 0, page: { ...page, replacements: kept }, dropped, reasons };
}

/** Groups in the page's reason order; inside a group A to Z by name. */
export function groupReplacements<T extends { reason: string; name: string }>(reasons: Reason[], items: T[]) {
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
  return reasons.map(reason => ({ reason, items: items.filter(i => i.reason === reason.key).sort(byName) })).filter(g => g.items.length > 0);
}

export const alternativesPath = (id: string) => `/alternatives/${id}/`;

const csvCell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export type CsvRow = {
  role: string; group: string; id: string; name: string; repository: string; licence: string; snapshot: string;
  commits_per_week: number | null; commits_date: string; stars: number | null; stars_date: string;
  direct_dependents: number | null; dependents_partition: string; card: string; compare: string;
  purpose_source: string; checked: string;
};
// commits_date and stars_date are the capture day of the snapshot; `snapshot` is its weekly label.
export const CSV_HEAD: (keyof CsvRow)[] = ['role', 'group', 'id', 'name', 'repository', 'licence', 'snapshot', 'commits_per_week', 'commits_date',
  'stars', 'stars_date', 'direct_dependents', 'dependents_partition', 'card', 'compare', 'purpose_source', 'checked'];
export const systemsCsv = (rows: CsvRow[]) => [CSV_HEAD, ...rows.map(r => CSV_HEAD.map(k => r[k]))].map(r => r.map(csvCell).join(',')).join('\n') + '\n';
