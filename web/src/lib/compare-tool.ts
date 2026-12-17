// Readings for the /compare/ tool: every archived system at its own last snapshot.
import { entityUniverse, publicEntity, type Entity } from './data';
import { archivedName } from './archive';
import { captureDate, type ComparisonSystem } from './compare';

export const TOOL_LABELS = ['Commits per week', 'Citing works', 'Direct dependents', 'Stars'];
export const TOOL_SOURCES = ['GitHub', 'OpenAlex', 'deps.dev', 'GitHub'];
export const TOOL_WINDOWS = ['trailing 12-week average', 'all years, indexed to date', 'weekly partition', 'count at capture'];

// A label carrying forbidden wording or U+2014 falls back to the entity ID.
const safeName = (name: unknown, id: string) => {
  const value = String(name ?? id);
  return /\u2014|\b(dead|abandoned|dormant|stale|unmaintained|declining|suspended)\b/i.test(value) ? id : value;
};

// Names recorded as masked in a release stay masked there (archive-name-masks.json).
// GitHub and OpenAlex readings carry the capture day; `snapshot` keeps the weekly label.
export function toolSystem(e: Entity, date: string, snapshotId?: string, captured: string | null = date): ComparisonSystem {
  const gh = e.axes?.github_commit_velocity, oa = e.axes?.openalex_citation_momentum, dd = e.axes?.deps_direct_dependents_momentum;
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : null;
  return {
    id: e.entity_id, snapshot: date, name: safeName(snapshotId ? archivedName(snapshotId, { entity_id: e.entity_id, name: String(publicEntity(e).name) }) : publicEntity(e).name, e.entity_id),
    readings: [
      { value: num(gh?.recent_weekly_commits), date: captured, window: TOOL_WINDOWS[0] },
      { value: oa && oa.status !== 'absent' && e.openalex_work_ids?.length ? num(oa.total_citations) : null, date: captured, window: TOOL_WINDOWS[1] },
      { value: dd && dd.status !== 'out_of_panel' ? num(dd.latest) : null, date: dd?.as_of_partition ?? null, window: TOOL_WINDOWS[2] },
      { value: num(gh?.stars_not_scored), date: captured, window: TOOL_WINDOWS[3] },
    ],
  };
}

export const toolSystems = (): ComparisonSystem[] => entityUniverse
  .map(({ entity, snapshot }) => toolSystem(entity, snapshot.snapshot_date, snapshot.snapshot_id, captureDate(snapshot)))
  .sort((a, b) => a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id));
