import { FLOOR_HANDLES, buildHandleIndex, classifyRegistry, validOwnerEntry, privacyDiagnostic, revealsHandleText, dependencyHandleHits, lenientDecoded, staleSlugHits, revealsIdentity, needsNameMask, neutralName, privateIdentities, redactIdentityText, publishesCanonicalPath, personalOwners, redactOwnPackages, ownerComponentHits } from './personFree.mjs';
export type OwnerType = 'Organization' | 'User';

export type OwnerEntry = {
  owner_type: OwnerType;
  repo_id: number;
  full_name: string;
};

export type OwnerTypes = {
  schema_version: 'owner_types_1';
  repos: Record<string, OwnerEntry>;
  // Run-local input: former project owners may have no current registry row.
  projectAccounts?: Record<string, unknown>;
};

type RepositoryEntity = {
  github_repo: string;
  homepage?: string | null;
  [key: string]: unknown;
};

function entryFor(e: RepositoryEntity, registry: OwnerTypes): OwnerEntry {
  const entry = registry?.repos?.[e.github_repo];
  if (!validOwnerEntry(entry)) {
    throw new Error(privacyDiagnostic('registry', 'classification', e.github_repo));
  }
  return entry;
}

function isGithubUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.hostname.toLowerCase().replace(/^www\./, '') === 'github.com';
  } catch {
    return false;
  }
}

const CLASSIFICATIONS = new WeakMap<OwnerTypes, ReturnType<typeof classifyRegistry>>();
export function registryClassification(registry: OwnerTypes) {
  let classified = CLASSIFICATIONS.get(registry);
  if (!classified) {
    classified = classifyRegistry(registry.repos, registry.projectAccounts ?? {}, FLOOR_HANDLES);
    CLASSIFICATIONS.set(registry, classified);
  }
  return classified;
}
const HANDLE_INDEXES = new WeakMap<OwnerTypes, ReturnType<typeof buildHandleIndex>>();
export function userHandleIndex(registry: OwnerTypes) {
  let index = HANDLE_INDEXES.get(registry);
  if (!index) {
    index = buildHandleIndex(registryClassification(registry).handles);
    HANDLE_INDEXES.set(registry, index);
  }
  return index;
}
export const revealsHandle = (text: string | null | undefined, registry: OwnerTypes) => {
  if (!text) return false;
  const c = registryClassification(registry);
  return revealsHandleText(text, userHandleIndex(registry))
    || staleSlugHits(lenientDecoded(text).toLowerCase(), c.stalePaths, c.canonicalPaths).length > 0;
};

function isPublicRepo(e: RepositoryEntity, registry: OwnerTypes) {
  return registryClassification(registry).publicRepos.has(e.github_repo);
}

// The organization path and its GitHub URL are published only when neither the
// path nor its repository name reveals a personal owner (publishesCanonicalPath).
function publishesCanonical(e: RepositoryEntity, registry: OwnerTypes) {
  entryFor(e, registry);
  return publishesCanonicalPath(e.github_repo, registry.repos, userHandleIndex(registry), registryClassification(registry));
}

export { neutralName };
export function maskName(e: { name?: unknown; slug?: unknown; github_repo?: string }, registry: OwnerTypes): boolean {
  return needsNameMask(e, registry.repos, userHandleIndex(registry), registryClassification(registry));
}

export function publicName(e: { name: string; entity_id: string; github_repo?: string }, registry: OwnerTypes): string {
  return maskName(e, registry) ? neutralName(e.entity_id) : e.name;
}

// One projection for every surface: a private compound identity is neutral in
// name and slug, and its repeats in free text are withheld. `recorded` is an
// archived correction that a later registry cannot revoke.
export function maskIdentity<T extends { entity_id?: unknown; name?: unknown; slug?: unknown; github_repo?: string }>(e: T, registry: OwnerTypes, recorded = false): T {
  const index = userHandleIndex(registry), classified = registryClassification(registry);
  const masked = recorded || needsNameMask(e, registry.repos, index, classified);
  const identities = privateIdentities(e, registry.repos, index, classified, recorded);
  const owners = personalOwners(e.github_repo, registry.repos, classified);
  const out = redactOwnPackages(redactIdentityText(e, identities), owners) as T;
  if (!masked) return out;
  return { ...out, name: neutralName(String(e.entity_id)), slug: String(e.entity_id).toLowerCase() };
}

function repositoryName(e: RepositoryEntity, registry: OwnerTypes): string | null {
  const name = entryFor(e, registry).full_name.split('/')[1];
  return revealsIdentity(name, e.github_repo, registry.repos, userHandleIndex(registry), registryClassification(registry)) ? null : name;
}

