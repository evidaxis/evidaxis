/**
 * Build-time data layer. Reads the canonical snapshot the collector wrote (git = truth);
 * the site is a pure derived view of these files. No DB, no runtime fetch.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { REPO_ROOT, dataPath, etlPath } from './data-path';
import { applyProjectAccounts } from './personFree.mjs';
import { methodologyEntry } from './methodology';
export { methodologyAxes } from './methodology';
import {
  archiveEntityById, entityUniverse, latest, manifestForSnapshot,
  snapshotByDate, snapshots,
} from './archive';
import {
  publicEntity as projectPublicEntity,
  publicHomepage as projectPublicHomepage,
  publicOwnerType as projectPublicOwnerType,
  publicRepoLabel as projectPublicRepoLabel,
  publicPackageLabel as projectPublicPackageLabel,
  publicRepoUrl as projectPublicRepoUrl,
  publicRepoApi as projectPublicRepoApi,
  publicSnapshot as projectPublicSnapshot,
  type OwnerTypes,
} from './person_free';

export { archiveEntityById, entityUniverse, latest, manifestForSnapshot, snapshotByDate, snapshots };

const ROOT = REPO_ROOT;
const sourcePath = (rel: string) => rel.startsWith('data/') ? dataPath(rel.slice(5))
  : rel.startsWith('etl/') ? etlPath(rel.slice(4)) : ROOT + rel;

function readJson(rel: string): any {
  return JSON.parse(readFileSync(sourcePath(rel), 'utf8'));
}

// JSONL reader (one JSON object per non-blank line). Tolerant of a missing file:
// coverage of side-signals like deps.dev is partial, so absence is normal, not an error.
function readJsonl(rel: string): any[] {
  const path = sourcePath(rel);
  let txt: string;
  try {
    txt = readFileSync(path, 'utf8');
  } catch {
    return [];
  }
  const out: any[] = [];
  for (const line of txt.split('\n')) {
    const s = line.trim();
    if (s) out.push(JSON.parse(s));
  }
  return out;
}

export type AxisGithub = {
  slope: number | null; cohort_z: number | null;
  recent_weekly_commits: number | null; stars_not_scored: number | null;
};
export type AxisOpenAlex = {
  status: 'present' | 'insufficient' | 'absent';
  slope: number | null; cohort_z: number | null;
  total_citations: number; by_year: Record<string, number> | null; proxy: string | null;
};
export type Entity = {
  entity_id: string; name: string; slug: string; entity_type: string;
  homepage: string | null; github_repo: string; openalex_work_ids: string[];
  industry: string; sub_niche: string; cohort: string;
  axes: { github_commit_velocity: AxisGithub; openalex_citation_momentum: AxisOpenAlex; deps_direct_dependents_momentum?: AxisDependents };
  momentum: number | null; percentile: number | null; confidence: string;
  axes_present: string[]; convergent_axes: string[]; rising: boolean;
  status: 'rising' | 'watch' | 'tracked' | 'single-axis' | 'calibration';
  incumbent: boolean; note: string | null;
};
export type AxisDependents = {
  status: 'scored' | 'below_floor' | 'held' | 'stale' | 'out_of_panel';
  slope: number | null; theil_sen: number | null; cohort_z: number | null;
  latest: number | null; points: number | null; points_reconstructable: number | null;
  as_of_partition: string | null; unstable: boolean | null; rising_vote: boolean;
};
export type Snapshot = {
  schema_version: string; snapshot_date: string; period: string; captured_at: string;
  methodology_version: string; snapshot_id: string; fetcher_version: string; license: string;
  domain: { slug: string; label: string };
  axes: Record<string, string>; gate: string;
  axis3_cutoff?: string | null;
  diagnostics?: { axis_correlations: Record<string, { axes: string[]; r: number | null; pairs: number; per_cohort: Record<string, { r: number | null; pairs: number }> }> };
  cohorts: Record<string, { label: string; industry: string; sub_niche: string }>;
  entities: Entity[];
  // D4 status enum. Legacy frozen snapshots fold single-axis into `tracked`
  // (see collectors/counts_check.py); pure Counter(status) is the post-step contract.
  counts: {
    entities: number; rising: number; watch: number; tracked: number;
    calibration: number; axis2_present: number; 'single-axis'?: number;
  };
};

/**
 * Normalize ISO-8601 timestamps for lexicographic comparison.
 * Accepts both `...Z` and `...+00:00` forms used across the archive.
 */
