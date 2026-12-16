import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO_ROOT } from '../src/lib/path-policy.mjs';
import { FLOOR_HANDLES, buildHandleIndex, classifyRegistry, needsNameMask, revealsPackage } from '../src/lib/personFree.mjs';

function archive(root) {
  const read = path => JSON.parse(readFileSync(join(root, path), 'utf8'));
  const optional = (path, fallback) => existsSync(join(root, path)) ? read(path) : fallback;
  const { repos } = read('etl/owner_types.json');
  const accounts = optional('etl/project_accounts.json', {}).accounts ?? {};
  const classified = classifyRegistry(repos, accounts, FLOOR_HANDLES);
  const index = buildHandleIndex(classified.handles);
  const snapshots = function* () {
    for (const date of readdirSync(join(root, 'data/snapshots')).sort()) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(date)) yield read(`data/snapshots/${date}/snapshot.json`);
    }
  };
  return { read, optional, repos, classified, index, snapshots };
}

// Keep only public coordinates. A less restrictive registry or a replay with
// fewer snapshots cannot revoke a correction already made to an older release.
function record({ snapshots }, root, path, write, masks, hidden) {
  let added = 0;
  for (const { snapshot_id, entities } of snapshots()) {
    const ids = new Set(masks[snapshot_id]);
    for (const entity of entities) {
      if (ids.has(entity.entity_id) || !hidden(entity)) continue;
      ids.add(entity.entity_id);
      added++;
    }
    if (ids.size) masks[snapshot_id] = [...ids].sort();
  }
  if (added && write) writeFileSync(join(root, path), JSON.stringify(masks, null, 2) + '\n');
  return added;
}

export function recordNameMasks(root, write) {
  const context = archive(root), { read, repos, index, classified } = context;
  const path = 'web/src/data/archive-name-masks.json';
  return record(context, root, path, write, read(path), entity => needsNameMask(entity, repos, index, classified));
}

// The daily package shown with a release is its repository's verified pin
// (data/deps_id_map.json; web/src/lib/data.ts matchesPin).
export function recordPackageMasks(root, write) {
  const context = archive(root), { optional, repos, index, classified } = context;
  const path = 'web/src/data/archive-package-masks.json';
  const pins = optional('data/deps_id_map.json', {}).pins ?? {};
  return record(context, root, path, write, optional(path, {}), entity => {
    const pin = pins[entity.github_repo];
    return !!pin && typeof pin.system === 'string' && typeof pin.package === 'string'
      && revealsPackage(pin.system, pin.package, index, classified, entity.github_repo, repos);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const write = process.argv[2] === '--write';
  const names = recordNameMasks(REPO_ROOT, write);
  const packages = recordPackageMasks(REPO_ROOT, write);
  if ((names || packages) && !write) throw new Error(`${names} unrecorded archive name masks and ${packages} unrecorded package masks. Run node web/scripts/archive-name-masks.mjs --write before publishing.`);
  console.log(`Recorded ${names} new archive name masks and ${packages} new package masks`);
}