export function publicRepoLabel(e: RepositoryEntity, registry: OwnerTypes): string {
  const entry = entryFor(e, registry);
  if (publishesCanonical(e, registry)) return entry.full_name;
  return repositoryName(e, registry) ?? 'repository not shown';
}

// The GitHub API address of the readings: by canonical name only when that is public.
export function publicRepoApi(e: RepositoryEntity, registry: OwnerTypes): string {
  const entry = entryFor(e, registry);
  return publishesCanonical(e, registry) ? `https://api.github.com/repos/${entry.full_name}` : `https://api.github.com/repositories/${entry.repo_id}`;
}

// Dependency labels can embed personal tokens in either published component.
function revealsDependency(text: string, registry: OwnerTypes): boolean {
  return revealsHandle(text, registry) || dependencyHandleHits(text, userHandleIndex(registry)).length > 0;
}

// With the entity's repository, a component equal to its own personal owner hides
// the label too, whatever the login's length (dependent-readings.ts uses the same rule).
export function publicPackageLabel(system: string, pkg: string, registry: OwnerTypes, githubRepo?: string): string {
  const owners = githubRepo ? personalOwners(githubRepo, registry.repos, registryClassification(registry)) : [];
  return revealsDependency(system, registry) || revealsDependency(pkg, registry)
    || ownerComponentHits(system, owners).length > 0 || ownerComponentHits(pkg, owners).length > 0
    ? 'package not shown' : `${system}/${pkg}`;
}

export function publicOwnerType(e: RepositoryEntity, registry: OwnerTypes): OwnerType {
  entryFor(e, registry);
  return isPublicRepo(e, registry) ? 'Organization' : 'User';
}

export function publicRepoUrl(e: RepositoryEntity, registry: OwnerTypes): string | null {
  const entry = entryFor(e, registry);
  return publishesCanonical(e, registry) ? `https://github.com/${entry.full_name}` : publicHomepage(e, registry);
}

export function publicHomepage(e: RepositoryEntity, registry: OwnerTypes): string | null {
  const entry = entryFor(e, registry);
  if (!e.homepage) return null;
  try { new URL(e.homepage); } catch { return null; }
  if (isPublicRepo(e, registry) && isGithubUrl(e.homepage)) {
    return publishesCanonical(e, registry) ? `https://github.com/${entry.full_name}` : null;
  }
  const decoded = lenientDecoded(e.homepage).toLowerCase();
  if (revealsHandle(e.homepage, registry)) return null;
  const index = userHandleIndex(registry);
  const owners = [e.github_repo.split('/')[0], entry.full_name.split('/')[0]].map(s => s.toLowerCase());
  // Rule f's prose exemption does not apply to the known owner's own homepage.
  if (owners.some(owner => index.all.has(owner) && decoded.includes(owner))) return null;
  if (!isPublicRepo(e, registry) && (isGithubUrl(e.homepage) || isGithubUrl(decoded))) return null;
  return e.homepage;
}

// Apply to nested text and packages too: JSON twins must be no wider than cards.
export function publicFields<T>(value: T, registry: OwnerTypes, dependency = false): T {
  if (dependency && typeof value === 'string' && revealsDependency(value, registry)) return 'package not shown' as T;
  if (Array.isArray(value)) return value.map(v => publicFields(v, registry, dependency)) as T;
  if (!value || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (typeof child === 'string' && revealsHandle(child, registry)) {
      if (key === 'note') continue;
      if (['proxy', 'description', 'summary'].includes(key)) { out[key] = null; continue; }
      if (key === 'package') { out[key] = 'package not shown'; continue; }
    }
    out[key] = publicFields(child, registry, dependency || key === 'deps');
  }
  return out as T;
}

export function publicEntity<T extends RepositoryEntity>(e: T, registry: OwnerTypes): Record<string, unknown> {
  const entry = entryFor(e, registry);
  e = maskIdentity(publicFields(e, registry), registry);
  if (publishesCanonical(e, registry)) {
    return { ...e, homepage: publicHomepage(e, registry), github_repo: entry.full_name };
  }
  const { github_repo: _internalRepo, ...rest } = e;
  return {
    ...rest,
    homepage: publicHomepage(e, registry),
    repository: {
      repo_name: repositoryName(e, registry),
      owner_type: isPublicRepo(e, registry) ? 'organization' : 'user',
      repo_ref: `gh:${entry.repo_id}`,
    },
  };
}

export function publicSnapshot<T extends { entities: RepositoryEntity[] }>(snapshot: T, registry: OwnerTypes): Record<string, unknown> {
  return { ...snapshot, entities: snapshot.entities.map((e) => publicEntity(e, registry)) };
}