export function normalizeTs(ts: string): string {
  return String(ts).replace(/\+00:00$/, 'Z');
}

/**
 * Point-in-time honesty (F9): an observation is visible on a snapshot only when
 * its capture timestamp is at or before that snapshot's `captured_at`.
 * Missing `captured_at` is treated as unusable (never leaks into a render).
 */
export function isCapturedAsOf(capturedAt: unknown, cutoff: string): boolean {
  if (typeof capturedAt !== 'string' || !capturedAt) return false;
  // Numeric epoch compare (review 2026-07-10): lexicographic ISO compare breaks when
  // one side carries milliseconds ('.123Z' < 'Z' lexicographically). Unparseable -> never leaks.
  const a = Date.parse(normalizeTs(capturedAt));
  const b = Date.parse(normalizeTs(cutoff));
  if (Number.isNaN(a) || Number.isNaN(b)) return false;
  return a <= b;
}

/**
 * Rising-axis z floor from methodology version (m1: z>=0; m2+: z>=1).
 * Chart washes/labels must use this, not a hard-coded median (z=0).
 */
export function risingZFloor(methodologyVersion: string): number {
  methodologyEntry(methodologyVersion);
  return methodologyVersion === 'm1' ? 0 : 1;
}

export const SNAP_DATE: string = latest.snapshot_date;
export const snapshot: Snapshot = latest;
export const provenance = readJson(`data/snapshots/${SNAP_DATE}/provenance.json`);
export const manifest = readJson(`data/snapshots/${SNAP_DATE}/manifest.json`);
export const taxonomy = readJson('taxonomy/nodes.json');

function projectAccountMap(): Record<string, unknown> {
  const rel = 'etl/project_accounts.json';
  if (!existsSync(sourcePath(rel))) return {};
  const accounts = readJson(rel)?.accounts;
  if (!accounts || typeof accounts !== 'object' || Array.isArray(accounts)) return {};
  return accounts;
}

export const ownerTypes = readJson('etl/owner_types.json') as OwnerTypes;
ownerTypes.projectAccounts = projectAccountMap();
applyProjectAccounts(ownerTypes.repos, ownerTypes.projectAccounts);
export const publicRepoLabel = (e: Entity) => projectPublicRepoLabel(e, ownerTypes);
// Pages label a package of one system: its own owner decides privacy, so a call
// without the entity fails the build rather than publishing a short login.
export const publicPackageLabel = (e: Pick<Entity, 'github_repo'>, system: string, pkg: string) => {
  if (typeof e?.github_repo !== 'string') throw new Error('publicPackageLabel needs the entity whose package it labels');
  return projectPublicPackageLabel(system, pkg, ownerTypes, e.github_repo);
};
export const publicOwnerType = (e: Entity) => projectPublicOwnerType(e, ownerTypes);
export const publicRepoUrl = (e: Entity) => projectPublicRepoUrl(e, ownerTypes);
export const publicRepoApi = (e: Entity) => projectPublicRepoApi(e, ownerTypes);
export const publicHomepage = (e: Entity) => projectPublicHomepage(e, ownerTypes);
export const publicEntity = (e: Entity) => projectPublicEntity(e, ownerTypes);
export const publicSnapshot = (s: Snapshot) => projectPublicSnapshot(s, ownerTypes);

export const entities = snapshot.entities;
export const entityById = (id: string) => entities.find((e) => e.entity_id === id);

export function commitSeries(id: string): number[] {
  return provenance.github_weekly_raw?.[id] ?? [];
}
export function citationSeries(e: Entity): { year: number; n: number }[] {
  const by = e.axes.openalex_citation_momentum.by_year;
  if (!by) return [];
  return Object.entries(by).map(([y, n]) => ({ year: +y, n: n as number })).sort((a, b) => a.year - b.year);
}

// Em-dash (U+2014) is the brand's #1 "AI-written" tell; strip it from any label
// surfaced from the raw data (the published dataset keeps its value untouched).
export const cleanLabel = (s: string) => s.replace(/\s*\u2014\s*/g, ', ');

