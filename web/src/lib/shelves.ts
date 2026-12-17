import { FORBIDDEN_ENTITY_LEXICON, FORBIDDEN_ENTITY_PAGE_WIDE } from '../../scripts/entity-lexicon.mjs';

// Topic and owner words that the site's lexicon keeps away from system names (e.g. 'calibration').
const reservedWord = (word: string) => [...FORBIDDEN_ENTITY_LEXICON, ...FORBIDDEN_ENTITY_PAGE_WIDE]
  .some((re: RegExp) => new RegExp(re.source, re.flags.replace('g', '')).test(word.replace(/-/g, ' ')) || new RegExp(re.source, re.flags.replace('g', '')).test(word));
export type ShelfSystem = { id: string; repoId: string; topics: string[]; owner: string | null; ownerType: string | null; commits: number | null };
export type Shelf = { id: string; systems: ShelfSystem[] };

// The index and routes use the same admitted collections, so excluded names cannot enter the sitemap.
export function buildShelves(systems: ShelfSystem[], vocabulary: string[], userOwners: string[]) {
  const users = new Set(userOwners.map(x => x.toLowerCase()));
  const allowed = new Set(vocabulary.filter(t => typeof t === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(t) && !users.has(t.toLowerCase()) && !/\b(dead|abandoned|dormant|stale|unmaintained|declining|suspended)\b/i.test(t) && !reservedWord(t)));
  const topics = new Map<string, Map<string, ShelfSystem>>(), orgs = new Map<string, Map<string, ShelfSystem>>();
  const add = (map: Map<string, Map<string, ShelfSystem>>, key: string, system: ShelfSystem) => {
    if (!map.has(key)) map.set(key, new Map());
    map.get(key)!.set(system.id, system);
  };
  for (const s of systems) {
    for (const topic of s.topics ?? []) if (allowed.has(topic)) add(topics, topic, s);
    const owner = s.owner?.toLowerCase();
    if (s.ownerType === 'Organization' && owner && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(owner) && !/\b(dead|abandoned|dormant|stale|unmaintained|declining|suspended)\b/i.test(owner) && !reservedWord(owner)) add(orgs, owner, s);
  }
  const admitted = (map: Map<string, Map<string, ShelfSystem>>, minimum: number): Shelf[] => [...map].filter(([, rows]) => rows.size >= minimum).map(([id, rows]) => ({ id, systems: [...rows.values()].sort((a, b) => (b.commits ?? -Infinity) - (a.commits ?? -Infinity) || a.id.localeCompare(b.id)) })).sort ( (a, b) => a.id.localeCompare(b.id));
  return { topics: admitted(topics, 5), orgs: admitted(orgs, 3) };
}
