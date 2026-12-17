// Evidence sources rendered through the current public projection (person-free, invariant 1).
// A repository is named by its repo_id, never by a stored path: when the owner changes, the
// link follows the registry and an old or personal path never reaches HTML or CSV.
// Hand-written https sources on GitHub hosts (<owner>.github.io, github.com/<owner>/...,
// api.github.com/repos/<owner>/..., raw.githubusercontent.com/<owner>/...) are checked against
// the same projection: an owner that is no longer the repository's public owner is replaced by
// the repository's current public URL, or the address is withheld. Other hosts stay as written.
// Never throws: a weekly registry change must not stop the build.
import { publicRepoLabel, publicRepoUrl, registryClassification, revealsHandle, type OwnerTypes } from './person_free';
import { GH_REF } from './public-source-ref';

export type PublicSource = { url: string | null; label: string };
const WITHHELD: PublicSource = { url: null, label: 'source address withheld' };

/** Owner and first path segment of an address on a GitHub host, lower case; null elsewhere. */
export function githubOwnerOf(url: URL): { owner: string; repo: string | null } | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const parts = url.pathname.split('/').filter(Boolean).map(s => decodeURIComponent(s).toLowerCase());
  const pages = host.match(/^([a-z0-9-]+)\.github\.io$/);
  if (pages) return { owner: pages[1], repo: parts[0] ?? null };
  if (host === 'github.com' || host === 'raw.githubusercontent.com') return parts[0] ? { owner: parts[0], repo: parts[1] ?? null } : null;
  if (host === 'api.github.com' && parts[0] === 'repos' && parts[1]) return { owner: parts[1], repo: parts[2] ?? null };
  return null;
}

/** The registry row an owner/repo address names, by its stored path or its current path. */
function registryKey(registry: OwnerTypes, owner: string, repo: string): string | null {
  const path = `${owner}/${repo}`;
  return Object.keys(registry.repos).find(k => k.toLowerCase() === path)
    ?? Object.keys(registry.repos).find(k => registry.repos[k].full_name.toLowerCase() === path) ?? null;
}

function repositorySource(repoId: number, path: string | undefined, rev: string | undefined, registry: OwnerTypes): PublicSource {
  const file = path ? `, ${path} at ${rev!.slice(0, 7)}` : '';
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

/** A hand-written https address checked against the current owners of the registry. */
function addressSource(ref: string, registry: OwnerTypes): PublicSource {
  let u: URL;
  try { u = new URL(ref); } catch { return WITHHELD; }
  const named = githubOwnerOf(u);
  if (named) {
    const key = named.repo ? registryKey(registry, named.owner, named.repo) : null;
    if (key) {
      const e = { github_repo: key, homepage: null };
      const canonical = publicRepoUrl(e, registry);
      const current = canonical?.startsWith('https://github.com/') ? canonical.split('/')[3].toLowerCase() : null;
      // Renamed or moved: the repository's current public address, or nothing.
      if (current !== named.owner) return canonical ? { url: canonical, label: publicRepoLabel(e, registry) } : WITHHELD;
    } else if (!registryClassification(registry).organizations.has(named.owner)) {
      // An owner that is not a current public organization has no public address to point to.
      return WITHHELD;
    }
  }
  if (revealsHandle(ref, registry)) return WITHHELD;
  return { url: ref, label: `${u.host}${u.pathname.replace(/\/$/, '')}` };
}

export function publicSource(ref: string, registry: OwnerTypes): PublicSource {
  try {
    const m = ref.match(GH_REF);
    return m ? repositorySource(Number(m[1]), m[2], m[3], registry) : addressSource(ref, registry);
  } catch {
    return WITHHELD;
  }
}