export const industries = () => {
  const map = new Map<string, { slug: string; label: string; subniches: Map<string, { slug: string; label: string; cohortKey: string }> }>();
  for (const [ck, c] of Object.entries(snapshot.cohorts)) {
    if (!map.has(c.industry)) {
      const node = taxonomy.nodes.find((n: any) => n.level === 'field' && n.slug === c.industry);
      map.set(c.industry, { slug: c.industry, label: cleanLabel(node?.name ?? c.industry), subniches: new Map() });
    }
    map.get(c.industry)!.subniches.set(c.sub_niche, { slug: c.sub_niche, label: cleanLabel(c.label), cohortKey: ck });
  }
  return map;
};

// D1 de-ranking (2026-07-10): cohort listings are alphabetical  -  the reader sorts.
export const entitiesInCohort = (cohortKey: string) =>
  entities.filter((e) => e.cohort === cohortKey)
    .sort((a, b) => a.name.localeCompare(b.name));

export const AXIS_LABEL: Record<string, string> = {
  github_commit_velocity: 'Development velocity',
  openalex_citation_momentum: 'Citation momentum',
  deps_direct_dependents_momentum: 'Direct-dependents momentum (deps.dev)',
};

export const fmtZ = (z: number | null) => (z == null ? 'no axis' : (z >= 0 ? '+' : '') + z.toFixed(2));
export const fmtSlope = (s: number | null) => (s == null ? 'n/a' : (s >= 0 ? '+' : '') + s.toFixed(3));

// The daily REST count remains unscored. m3 uses a separate weekly package-union
// series, with its own floors and custody, for direct-dependents momentum.
export type DepsSignal = {
  value: number; direct: number; indirect: number; system: string; package: string;
  period?: string; captured_at?: string;
};

const toDepsSignal = (s: any, row: any): DepsSignal | null =>
  s && typeof s.value === 'number'
    ? { value: s.value, direct: s.direct ?? 0, indirect: s.indirect ?? 0, system: s.source_system ?? '', package: s.package ?? '',
      period: row.period, captured_at: row.captured_at }
    : null;

// Verified package-identity pins (data/deps_id_map.json): a captured deps row is
// surfaced ONLY when its (system, package) matches the linkage-verified pin for
// that entity's repo. Day-1/2 captures matched by NAME alone and 21/81 were
// squats/strangers (see data/observations/ERRATA.md); unverified rows stay in
// the raw files as history but never reach the site.
const depsPins: Record<string, { system: string; package: string }> = (() => {
  try {
    return readJson('data/deps_id_map.json').pins ?? {};
  } catch {
    return {};
  }
})();
const pinByEntity = new Map<string, { system: string; package: string }>();
// A skipped observation must not discard an older, identity-pinned daily reading.
for (const { entity: e } of entityUniverse) {
  const pin = depsPins[e.github_repo];
  if (pin) pinByEntity.set(e.entity_id, pin);
}
const matchesPin = (r: any): boolean => {
  const pin = pinByEntity.get(r?.entity_id);
  const s = r?.signals?.deps_dev_dependents;
  return !!pin && !!s && s.source_system === pin.system && s.package === pin.package;
};

/**
 * Build the adoption (deps.dev) map for a given snapshot, never leaking
 * observations captured after that snapshot's point-in-time (`captured_at`).
 * Pure over rows when provided (tests); otherwise reads the archive files.
 */
