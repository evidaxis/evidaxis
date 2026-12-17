// Static comparison pairs: archive readings for the pairs admitted in comparison-evidence.json.
import evidence from '../data/comparison-evidence.json';
import { snapshots, latest, archiveEntityById } from './archive';
import type { Snapshot } from './data';
import { ownerTypes, publicEntity, publicRepoApi, publicRepoLabel, publicRepoUrl, type Entity } from './data';
import { publicSource } from './public-source';
import {
  FAMILIES, FAMILY_META, MIN_WEEKS, admitPair, captureDate, alignFamily, assertNeutralText, checkEvidencePair, commonWindow, familyChart, fmt,
  pairCsv, pairPath, type EvidencePair, type EvidenceSystem, type Family, type Observation, type Point,
} from './compare';

// `date` is the weekly snapshot label. GitHub and OpenAlex readings carry the day the snapshot
// was captured as their source date (governance/NOTE-2026-10-18-snapshot-2026-10-10-capture-date.md);
// dependents carry their deps.dev partition. A reading without its own date stays out.
function observe(e: Entity, snap: Snapshot): Observation[] {
  const date = snap.snapshot_date, captured = captureDate(snap);
  const gh = e.axes?.github_commit_velocity, oa = e.axes?.openalex_citation_momentum, dd = e.axes?.deps_direct_dependents_momentum;
  const api = publicRepoApi(e);
  const obs = (family: Family, value: number | null | undefined, sourceDate: string | null, source: string): Observation => ({
    family, date, value: typeof value === 'number' && Number.isFinite(value) ? value : null,
    window: FAMILY_META[family].window, unit: FAMILY_META[family].unit, sourceDate, source,
  });
  const linked = oa && oa.status !== 'absent' && e.openalex_work_ids?.length;
  return [
    obs('commits', gh?.recent_weekly_commits, captured, `${api}/stats/commit_activity`),
    obs('citations', linked ? oa.total_citations : null, captured, linked ? `https://api.openalex.org/works?filter=openalex:${e.openalex_work_ids.join('|')}` : ''),
    obs('dependents', dd && dd.status !== 'out_of_panel' ? dd.latest : null, dd?.as_of_partition ?? null, `https://evidaxis.org/snapshots/${date}/snapshot.json`),
    obs('stars', gh?.stars_not_scored, captured, api),
  ];
}

export type History = { dates: string[]; observations: Observation[] };
/** Weekly readings of one system up to the selected latest snapshot, as buildEntityUniverse reads them. */
export function pairHistory(id: string, snaps: Snapshot[] = snapshots, latestDate: string = latest.snapshot_date): History {
  const rows = snaps.filter(s => s.snapshot_date <= latestDate)
    .flatMap(s => s.entities.filter(e => e.entity_id === id).map(e => ({ snap: s, e })));
  return { dates: rows.map(r => r.snap.snapshot_date), observations: rows.flatMap(r => observe(r.e, r.snap)) };
}

const familyText = (f: Family, p: Point, a: string, b: string) => {
  const diff = `${a} minus ${b} is ${fmt(p.difference)}`;
  switch (f) {
    case 'commits': return `In the snapshot captured on ${p.sourceDate}, GitHub recorded ${fmt(p.left)} commits per week for ${a} and ${fmt(p.right)} for ${b}, both averaged over the same trailing 12 weeks.`;
    case 'citations': return `OpenAlex indexed ${fmt(p.left)} citing works for ${a} and ${fmt(p.right)} for ${b} as of ${p.sourceDate}; ${diff}.`;
    case 'dependents': return `deps.dev counted ${fmt(p.left)} direct dependents of ${a} and ${fmt(p.right)} of ${b} in the weekly partition of ${p.sourceDate}; ${diff}.`;
    case 'stars': return `GitHub counted ${fmt(p.left)} stars for ${a} and ${fmt(p.right)} for ${b} on ${p.sourceDate}.`;
  }
};

/** A pair the weekly data no longer supports: no page, no sitemap entry, no links. */
export type ExcludedPair = { excluded: true; ids: string[]; query: string; reasons: string[] };

/** One side of a pair: identity already resolved, plus its weekly history. */
export type PairSystem = History & { id: string; name: string; claim: EvidenceSystem; repoLabel: string; repoUrl: string | null };

/** Admission and page content from two resolved systems. Pure: no archive or registry lookups
 * beyond the source projection, so failure paths are tested on fixed in-memory records. */
