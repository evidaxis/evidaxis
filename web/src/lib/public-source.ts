// Evidence sources rendered through the current public projection (person-free, invariant 1).
// A repository is named by its repo_id, never by a stored path: when the owner changes, the
// link follows the registry and an old or personal path never reaches HTML or CSV.
import { publicRepoLabel, publicRepoUrl, revealsHandle, type OwnerTypes } from './person_free';
import { GH_REF } from './public-source-ref';

export type PublicSource = { url: string | null; label: string };

export function publicSource(ref: string, registry: OwnerTypes): PublicSource {
  const m = ref.match(GH_REF);
  if (m) {
    const repoId = Number(m[1]), path = m[2], rev = m[3];
    const file = path ? `, ${path} at ${rev.slice(0, 7)}` : '';
    const key = Object.keys(registry.repos).find(k => registry.repos[k].repo_id === repoId);
    const e = key ? { github_repo: key, homepage: null } : null;
    const canonical = e ? publicRepoUrl(e, registry) : null;
    if (e && canonical?.startsWith('https://github.com/')) {
      return { url: path ? `${canonical}/blob/${rev}/${path}` : canonical, label: `${publicRepoLabel(e, registry)}${file}` };
    }
    // The owner is not public: a numeric address that names no account.
    const name = e ? publicRepoLabel(e, registry) : `gh:${repoId}`;
    return {
      url: path ? `https://api.github.com/repositories/${repoId}/contents/${path}?ref=${rev}` : `https://api.github.com/repositories/${repoId}`,
      label: `${name === 'repository not shown' ? `gh:${repoId}` : name}${file}`,
    };
  }
  // Documentation sites are kept only while they name no personal account.
  if (revealsHandle(ref, registry)) return { url: null, label: 'source address withheld' };
  const u = new URL(ref);
  return { url: ref, label: `${u.host}${u.pathname.replace(/\/$/, '')}` };
}