export function buildDepsMap(
  snap: Snapshot,
  entityList: Entity[] = snap.entities,
  opts?: {
    dayRows?: any[];
    historyByEntity?: Map<string, any[]>;
    /** Override pin check (tests); default is identity-verified pin match. */
    pinOk?: (r: any) => boolean;
  },
): Map<string, DepsSignal> {
  const cutoff = snap.captured_at;
  const pinOk = opts?.pinOk ?? matchesPin;
  const m = new Map<string, DepsSignal>();
  const dayRows = opts?.dayRows
    ?? readJsonl(`data/observations/${snap.snapshot_date}/deps.jsonl`);
  // Primary: the deps capture aligned to this snapshot's date folder.
  for (const r of dayRows) {
    if (r?.coverage !== 'matched' || r?.status === 'retracted' || !pinOk(r)) continue;
    if (!isCapturedAsOf(r?.captured_at, cutoff)) continue;
    const sig = toDepsSignal(r?.signals?.deps_dev_dependents, r);
    if (sig) m.set(r.entity_id, sig);
  }
  // Fallback: deps are captured daily into per-day folders, so a future weekly
  // snapshot date may lack a same-day file. For any entity not covered above,
  // take its latest capture from the per-entity history that is still
  // point-in-time for this snapshot (never a later observation).
  for (const e of entityList) {
    if (m.has(e.entity_id)) continue;
    const rows = (opts?.historyByEntity?.get(e.entity_id)
      ?? readJsonl(`data/observations/history/${e.entity_id}.deps.jsonl`))
      .filter((r: any) =>
        r?.coverage === 'matched'
        && r?.status !== 'retracted'
        && r?.period
        && pinOk(r)
        && isCapturedAsOf(r?.captured_at, cutoff))
      .sort((a: any, b: any) => {
        const pc = String(a.period).localeCompare(String(b.period));
        if (pc !== 0) return pc;
        return normalizeTs(String(a.captured_at ?? '')).localeCompare(normalizeTs(String(b.captured_at ?? '')));
      });
    const sig = rows.length ? toDepsSignal(rows[rows.length - 1]?.signals?.deps_dev_dependents, rows[rows.length - 1]) : null;
    if (sig) m.set(e.entity_id, sig);
  }
  return m;
}

export const deps: Map<string, DepsSignal> = buildDepsMap(snapshot, entities);

// Latest archive-wide Merkle integrity root (collectors/merkle_root.py). A compact
// witness that the whole data/ archive existed as-is at that date. null before the
// first anchor. See METHODOLOGY-VERSIONING.md sibling contract on integrity.
export function latestArchiveRoot(): { date: string; root: string; n_files: number } | null {
  try {
    const files = readdirSync(dataPath('integrity'))
      .filter((f) => /^archive-root-.*\.json$/.test(f)).sort();
    if (!files.length) return null;
    const j = readJson('data/integrity/' + files[files.length - 1]);
    return { date: j.date, root: j.root, n_files: j.n_files };
  } catch {
    return null;
  }
}

// RECONSTRUCTED (not point-in-time captured) weekly commit-velocity history for a
// system, from data/observations/backfill/. Labeled reconstructed everywhere it is
// shown (collectors/shadow_backfill.py writes reconstructable:true). Never mixed with
// the captured Type-2 signals. Missing file -> [].
export function backfillSeries(id: string): { period: string; value: number }[] {
  return readJsonl(`data/observations/backfill/${id}.backfill.jsonl`)
    .filter((r) => r?.reconstructable === true && r?.signal === 'github_commit_velocity_weekly' && r?.period)
    .map((r) => ({ period: r.period, value: Number(r.value) || 0 }))
    .sort((a, b) => a.period.localeCompare(b.period));
}

/**
 * Point-in-time dependents series for a system (one value per period).
 * History files accumulate; each row is gated by `captured_at <= snap.captured_at`
 * so a historical snapshot page never plots later observations (F9).
 * Defaults to the site's latest snapshot when `snap` is omitted.
 * Missing file / all future rows -> [].
 */
export function depsSeriesFromRows(
  rows: any[],
  cutoff: string,
  pinOk: (r: any) => boolean = () => true,
): { period: string; value: number }[] {
  const byPeriod = new Map<string, { value: number; captured_at: string }>();
  for (const r of rows) {
    if (r?.status === 'retracted' || !pinOk(r)) continue;
    if (!isCapturedAsOf(r?.captured_at, cutoff)) continue;
    const v = r?.signals?.deps_dev_dependents?.value;
    if (typeof v !== 'number' || !r.period) continue;
    const ca = normalizeTs(String(r.captured_at));
    const prev = byPeriod.get(r.period);
    // last capture per period (still as-of cutoff) wins
    if (!prev || ca >= prev.captured_at) byPeriod.set(r.period, { value: v, captured_at: ca });
  }
  return [...byPeriod.entries()]
    .map(([period, { value }]) => ({ period, value }))
    .sort((a, b) => a.period.localeCompare(b.period));
}

export function depsSeries(id: string, snap: Snapshot = snapshot): { period: string; value: number }[] {
  return depsSeriesFromRows(
    readJsonl(`data/observations/history/${id}.deps.jsonl`),
    snap.captured_at,
    matchesPin,
  );
}