export function assemblePair(p: EvidencePair, left: PairSystem, right: PairSystem) {
  const ids = p.ids as [string, string];
  const names = [left.name, right.name] as [string, string];
  const window = commonWindow(left.dates, right.dates);
  const all = Object.fromEntries(FAMILIES.map(f => [f, alignFamily(
    left.observations.filter(o => o.family === f), right.observations.filter(o => o.family === f), window)])) as Record<Family, Point[]>;
  const admission = admitPair(window, all);
  if (!admission.admitted) return { excluded: true, ids, query: p.query, reasons: admission.reasons } as ExcludedPair;
  const families = Object.fromEntries(admission.families.map(f => [f, all[f]])) as Partial<Record<Family, Point[]>>;
  // Each missing family is named plainly, with the system that lacks the reading.
  const absent = FAMILIES.filter(f => !admission.families.includes(f)).map(f => {
    const has = (r: PairSystem) => r.observations.some(o => o.family === f && o.value !== null && o.sourceDate && window.includes(o.date));
    const missing = [left, right].filter(r => !has(r)).map(r => r.name);
    const what = { citations: 'No OpenAlex citations', dependents: 'No dated deps.dev dependents', commits: 'No GitHub commit counts', stars: 'No GitHub star counts' }[f];
    return { family: f, text: missing.length
      ? `${what} recorded for ${missing.join(' or ')} in these weeks.`
      : `${FAMILY_META[f].label} are not compared: the two systems have fewer than ${MIN_WEEKS} readings on the same dates.` };
  });
  const latestPoints = admission.families.map(f => ({ family: f, point: families[f]!.at(-1)! }));
  const sentences = latestPoints.map(({ family, point }) => familyText(family, point, names[0], names[1]));
  const windowText = `Each measure is read on the same ${window.length} weekly snapshots, labelled ${window[0]} to ${window.at(-1)}, for both systems.`;
  const answer = [...sentences, ...absent.map(a => a.text), windowText].join(' ');
  assertNeutralText(answer, `answer ${p.query}`);
  const charts = admission.families.map(f => ({ family: f, svg: familyChart(f, families[f]!, window, names), points: families[f]! }));
  // Each system's description source goes through the current public projection.
  const roles = [left, right].map(r => ({ ...r, source: publicSource(r.claim.source, ownerTypes) }));
  // Title and heading follow the order people search in; URL, table and charts keep the canonical ID order.
  const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, '');
  const searched = p.query.split(' vs ').map(norm);
  const headline = norm(names[1]) === searched[0] && norm(names[0]) === searched[1] ? `${names[1]} vs ${names[0]}` : `${names[0]} vs ${names[1]}`;
  return {
    ids, path: pairPath(ids[0], ids[1]), query: p.query, headline, evidence: p, names, left, right, roles, window, families, admission,
    absent, latest: latestPoints, answer, answerLead: sentences[0], answerRest: [...sentences.slice(1), ...absent.map(a => a.text), windowText].join(' '),
    charts, csv: pairCsv(ids, names, families), differenceSources: (p.difference?.sources ?? []).map(u => publicSource(u, ownerTypes)),
  };
}

/** Authoring errors in the evidence throw; weekly data (identity, readings) only excludes the pair. */
export function buildPair(p: EvidencePair, historyOf: (id: string) => History = id => pairHistory(id)) {
  checkEvidencePair(p);
  const ids = p.ids as [string, string];
  const problems: string[] = [];
  const systems = ids.map(id => {
    const record = archiveEntityById.get(id);
    if (!record) { problems.push(`${id} is not in the archive`); return null; }
    const e = record.entity, claim = p.systems[id];
    if (ownerTypes.repos[e.github_repo]?.repo_id !== claim.repo_id) { problems.push(`${id} does not resolve to repository ID ${claim.repo_id}`); return null; }
    const name = String(publicEntity(e).name ?? '');
    if (name.toLowerCase() !== claim.name.toLowerCase()) { problems.push(`${id} is named ${name}, not ${claim.name}`); return null; }
    return { id, name, claim, repoLabel: publicRepoLabel(e), repoUrl: publicRepoUrl(e), ...historyOf(id) } as PairSystem;
  });
  if (problems.length) return { excluded: true, ids, query: p.query, reasons: problems } as ExcludedPair;
  return assemblePair(p, systems[0]!, systems[1]!);
}

type Built = ReturnType<typeof buildPair>;
export type ComparisonPair = Exclude<Built, ExcludedPair>;
const isExcluded = (b: Built): b is ExcludedPair => 'excluded' in b;

/** Removing the names and shared wording must still leave each answer distinct. The answers come
 * from weekly data, so a repeated answer excludes the later pair instead of failing the build. */
export function distinctAnswers(built: Built[]): Built[] {
  const seen = new Set<string>();
  return built.map(b => {
    if (isExcluded(b)) return b;
    const key = b.names.reduce((s, n) => s.split(n).join('#'), b.answer).replace(/[A-Za-z#.,;:()]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (seen.has(key)) return { excluded: true, ids: b.ids, query: b.query, reasons: ['the answer repeats another pair once names are removed'] } as ExcludedPair;
    seen.add(key);
    return b;
  });
}

const evidencePairs = evidence.pairs as EvidencePair[];
const paths = evidencePairs.map(p => pairPath(p.ids[0], p.ids[1]));
if (new Set(paths).size !== paths.length) throw new Error('Duplicate comparison pair');
const built = distinctAnswers(evidencePairs.map(p => buildPair(p)));
export const comparisonPairs: ComparisonPair[] = built.filter((b): b is ComparisonPair => !isExcluded(b));
/** Evidence pairs that the current archive does not support, with the reasons. */
export const excludedPairs: ExcludedPair[] = built.filter(isExcluded);

/** Published pairs of one system, for the "Compared with" line on its card. */
const pairsBySystem = new Map<string, { name: string; path: string }[]>();
for (const c of comparisonPairs) c.ids.forEach((id, i) => {
  const other = { name: c.names[1 - i], path: c.path };
  pairsBySystem.set(id, [...(pairsBySystem.get(id) ?? []), other]);
});
for (const list of pairsBySystem.values()) list.sort((a, b) => a.name.localeCompare(b.name, 'en'));
export const comparedWith = (id: string): { name: string; path: string }[] => pairsBySystem.get(id) ?? [];
