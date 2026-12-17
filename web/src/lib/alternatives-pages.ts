// Alternatives pages: archive measurements for the pages admitted in replacement-evidence.json.
// Weekly data never stops the build: a replacement without a current measurement is dropped,
// and a page left with fewer than two replacements is not published and loses its card link.
import evidence from '../data/replacement-evidence.json';
import { archiveEntityById } from './archive';
import { ownerTypes, publicEntity, publicRepoApi, publicRepoLabel, publicRepoUrl } from './data';
import { comparisonPairs } from './compare-pairs';
import { assertNeutralText, captureDate, fmt, pairPath } from './compare';
import { publicSource } from './public-source';
import {
  SAME_JOB, admitPage, alternativesPath, groupReplacements, systemsCsv,
  type AlternativesPage, type CsvRow, type Dropped, type ReplacementClaim, type Resolver,
} from './alternatives';

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : null;

export const resolveFromArchive: Resolver = (id: string) => {
  const record = archiveEntityById.get(id);
  if (!record) return null;
  const e = record.entity;
  return {
    name: String(publicEntity(e).name ?? ''),
    repo_id: ownerTypes.repos[e.github_repo]?.repo_id ?? null,
    stars: num(e.axes?.github_commit_velocity?.stars_not_scored),
    current: record.lastSeenSnapshot === record.latestSnapshot,
  };
};

export type Reading = { value: number | null; date: string | null; source: string };
/** Latest archived readings of one system. `snapshot` is the weekly label; GitHub readings carry
 * the capture day of that snapshot, dependents their deps.dev partition. */
export function measureFromArchive(id: string) {
  const record = archiveEntityById.get(id)!;
  const e = record.entity, snapshot = record.snapshot.snapshot_date, captured = captureDate(record.snapshot);
  const gh = e.axes?.github_commit_velocity, dd = e.axes?.deps_direct_dependents_momentum;
  const api = publicRepoApi(e);
  // A dependents value without its partition date is undated and is not shown.
  const dependents: Reading | null = dd && dd.status !== 'out_of_panel' && num(dd.latest) !== null && dd.as_of_partition
    ? { value: num(dd.latest), date: dd.as_of_partition, source: `https://evidaxis.org/snapshots/${snapshot}/snapshot.json` } : null;
  return {
    id, name: String(publicEntity(e).name ?? ''), snapshot, captured, card: `/e/${id}/`,
    repoLabel: publicRepoLabel(e), repoUrl: publicRepoUrl(e),
    commits: { value: num(gh?.recent_weekly_commits), date: captured, source: `${api}/stats/commit_activity` } as Reading,
    stars: { value: num(gh?.stars_not_scored), date: captured, source: api } as Reading,
    dependents,
  };
}
export type Measured = ReturnType<typeof measureFromArchive>;

const published = new Set(comparisonPairs.map(c => c.path));
const compareLink = (a: string, b: string) => { const p = pairPath(a, b); return published.has(p) ? p : null; };

const activity = (m: Measured) => {
  const when = m.captured === m.snapshot ? `in the weekly snapshot captured on ${m.captured}` : `in the weekly snapshot labelled ${m.snapshot} and captured on ${m.captured ?? 'an unrecorded day'}`;
  const base = `${m.name} recorded ${fmt(m.commits.value)} commits per week (12-week average) and ${fmt(m.stars.value)} stars ${when}.`;
  return m.dependents ? `${base} deps.dev counted ${fmt(m.dependents.value)} direct dependents of ${m.name} in its partition of ${m.dependents.date}.` : base;
};

/** A page the weekly data no longer supports: no page, no sitemap entry, no card link. */
export type ExcludedPage = { excluded: true; id: string; query: string; reasons: string[]; dropped: Dropped[] };

