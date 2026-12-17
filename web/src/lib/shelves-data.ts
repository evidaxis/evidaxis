import { readFileSync, readdirSync } from 'node:fs';
import { dataPath, etlPath } from './data-path';
import { entityUniverse } from './data';
import { buildShelves, type ShelfSystem } from './shelves';
import { captureDate } from './compare';
import { personalOwnerHandles } from './personFree.mjs';
import { csv } from './cardB/exports';

function json(path: string, fallback: any): any { try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return fallback; } }
function latestFile(dir: string, file: string): string | null {
  try { for (const date of readdirSync(dataPath(dir)).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x)).sort().reverse()) { const path = dataPath(dir, date, file); try { readFileSync(path); return path; } catch {} } } catch {}
  return null;
}
const registry = json(etlPath('owner_types.json'), {}).repos ?? {};
const idMap = json(etlPath('id_map.json'), {});
// Owner classification comes only from the shared person-free module.
const users = new Set<string>(personalOwnerHandles(registry).map(h => String(h).toLowerCase()));
const owners = new Map<string, { owner: string; type: string }>();
const ids = new Map<string, string>();
for (const [path, value] of Object.entries(registry) as [string, any][]) {
  if (!value || typeof value !== 'object') continue;
  const owner = String(value.full_name ?? path).split('/')[0];
  if (value.repo_id != null) owners.set(`gh:${value.repo_id}`, { owner, type: users.has(owner.toLowerCase()) || users.has(path.split('/')[0].toLowerCase()) ? 'User' : 'Organization' });
  if (idMap[path] && value.repo_id != null) ids.set(`gh:${value.repo_id}`, idMap[path]);
}
const vocabPath = latestFile('topic-vocabulary', 'vocabulary.json');
const factsPath = latestFile('repository-facts', 'facts.jsonl');
const vocabulary = vocabPath ? json(vocabPath, []) : [];
const facts: any[] = [];
if (factsPath) for (const line of readFileSync(factsPath, 'utf8').split('\n')) { try { if (line.trim()) { const fact = JSON.parse(line); if (fact && typeof fact === 'object' && typeof fact.repo_id === 'string') facts.push(fact); } } catch {} }
const records = new Map(entityUniverse.map(r => [r.entity.entity_id, r]));
for (const r of entityUniverse) {
  const entry = registry[r.entity.github_repo];
  if (entry?.repo_id != null && !ids.has(`gh:${entry.repo_id}`)) ids.set(`gh:${entry.repo_id}`, r.entity.entity_id);
}
const factByRepo = new Map(facts.map(f => [f.repo_id, f]));
const systems: ShelfSystem[] = [];
for (const [repoId, id] of ids) {
  const record = records.get(id);
  if (!record) continue;
  const owner = owners.get(repoId), fact = factByRepo.get(repoId);
  const value = record.entity.axes?.github_commit_velocity?.recent_weekly_commits;
  systems.push({ id, repoId, topics: Array.isArray(fact?.census?.topics) ? fact.census.topics : [], owner: owner?.owner ?? null, ownerType: owner?.type ?? null, commits: typeof value === 'number' && Number.isFinite(value) ? value : null });
}
export const shelves = buildShelves(systems, Array.isArray(vocabulary) ? vocabulary : [], [...users]);
const links = new Map<string, { topics: typeof shelves.topics; org?: (typeof shelves.orgs)[number] }>();
for (const kind of ['topics', 'orgs'] as const) for (const shelf of shelves[kind]) for (const system of shelf.systems) {
  if (!links.has(system.id)) links.set(system.id, { topics: [] });
  const entry = links.get(system.id)!;
  if (kind === 'topics' && entry.topics.length < 5) entry.topics.push(shelf);
  if (kind === 'orgs' && !entry.org) entry.org = shelf;
}
export const linksFor = (id: string) => links.get(id) ?? { topics: [], org: undefined };
export function shelfRows(systems: ShelfSystem[]) {
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : null;
  return systems.flatMap(s => {
    const record = records.get(s.id);
    if (!record) return [];
    const e = record.entity, gh = e.axes?.github_commit_velocity, dd = e.axes?.deps_direct_dependents_momentum;
    const source = `https://evidaxis.org/snapshots/${record.snapshot.snapshot_date}/snapshot.json`;
    const date = captureDate(record.snapshot);
    return [{ id: s.id, name: e.name, card: `/e/${s.id}/`,
      commits: { value: num(gh?.recent_weekly_commits), date, source },
      stars: { value: num(gh?.stars_not_scored), date, source },
      dependents: dd && dd.status !== 'out_of_panel' && num(dd.latest) !== null && dd.as_of_partition ? { value: num(dd.latest), date: dd.as_of_partition, source } : null }];
  });
}
export function shelfCsv(systems: ShelfSystem[]) {
  return csv([['entity_id', 'name', 'commits_per_week', 'commits_date', 'stars', 'stars_date', 'direct_dependents', 'dependents_source', 'dependents_partition', 'card'], ...shelfRows(systems).map(s => [s.id, s.name, s.commits.value, s.commits.date, s.stars.value, s.stars.date, s.dependents?.value, s.dependents?.source, s.dependents?.date, `https://evidaxis.org${s.card}`])]);
}
