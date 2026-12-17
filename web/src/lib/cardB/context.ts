import { ambiguousSnapshotIds, snapshots, entityUniverse, provenanceForSnapshot, recordAvailability, observationEvidence, observationStatus, type ArchivedEntity } from '../archive';
import { assetVersion, transitionOf, releaseDate, collisionId, baselineDate } from './presentation.mjs';
import { legacyReleases } from './published.mjs';
import { TEMPLATE_VERSION, PRESENTATION_VERSION, modelCacheKey, legacyReleaseId, presentationReleaseId } from './config';
import { buildDepsMap, depsSeries, backfillSeries, ownerTypes, publicRepoLabel, publicRepoUrl, publicHomepage, publicRepoApi } from '../data';
import { measurementStateFor } from '../measurement';
import { userHandleIndex } from '../person_free';
import { presentsTemplateB } from './policy.mjs';
import { buildCardB, summarizeCohort, median, metrics, numeric, type Context, type CardBModel, type HistoryPoint } from './build';

const seriesByDate = new Map<string, Record<string, number[]>>();
const papersByDate = new Map<string, Record<string, { raw?: Record<string, { title?: string }> }>>();
const dailyByDate = new Map<string, ReturnType<typeof buildDepsMap>>();
const historyById = new Map<string, { entity: ArchivedEntity['entity']; snapshot: ArchivedEntity['snapshot'] }[]>();
const summaries = new Map<string, ReturnType<typeof summarizeCohort>>();
const cohortMembers = new Map<string, ArchivedEntity['entity'][]>();
const cohortPeers = new Map<string, ReturnType<typeof summarizeCohort>['peers']>();
const citationMedians = new Map<string, number | null>();
for (const snapshot of snapshots) for (const entity of snapshot.entities) {
  const rows = historyById.get(entity.entity_id) ?? [];
  rows.push({ entity, snapshot }); historyById.set(entity.entity_id, rows);
}
const rawSeries = (date: string) => {
  if (!seriesByDate.has(date)) {
    const provenance = provenanceForSnapshot(date);
    seriesByDate.set(date, provenance?.github_weekly_raw ?? {});
    papersByDate.set(date, provenance?.openalex_raw ?? {});
  }
  return seriesByDate.get(date)!;
};
const dailyFor = (snapshot: ArchivedEntity['snapshot']) => {
  if (!dailyByDate.has(snapshot.snapshot_date)) dailyByDate.set(snapshot.snapshot_date, buildDepsMap(snapshot));
  return dailyByDate.get(snapshot.snapshot_date)!;
};
const bannedOwners = [...userHandleIndex(ownerTypes).all];

// Main cached one niche model per snapshot_id and built it first for the
// legacy cohort CSV, which rendered the last system of each niche. For the
// July pair every such system used July 4, so each published b1 file of the
// pair compares its own reading with that niche's July 4 model. Ordered by the
// universe, not by bRecords, so the published inventory alone decides it.
let legacyNiches: Map<string, ArchivedEntity['snapshot']> | undefined;
export function legacyComparison(record: ArchivedEntity): ArchivedEntity['snapshot'] | undefined {
  if (record.snapshot.snapshot_id !== collisionId || !legacyReleases(record.entity.entity_id)?.has(collisionId)) return undefined;
  if (!legacyNiches) {
    legacyNiches = new Map();
    for (const { entity } of entityUniverse) {
      if (!legacyReleases(entity.entity_id)?.has(collisionId)) continue;
      for (const p of historyById.get(entity.entity_id) ?? []) {
        if (p.snapshot.snapshot_id === collisionId && p.snapshot.snapshot_date <= '2026-07-04') legacyNiches.set(p.entity.sub_niche, p.snapshot);
      }
    }
  }
  return legacyNiches.get(record.entity.sub_niche);
}

// `comparison` is the snapshot whose niche model the card compares against.
// Only legacy b1 files of the July pair use a snapshot other than their own.
export function contextFor(record: ArchivedEntity, comparison: ArchivedEntity['snapshot'] = record.snapshot): Context {
  const { entity: e, snapshot: snap } = record;
  const entry = ownerTypes.repos[e.github_repo];
  const hasAssignedNiche = e.cohort !== 'unassigned-v1';
  // A cohort's sorted rows, medians and 52 percentile bands are shared across
  // cards; the admission batch must not recompute them for every new system.
  // Date is required: 2026-07-03 and 2026-07-04 share one snapshot_id and must not share a cohort model.
  const key = `${comparison.snapshot_date}:${comparison.snapshot_id}:${e.cohort}`;
  if (!cohortMembers.has(key)) cohortMembers.set(key, comparison.entities.filter(p => p.cohort === e.cohort));
  const cohort = cohortMembers.get(key)!;
  if (hasAssignedNiche && !summaries.has(key)) summaries.set(key, summarizeCohort(cohort, rawSeries(comparison.snapshot_date)));
  const medianKey = `${comparison.snapshot_date}:${comparison.snapshot_id}`;
  if (!citationMedians.has(medianKey)) citationMedians.set(medianKey, median(comparison.entities
    .filter(p => p.axes_present.includes('openalex_citation_momentum')).map(p => metrics(p).citations).filter(numeric)));
  const cohortSummary = hasAssignedNiche ? summaries.get(key)! : undefined;
  if (!hasAssignedNiche && !cohortPeers.has(key)) cohortPeers.set(key, [...cohort]
    .sort((a, b) => a.name.localeCompare(b.name, 'en') || a.entity_id.localeCompare(b.entity_id))
    .map(peer => ({ id: peer.entity_id, name: peer.name, ...metrics(peer), momentum: peer.momentum, percentile: peer.percentile })));
  const history: HistoryPoint[] = (historyById.get(e.entity_id) ?? []).filter(p => p.snapshot.snapshot_date <= snap.snapshot_date)
    .map(p => ({ ...p, commits: rawSeries(p.snapshot.snapshot_date)[e.entity_id] ?? [], daily: dailyFor(p.snapshot).get(e.entity_id) ?? null }));
  return {
    state: measurementStateFor(e, snap), commits: rawSeries(snap.snapshot_date)[e.entity_id] ?? [],
    cohort, cohortCommits: rawSeries(snap.snapshot_date), history, cohortSummary, cohortPeers: cohortSummary?.peers ?? cohortPeers.get(key), registryMedian: citationMedians.get(medianKey)!,
    daily: dailyFor(snap).get(e.entity_id) ?? null, dailySeries: depsSeries(e.entity_id, snap),
    // Backfill is explicitly reconstructed, and dates later than the snapshot
    // are withheld even though the current archive may contain newer captures.
    backfill: backfillSeries(e.entity_id).filter(p => p.period <= snap.period),
    repoLabel: e.github_repo ? publicRepoLabel(e) : 'not linked', repoUrl: e.github_repo ? publicRepoUrl(e) : null,
    repoApi: entry ? publicRepoApi(e) : null,
    homepage: e.github_repo ? publicHomepage(e) : null, bannedOwners,
    paperWorks: e.openalex_work_ids.map(id => ({ id, title: papersByDate.get(snap.snapshot_date)?.[e.entity_id]?.raw?.[id]?.title?.replace(/\u2014/g, '-') ?? null })),
  };
}

