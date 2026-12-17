// Static comparison pairs: archive readings for the pairs admitted in comparison-evidence.json.
import evidence from '../data/comparison-evidence.json';
import { snapshots, archiveEntityById } from './archive';
import { ownerTypes, publicEntity, publicRepoApi, publicRepoLabel, publicRepoUrl, type Entity } from './data';
import {
  FAMILIES, FAMILY_META, admitPair, alignFamily, assertNeutralText, checkEvidencePair, commonWindow, familyChart, fmt,
  pairCsv, pairPath, type EvidencePair, type Family, type Observation, type Point,
} from './compare';

function observe(e: Entity, date: string): Observation[] {
  const gh = e.axes?.github_commit_velocity, oa = e.axes?.openalex_citation_momentum, dd = e.axes?.deps_direct_dependents_momentum;
  const api = publicRepoApi(e);
  const obs = (family: Family, value: number | null | undefined, sourceDate: string | null, source: string): Observation => ({
    family, date, value: typeof value === 'number' && Number.isFinite(value) ? value : null,
    window: FAMILY_META[family].window, unit: FAMILY_META[family].unit, sourceDate, source,
  });
  const linked = oa && oa.status !== 'absent' && e.openalex_work_ids?.length;
  return [
    obs('commits', gh?.recent_weekly_commits, date, `${api}/stats/commit_activity`),
    obs('citations', linked ? oa.total_citations : null, date, linked ? `https://api.openalex.org/works?filter=openalex:${e.openalex_work_ids.join('|')}` : ''),
    // A dependents value without its partition date is undated and stays out of the comparison.
    obs('dependents', dd && dd.status !== 'out_of_panel' ? dd.latest : null, dd?.as_of_partition ?? null, `https://evidaxis.org/snapshots/${date}/snapshot.json`),
    obs('stars', gh?.stars_not_scored, date, api),
  ];
}

function history(id: string) {
  const rows = snapshots.flatMap(s => s.entities.filter(e => e.entity_id === id).map(e => ({ date: s.snapshot_date, e })));
  return { dates: rows.map(r => r.date), observations: rows.flatMap(r => observe(r.e, r.date)) };
}

const familyText = (f: Family, p: Point, a: string, b: string) => {
  const diff = `${a} minus ${b} is ${fmt(p.difference)}`;
  switch (f) {
    case 'commits': return `On ${p.date}, GitHub recorded ${fmt(p.left)} commits per week for ${a} and ${fmt(p.right)} for ${b}, both averaged over the same trailing 12 weeks.`;
    case 'citations': return `OpenAlex indexed ${fmt(p.left)} citing works for ${a} and ${fmt(p.right)} for ${b} as of ${p.date}; ${diff}.`;
    case 'dependents': return `deps.dev counted ${fmt(p.left)} direct dependents of ${a} and ${fmt(p.right)} of ${b} in the weekly partition of ${p.sourceDate}; ${diff}.`;
    case 'stars': return `GitHub counted ${fmt(p.left)} stars for ${a} and ${fmt(p.right)} for ${b} on ${p.date}.`;
  }
};

function build(p: EvidencePair) {
  checkEvidencePair(p);
  const ids = p.ids as [string, string];
  const records = ids.map(id => {
    const record = archiveEntityById.get(id);
    if (!record) throw new Error(`Comparison ${p.query}: ${id} is not in the archive`);
    const e = record.entity, claim = p.systems[id];
    const registered = ownerTypes.repos[e.github_repo];
    if (e.github_repo !== claim.repository || registered?.repo_id !== claim.repo_id) {
      throw new Error(`Comparison ${p.query}: ${id} does not resolve to repository ID ${claim.repo_id}`);
    }
    const name = String(publicEntity(e).name ?? '');
    if (name.toLowerCase() !== claim.name.toLowerCase()) throw new Error(`Comparison ${p.query}: ${id} is named ${name}, not ${claim.name}`);
    return { id, name, entity: e, claim, repoLabel: publicRepoLabel(e), repoUrl: publicRepoUrl(e), ...history(id) };
  });
  const [left, right] = records;
  const names = [left.name, right.name] as [string, string];
  const window = commonWindow(left.dates, right.dates);
  const all = Object.fromEntries(FAMILIES.map(f => [f, alignFamily(
    left.observations.filter(o => o.family === f), right.observations.filter(o => o.family === f), window)])) as Record<Family, Point[]>;
  const admission = admitPair(window, all);
  if (!admission.admitted) throw new Error(`Comparison ${p.query} fails admission: ${admission.reasons.join('; ')}`);
  const families = Object.fromEntries(admission.families.map(f => [f, all[f]])) as Partial<Record<Family, Point[]>>;
  const absent = FAMILIES.filter(f => !admission.families.includes(f)).map(f => {
    const has = (r: typeof left) => r.observations.some(o => o.family === f && o.value !== null && o.sourceDate && window.includes(o.date));
    const missing = [left, right].filter(r => !has(r)).map(r => r.name);
    const why = f === 'citations' ? 'no OpenAlex work is linked to' : f === 'dependents' ? 'no dated weekly dependents reading for' : 'no reading for';
    return { family: f, text: `${FAMILY_META[f].label} are not compared: ${why} ${missing.length ? missing.join(' or ') : 'both systems on the same dates'}.` };
  });
  const latest = admission.families.map(f => ({ family: f, point: families[f]!.at(-1)! }));
  const sentences = latest.map(({ family, point }) => familyText(family, point, names[0], names[1]));
  const windowText = `Each measure is read on the same ${window.length} weekly snapshots, ${window[0]} to ${window.at(-1)}, for both systems.`;
  const answer = [...sentences, ...absent.map(a => a.text), windowText].join(' ');
  assertNeutralText(answer, `answer ${p.query}`);
  const charts = admission.families.map(f => ({ family: f, svg: familyChart(f, families[f]!, window, names), points: families[f]! }));
  return {
    ids, path: pairPath(ids[0], ids[1]), query: p.query, evidence: p, names, left, right, window, families, admission,
    absent, latest, answer, answerLead: sentences[0], answerRest: [...sentences.slice(1), ...absent.map(a => a.text), windowText].join(' '),
    charts, csv: pairCsv(ids, names, families),
  };
}

export const comparisonPairs = (evidence.pairs as EvidencePair[]).map(build);
export type ComparisonPair = typeof comparisonPairs[number];

// Removing the names and shared wording must still leave each answer distinct.
const stripped = comparisonPairs.map(c => c.names.reduce((s, n) => s.split(n).join('#'), c.answer).replace(/[A-Za-z#.,;:()]+/g, ' ').replace(/\s+/g, ' ').trim());
if (new Set(stripped).size !== stripped.length) throw new Error('Two comparison answers are identical without names');
const paths = comparisonPairs.map(c => c.path);
if (new Set(paths).size !== paths.length) throw new Error('Duplicate comparison pair');