export function buildAlternativesPage(page: AlternativesPage, resolve: Resolver = resolveFromArchive, measure: (id: string) => Measured = measureFromArchive) {
  const admission = admitPage(page, resolve);
  if (!admission.admitted) return { excluded: true, id: page.source.id, query: page.query, reasons: admission.reasons, dropped: admission.dropped } as ExcludedPage;
  const admitted = admission.page;
  const source = { claim: admitted.source, ...measure(admitted.source.id) };
  const items = admitted.replacements.map((claim: ReplacementClaim) => ({
    ...measure(claim.id), claim, reason: claim.reason, compare: compareLink(admitted.source.id, claim.id),
    origin: publicSource(claim.source, ownerTypes),
  }));
  const groups = groupReplacements(admitted.reasons, items);
  const n = items.length, k = groups.length;
  const oneGroup = k === 1 && groups[0].reason.key === SAME_JOB;
  const answerLead = oneGroup
    ? `${n} systems tracked by Evidaxis can replace ${source.name} for ${admitted.task}.`
    : `${n} systems tracked by Evidaxis can replace ${source.name} for ${admitted.task}, in ${k} ${k === 1 ? 'group' : 'groups'} by reason to switch.`;
  const full = items.every(i => i.claim.replaces && i.claim.portability);
  const answerRest = [
    activity(source),
    full
      ? `Each replacement lists what it takes over, how it is used, its licence, what carries over and its latest weekly measurements from the same archive.`
      : `Each replacement lists its purpose, how it is used, its licence and its latest weekly measurements from the same archive.`,
  ].join(' ');
  const answer = `${answerLead} ${answerRest}`;
  assertNeutralText(answer, `answer ${admitted.query}`);
  const origin = publicSource(admitted.source.source, ownerTypes);
  const sourceUrl = (s: { url: string | null; label: string }) => s.url ?? s.label;
  const row = (m: Measured, role: string, group: string, licence: string, compare: string, src: string, checked: string): CsvRow => ({
    role, group, id: m.id, name: m.name, repository: m.repoLabel, licence, snapshot: m.snapshot,
    commits_per_week: m.commits.value, commits_date: m.commits.date ?? '', stars: m.stars.value, stars_date: m.stars.date ?? '',
    direct_dependents: m.dependents?.value ?? null, dependents_partition: m.dependents?.date ?? '',
    card: `https://evidaxis.org${m.card}`, compare, purpose_source: src, checked,
  });
  const rows: CsvRow[] = [
    row(source, 'source', '', admitted.source.licence.text, '', sourceUrl(origin), admitted.source.checked),
    ...groups.flatMap(g => g.items.map(i => row(i, 'replacement', g.reason.title, i.claim.licence.text,
      i.compare ? `https://evidaxis.org${i.compare}` : '', sourceUrl(i.origin), i.claim.checked))),
  ];
  // Rejected candidates and replacements dropped this week link to their cards under the public name.
  const rejected = [
    ...admitted.rejected,
    ...admission.dropped.map(d => ({ id: d.id, name: d.name, reason: 'not_measured', note: 'Listed as a replacement, but the latest snapshot holds no activity measurement for it; it returns when it is measured again.' })),
  ].flatMap(c => {
    const found = resolve(c.id);
    return found ? [{ ...c, name: found.name }] : [];
  });
  return {
    id: source.id, path: alternativesPath(source.id), query: admitted.query, evidence: admitted, source, origin, groups, items, rejected, oneGroup,
    dropped: admission.dropped, answer, answerLead, answerRest, csv: systemsCsv(rows), rows: rows.length,
  };
}

type Built = ReturnType<typeof buildAlternativesPage>;
export type AlternativesPageModel = Exclude<Built, ExcludedPage>;
const built = (evidence.pages as AlternativesPage[]).map(p => buildAlternativesPage(p));
const isExcluded = (b: Built): b is ExcludedPage => 'excluded' in b;
// Removing the names and shared wording must still leave each answer distinct. Weekly readings
// decide the numbers, so a page whose answer repeats an earlier one is excluded, never thrown.
const strip = (p: AlternativesPageModel) => [p.source.name, ...p.items.map(i => i.name)]
  .reduce((s, n) => s.split(n).join('#'), p.answer).replace(/[A-Za-z#.,;:()]+/g, ' ').replace(/\s+/g, ' ').trim();
const seenAnswers = new Set<string>();
const distinct = built.map((b): Built => {
  if (isExcluded(b)) return b;
  const key = strip(b);
  if (!seenAnswers.has(key)) { seenAnswers.add(key); return b; }
  return { excluded: true, id: b.id, query: b.query, reasons: ['its answer without names repeats another page this week'], dropped: b.dropped };
});
export const alternativesPages: AlternativesPageModel[] = distinct.filter((b): b is AlternativesPageModel => !isExcluded(b));
/** Evidence pages that the current archive does not support, with the reasons. */
export const excludedAlternatives: ExcludedPage[] = distinct.filter(isExcluded);

const publishedSources = new Set(alternativesPages.map(p => p.id));
/** Link from a card: only sources whose page is built this week. */
export const alternativesHref = (id: string): string | null => publishedSources.has(id) ? alternativesPath(id) : null;

// Two evidence pages for one source are an authoring error, independent of weekly data.
const paths = (evidence.pages as AlternativesPage[]).map(p => p.source.id);
if (new Set(paths).size !== paths.length) throw new Error('Duplicate alternatives page');