const models = new Map<string, CardBModel>();
export function cardBFor(record: ArchivedEntity, version: 'b1' | 'b2' = versionFor(record) ?? TEMPLATE_VERSION): CardBModel {
  const id = record.entity.entity_id;
  const date = record.snapshot.snapshot_date;
  const key = modelCacheKey(id, date, record.snapshot.snapshot_id, version) + ':' + releaseDate(id, date);
  const comparison = version === TEMPLATE_VERSION ? legacyComparison(record) : undefined;
  if (!models.has(key)) models.set(key, buildCardB(record, contextFor(record, comparison), version));
  const model = models.get(key)!;
  const { state, latest_snapshot, last_measured } = model.availability;
  return state === record.recordStatus && latest_snapshot === record.latestSnapshot && last_measured === record.lastSeenSnapshot
    ? model : { ...model, availability: recordAvailability(record) };
}
let baselineEvidence: ReturnType<typeof observationEvidence>;
export function baselineAvailability(id: string) {
  const prior = historyById.get(id)?.findLast(p => p.snapshot.snapshot_date <= baselineDate);
  if (!prior) throw new Error(`No baseline observation for ${id}`);
  const lastSeenSnapshot = prior.snapshot.snapshot_date;
  baselineEvidence ??= observationEvidence(baselineDate);
  return recordAvailability({ recordStatus: observationStatus(prior.entity, lastSeenSnapshot, baselineDate, baselineEvidence),
    latestSnapshot: baselineDate, lastSeenSnapshot });
}
function versionFor({ entity, snapshot }: ArchivedEntity, ambiguous = ambiguousSnapshotIds()) {
  const start = transitionOf(entity.entity_id);
  if (start && snapshot.snapshot_date < start
    && historyById.get(entity.entity_id)?.findLast(p => p.snapshot.snapshot_date <= start)?.snapshot.snapshot_date === snapshot.snapshot_date) {
    return PRESENTATION_VERSION;
  }
  return assetVersion(entity.entity_id, snapshot.snapshot_date, snapshot.snapshot_id, ambiguous);
}
export const bRecords = entityUniverse.filter(r => presentsTemplateB(r.entity.entity_id));

// Versioned download and image URLs remain addressable after the next release.
export function assetRecords(): ArchivedEntity[] {
  return bRecords.flatMap(record => (historyById.get(record.entity.entity_id) ?? []).map(p => ({
    ...record, ...p,
  })));
}

export function datedAssetRecords(): ArchivedEntity[] {
  const ambiguous = ambiguousSnapshotIds();
  return assetRecords().filter(record => versionFor(record, ambiguous) === PRESENTATION_VERSION);
}

// Main rendered the last system in each niche for the cohort CSV first.
// For the July collision those systems used July 4, the others their first
// observation. Keep each legacy address once, alongside both dated releases.
export function assetReleases() {
  const ambiguous = ambiguousSnapshotIds();
  const legacy = new Map<string, ArchivedEntity>();
  const representatives = new Map<string, ArchivedEntity>();
  const dated = [];
  for (const record of assetRecords()) {
    const { entity_id: id, sub_niche } = record.entity;
    const { snapshot_id: sid, snapshot_date: date } = record.snapshot;
    if (date <= baselineDate && legacyReleases(id)?.has(sid)) {
      const key = id + ':' + sid;
      if (!legacy.has(key)) legacy.set(key, record);
      if (sid === collisionId && date <= '2026-07-04') representatives.set(sub_niche, record);
    }
    if (versionFor(record, ambiguous) === PRESENTATION_VERSION) {
      dated.push({ record, version: PRESENTATION_VERSION, release: presentationReleaseId(date, sid, id) } as const);
    }
  }
  for (const record of representatives.values()) legacy.set(record.entity.entity_id + ':' + collisionId, record);
  const original = [...legacy.values()].map(record => ({
    record, version: TEMPLATE_VERSION, release: legacyReleaseId(record.snapshot.snapshot_id),
  } as const));
  return [...original, ...dated];
}
