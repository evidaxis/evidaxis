// Person-free matching of GitHub user handles (constitution invariant 1: systems, not people).
//
// A GitHub login is letters, digits and hyphens, up to 39 characters, case-insensitive.
// A handle counts as published when it appears
//   (a) as a path or slug prefix "handle/" (repository full names, github.com URLs),
//   (b) as an @mention, or
//   (c) as a standalone word, when the handle is distinctive: 4+ characters, not only digits.
// Plain substring matching was sound at 60 user owners; at 2,319 (registry of 2026-09-26)
// handles such as "f", "av", "78" or "100" matched ordinary words and numbers in every card,
// so the guard failed every build without finding a single real handle.
// Keep known personal owners banned after a transfer or cache change. The HF
// exporter reads the same data; removal requires a deliberate, reviewed record.
import { readFileSync, readdirSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { REPO_ROOT } from './path-policy.mjs';
import floorHandles from '../data/person-free-handles.json' with { type: 'json' };
export const FLOOR_HANDLES = Object.freeze(floorHandles);

let vocabulary;
export function templateWords() {
  if (!vocabulary) {
    vocabulary = new Set();
    const walk = dir => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) walk(path);
        else if (/\.(astro|ts)$/.test(entry.name) && !entry.name.includes('.test.')) {
          for (const token of readFileSync(path, 'utf8').toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? []) vocabulary.add(token);
        }
      }
    };
    // Template source only: never derive ordinary words from the owner registry.
    // REPO_ROOT is stable for source modules and Astro's dist/chunks modules.
    walk(join(REPO_ROOT, 'web/src'));
    // Authored prose in the evidence files ("runs on NVIDIA and AMD GPUs") is template
    // text too. Identity words stay out: system names, queries, repositories and URLs,
    // so a system name that equals a personal login is still masked.
    const PROSE = new Set(['purpose', 'use', 'portability', 'role', 'replaces', 'boundary', 'function', 'reason', 'task', 'text', 'note', 'title']);
    const IDENTITY = new Set(['name', 'namesake', 'query', 'repository', 'source', 'source_name', 'source_id', 'id', 'identity_note', 'key', 'file']);
    for (const file of ['comparison-evidence.json', 'replacement-evidence.json']) {
      let doc;
      try { doc = JSON.parse(readFileSync(join(REPO_ROOT, 'web/src/data', file), 'utf8')); } catch { continue; }
      const prose = [], names = new Set();
      const visit = (node, key) => {
        if (typeof node === 'string') {
          if (IDENTITY.has(key)) for (const t of node.toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? []) names.add(t);
          else if (PROSE.has(key) && !/^https?:/i.test(node)) prose.push(node);
        } else if (Array.isArray(node)) node.forEach(item => visit(item, key));
        else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) visit(v, k);
      };
      visit(doc, '');
      for (const text of prose) for (const t of text.toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? []) if (!names.has(t)) vocabulary.add(t);
    }
  }
  return vocabulary;
}

export function buildHandleIndex(handles, templateVocabulary = templateWords()) {
  const all = new Set();
  const words = new Set();
  const contextOnly = new Set();
  for (const handle of handles) {
    const key = String(handle || '').trim().toLowerCase();
    if (!key) continue;
    all.add(key);
    // Rule f exempts distinctive template words, not exact short field values.
    if (key.length >= 4 && !/^\d+$/.test(key)) {
      (templateVocabulary.has(key) ? contextOnly : words).add(key);
    }
  }
  return { all, words, contextOnly, maxWordLength: Math.max(0, ...[...words].map(word => word.length)) };
}

const SLUG = /(?<![a-z0-9_.-])([a-z0-9][a-z0-9-]{0,38})(?=\/)/g;
const MENTION = /(?<![a-z0-9_.-])@([a-z0-9][a-z0-9-]{0,38})(?![a-z0-9-])/g;
const WORD = /(?<![a-z0-9-])[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?![a-z0-9-])/g;
const DEPENDENCY_WORD = /[a-z0-9]+(?:-+[a-z0-9]+)*/g;

// Short (under 4 characters) or all-digit handles collide with the site's own paths
// ("/e/", "/ai/", "/page/12/"); they count only in an explicit GitHub context.
const GITHUB_CONTEXT = /(?:github\.com\/|repos\/)$/;
// Explicit GitHub contexts count ANY handle, whatever its length (review 2026-10-04):
// a profile URL without a trailing slash, a Pages host, a raw-content path.
const GH_PROFILE = /github\.com\/([a-z0-9][a-z0-9-]{0,38})(?![a-z0-9-])/g;
const GH_PAGES = /(?<![a-z0-9-])([a-z0-9][a-z0-9-]{0,38})\.github\.io(?![a-z0-9-])/g;
const GH_RAW = /githubusercontent\.com\/([a-z0-9][a-z0-9-]{0,38})\//g;

// Percent-decode until stable (at most 3 rounds); malformed sequences stay as is.
export function lenientDecoded(text) {
  let out = String(text);
  for (let i = 0; i < 3; i += 1) {
    const next = out.replace(/(?:%[0-9a-fA-F]{2})+/g, (seq) => {
      try { return decodeURIComponent(seq); } catch { return seq; }
    });
    if (next === out) break;
    out = next;
  }
  return out;
}

export function decimalEntitiesDecoded(text) {
  return text.replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)));
}

export function handleHits(text, index) {
  const lower = String(text).toLowerCase();
  const hits = new Set();
  for (const m of lower.matchAll(SLUG)) {
    const handle = m[1];
    if (!index.all.has(handle)) continue;
    if (index.words.has(handle) || GITHUB_CONTEXT.test(lower.slice(Math.max(0, m.index - 11), m.index))) hits.add(handle);
  }
  for (const m of lower.matchAll(MENTION)) if (index.all.has(m[1])) hits.add(m[1]);
  for (const m of lower.matchAll(WORD)) if (index.words.has(m[0])) hits.add(m[0]);
  for (const re of [GH_PROFILE, GH_PAGES, GH_RAW]) for (const m of lower.matchAll(re)) if (index.all.has(m[1])) hits.add(m[1]);
  return [...hits];
}

// Match compound tokens only in dependency fields or against the system's own owner.
export function dependencyHandleHits(text, index) {
  const hits = new Set();
  // Decoding can erase a raw token boundary (handle%61 becomes handlea).
  const raw = String(text);
  const decoded = decimalEntitiesDecoded(raw);
  for (const value of new Set([raw, decoded, lenientDecoded(raw), lenientDecoded(decoded)])) {
    for (const hit of handleHits(value, index)) hits.add(hit);
    const lower = value.toLowerCase();
    const exact = lower.trim();
    if (index.all.has(exact) && !index.contextOnly.has(exact)) hits.add(exact);
    for (const m of lower.matchAll(DEPENDENCY_WORD)) {
      const parts = m[0].split('-');
      for (let start = 0; start < parts.length; start++) {
        let token = '';
        for (let end = start; end < parts.length; end++) {
          token += (end === start ? '' : '-') + parts[end];
          if (token.length > index.maxWordLength) break;
          if (index.words.has(token)) hits.add(token);
        }
      }
    }
  }
  return [...hits];
}

// The byte guards parse JSON before selecting deps, never infer context from prose.
export function dependencyFieldHits(value, index, dependency = false) {
  if (typeof value === 'string') return dependency ? dependencyHandleHits(value, index) : [];
  if (Array.isArray(value)) return [...new Set(value.flatMap(child => dependencyFieldHits(child, index, dependency)))];
  if (!value || typeof value !== 'object') return [];
  return [...new Set(Object.entries(value).flatMap(([key, child]) =>
    dependencyFieldHits(child, index, dependency || key === 'deps')))];
}

// Raw text plus its percent-decoded form (github.com%2Fhandle%2Frepo cannot hide a handle).
export function handleHitsDecoded(text, index) {
  return [...new Set([...handleHits(text, index), ...handleHits(lenientDecoded(text), index)])];
}

// A canonical Organization path may contain an old slug. Exempt only the occurrence
// at its exact offset, so a separate stale path (including after a JSON escape) fails.
export function staleSlugHits(text, staleSlugs, canonicalPaths) {
  const hits = new Set();
  for (const slug of staleSlugs) {
    let position = text.indexOf(slug);
    if (position < 0) continue;
    const exemptions = [];
    for (const path of canonicalPaths) {
      for (let offset = path.indexOf(slug); offset >= 0; offset = path.indexOf(slug, offset + 1)) {
        exemptions.push({ path, offset });
      }
    }
    for (; position >= 0; position = text.indexOf(slug, position + 1)) {
      const exempt = exemptions.some(({ path, offset }) =>
        position >= offset && text.startsWith(path, position - offset));
      if (!exempt) {
        hits.add(slug);
        break;
      }
    }
  }
  return [...hits];
}

// Rules a-e. The same pure classifier is exercised by the Python/JS vectors.
export function classifyRegistry(registry, accounts = {}, floor = []) {
  const entries = Object.entries(registry ?? {}).filter(([, entry]) => entry && typeof entry.full_name === 'string');
  const organizations = new Set(Object.keys(accounts).map(owner => owner.toLowerCase()));
  for (const [, entry] of entries) if (entry.owner_type === 'Organization') organizations.add(entry.full_name.split('/')[0].toLowerCase());
  const handles = new Set(floor.filter(Boolean).map(owner => String(owner).trim().toLowerCase()));
  for (const [stored, entry] of entries) {
    const current = entry.full_name.split('/')[0].toLowerCase();
    const former = stored.split('/')[0].toLowerCase();
    if (entry.owner_type === 'User') handles.add(current);
    if (former !== current) handles.add(former);
  }
  for (const owner of organizations) handles.delete(owner);
  const stalePaths = new Set(), personalPaths = new Set(), canonicalPaths = new Set(), publicRepos = new Set();
  for (const [stored, entry] of entries) {
    const path = entry.full_name.toLowerCase();
    const current = path.split('/')[0], former = stored.split('/')[0].toLowerCase();
    if (organizations.has(current)) { publicRepos.add(stored); canonicalPaths.add(path); }
    if (handles.has(current)) { personalPaths.add(path); personalPaths.add(stored.toLowerCase()); }
    if (former !== current && (handles.has(former) || handles.has(current))) {
      stalePaths.add(stored.toLowerCase()); personalPaths.add(stored.toLowerCase());
    }
  }
  return { handles, organizations, stalePaths, personalPaths, canonicalPaths, publicRepos };
}

export const personalOwnerHandles = registry => [...classifyRegistry(registry).handles];
export const personalStalePaths = registry => [...classifyRegistry(registry).stalePaths];

export function validOwnerEntry(entry) {
  return !!entry && ['Organization', 'User'].includes(entry.owner_type)
    && Number.isInteger(entry.repo_id) && entry.repo_id > 0
    && typeof entry.full_name === 'string' && /^[^/]+\/[^/]+$/.test(entry.full_name);
}

export function revealsHandleText(text, index) {
  if (!text) return false;
  const exact = lenientDecoded(text).trim().toLowerCase();
  return (index.all.has(exact) && !index.contextOnly?.has(exact)) || handleHitsDecoded(text, index).length > 0;
}

// Every contiguous run of hyphen-separated components, in raw and decoded forms.
// Split on single hyphens as dependencyHandleHits does: "a--b" is not the login "a-b".
// A GitHub login never exceeds 39 characters, so longer runs cannot equal one.
export function compoundTokens(text) {
  const raw = String(text);
  const decoded = decimalEntitiesDecoded(raw);
  const tokens = new Set();
  for (const value of new Set([raw, decoded, lenientDecoded(raw), lenientDecoded(decoded)])) {
    for (const m of value.toLowerCase().matchAll(DEPENDENCY_WORD)) {
      const parts = m[0].split('-');
      for (let start = 0; start < parts.length; start++) {
        let token = '';
        for (let end = start; end < parts.length; end++) {
          token += (end === start ? '' : '-') + parts[end];
          if (token.length > 39) break;
          if (token) tokens.add(token);
        }
      }
    }
  }
  return tokens;
}

// The personal accounts that own or owned this repository. A transfer to an
// organization keeps the former personal owner: its login stays in old names.
export function personalOwners(stored, repos, classified) {
  const entry = repos?.[stored];
  const paths = [stored, entry?.full_name].filter(path => typeof path === 'string' && path.includes('/'));
  return [...new Set(paths.map(path => path.split('/')[0].toLowerCase()))].filter(owner => classified.handles.has(owner));
}

// A compound project name can repeat its own owner, whatever the login's length.
// Only the system's own personal owners are compared component by component, so
// unrelated hyphenated words and other people's short logins stay ordinary text.
export function revealsIdentity(text, stored, repos, index, classified) {
  if (!text) return false;
  if (revealsHandleText(text, index)
      || staleSlugHits(lenientDecoded(text).toLowerCase(), classified.stalePaths, classified.canonicalPaths).length) return true;
  const owners = personalOwners(stored, repos, classified);
  if (!owners.length) return false;
  const tokens = compoundTokens(text);
  return owners.some(owner => tokens.has(owner));
}

export function needsNameMask(entity, repos, index, classified) {
  return [entity.name, entity.slug].some(text => typeof text === 'string'
    && revealsIdentity(text, entity.github_repo, repos, index, classified));
}

// The established private identity of one system: its own name, slug and
// repository names that reveal a personal owner. A recorded correction keeps
// the name and slug private even after the owner becomes an organization.
export function privateIdentities(entity, repos, index, classified, recorded = false) {
  const stored = entity.github_repo;
  const entry = repos?.[stored];
  const repoNames = [stored, entry?.full_name].filter(path => typeof path === 'string' && path.includes('/'))
    .map(path => path.split('/')[1]);
  const candidates = [entity.name, entity.slug, ...repoNames].filter(text => typeof text === 'string' && text.trim());
  const identities = new Set();
  for (const text of candidates) {
    if ((recorded && (text === entity.name || text === entity.slug))
        || revealsIdentity(text, stored, repos, index, classified)) identities.add(text.trim().toLowerCase());
  }
  return [...identities];
}

// One compiled scan for known private identities in lower-cased text. Matching is
// exact and bounded by non-alphanumerics; prose is never split into components.
// No path is exempt: a canonical organization path that repeats a personal owner
// is not published either (publishesCanonicalPath).
export function identityMatcher(identities) {
  const list = [...new Set(identities)].filter(Boolean).sort((a, b) => b.length - a.length || a.localeCompare(b));
  if (!list.length) return () => [];
  const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // A plain literal alternation keeps the scan fast on large builds; boundaries
  // are checked for every identity that starts at a match.
  const pattern = new RegExp(list.map(escape).join('|'), 'g');
  const alnum = char => char !== undefined && /[a-z0-9]/.test(char);
  return lower => {
    const hits = new Set();
    pattern.lastIndex = 0;
    for (let m = pattern.exec(lower); m; m = pattern.exec(lower)) {
      const position = m.index;
      for (const identity of list) {
        if (hits.has(identity) || !lower.startsWith(identity, position)) continue;
        if (!alnum(lower[position - 1]) && !alnum(lower[position + identity.length])) hits.add(identity);
      }
      pattern.lastIndex = position + 1;
    }
    return [...hits];
  };
}

// Repeats of a known private identity in published text, raw and decoded.
export function identityHits(text, identities) {
  if (!identities.length || typeof text !== 'string' || !text) return [];
  const decoded = decimalEntitiesDecoded(text);
  const match = identityMatcher(identities);
  const hits = new Set();
  for (const value of new Set([text, decoded, lenientDecoded(text), lenientDecoded(decoded)])) {
    for (const hit of match(value.toLowerCase())) hits.add(hit);
  }
  return [...hits];
}

// Repository names that embed a distinctive personal owner as one component. Byte
// guards reject them anywhere; a short owner's compound name is checked per
// entity instead, so it cannot fail on ordinary prose elsewhere.
export function registryIdentities(repos, index, classified) {
  const identities = new Set();
  for (const [stored, entry] of Object.entries(repos ?? {})) {
    if (!entry || typeof entry !== 'object') continue;
    const owners = personalOwners(stored, repos, classified).filter(owner => index.words.has(owner));
    if (!owners.length) continue;
    for (const path of [stored, entry.full_name]) {
      if (typeof path !== 'string' || !path.includes('/')) continue;
      const name = path.split('/')[1].trim().toLowerCase();
      const tokens = compoundTokens(name);
      if (!owners.includes(name) && owners.some(owner => tokens.has(owner))) identities.add(name);
    }
  }
  return [...identities].sort();
}

const FREE_TEXT = new Set(['note', 'proxy', 'description', 'summary']);
// Withhold free text that repeats the private identity: `note` is dropped,
// the other free-text fields become null, as for a revealed handle.
export function redactIdentityText(value, identities) {
  if (!identities.length) return value;
  if (Array.isArray(value)) return value.map(child => redactIdentityText(child, identities));
  if (!value || typeof value !== 'object') return value;
  const out = {};
  for (const [key, child] of Object.entries(value)) {
    if (FREE_TEXT.has(key) && typeof child === 'string' && identityHits(child, identities).length) {
      if (key !== 'note') out[key] = null;
      continue;
    }
    out[key] = redactIdentityText(child, identities);
  }
  return out;
}

// An organization's canonical path is published unless it reveals a handle or its
// repository name repeats a personal owner: a transfer keeps the former owner's
// login in the name, and the path and its GitHub URL would publish it.
export function publishesCanonicalPath(stored, repos, index, classified) {
  const entry = repos?.[stored];
  if (!entry || typeof entry.full_name !== 'string' || !classified.publicRepos.has(stored)) return false;
  const path = entry.full_name;
  if (revealsHandleText(path, index)
      || staleSlugHits(lenientDecoded(path).toLowerCase(), classified.stalePaths, classified.canonicalPaths).length) return false;
  return !revealsIdentity(path.split('/')[1], stored, repos, index, classified);
}

// The repository's own personal owners that a dependency value contains as a
// component, whatever the login's length (short and all-digit logins included).
export function ownerComponentHits(text, owners) {
  if (!owners.length || typeof text !== 'string' || !text) return [];
  const tokens = compoundTokens(text);
  return owners.filter(owner => tokens.has(owner));
}

// Dependency values (under `deps`) that repeat the repository's own personal owner.
// Prose and other fields are not split, as for every dependency token rule.
export function redactOwnPackages(value, owners, dependency = false) {
  if (!owners.length) return value;
  if (typeof value === 'string') return dependency && ownerComponentHits(value, owners).length ? 'package not shown' : value;
  if (Array.isArray(value)) return value.map(child => redactOwnPackages(child, owners, dependency));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, redactOwnPackages(child, owners, dependency || key === 'deps')]));
}

export const neutralName = entityId => `System ${entityId}`;

export const depsPackageUrl = (system, pkg) =>
  `https://api.deps.dev/v3alpha/systems/${encodeURIComponent(system)}/packages/${encodeURIComponent(pkg)}`;

// The daily package label and its deps.dev link (dependent-readings.ts). Check
// components separately too: joining them hides exact short handles.
// With `stored`, a package that repeats its own repository's personal owner is
// hidden too, including a short or all-digit login.
export function revealsPackage(system, pkg, index, classified, stored = null, repos = {}) {
  const owners = stored ? personalOwners(stored, repos, classified) : [];
  const reveals = text => revealsHandleText(text, index) || dependencyHandleHits(text, index).length > 0
    || staleSlugHits(lenientDecoded(text).toLowerCase(), classified.stalePaths, classified.canonicalPaths).length > 0
    || ownerComponentHits(text, owners).length > 0;
  return reveals(system) || reveals(pkg) || dependencyHandleHits(depsPackageUrl(system, pkg), index).length > 0;
}

const diagnosticSalt = randomBytes(32);
export function privacyDiagnostic(path, rule, value, index, classified) {
  const digest = text => createHash('sha256').update(diagnosticSalt).update('\0').update(text.toLowerCase()).digest('hex').slice(0, 8);
  const privatePath = (index && revealsHandleText(path, index))
    || (rule === 'g' && index && dependencyHandleHits(path, index).includes(value))
    || (classified && staleSlugHits(lenientDecoded(path).toLowerCase(), classified.stalePaths, classified.canonicalPaths).length > 0)
    || (['d', 'i'].includes(rule) && lenientDecoded(path).toLowerCase().includes(value.toLowerCase()));
  const safePath = privatePath ? `[path:${digest(path)}]` : path;
  return `${safePath}: rule=${rule} hash=${digest(value)}`;
}

// A listed User account that is a project's identity is published like an Organization.
// The owner-types file stays unchanged; callers pass the accounts map (missing file = {}).
export function applyProjectAccounts(registry, accounts) {
  if (!registry || typeof registry !== 'object' || Array.isArray(registry)) return registry;
  if (!accounts || typeof accounts !== 'object' || Array.isArray(accounts)) return registry;
  for (const [key, entry] of Object.entries(registry)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry) || entry.owner_type !== 'User') continue;
    const fullName = entry.full_name;
    if (typeof fullName !== 'string' || !fullName.includes('/')) continue;
    const owner = fullName.split('/')[0].toLowerCase();
    if (!owner || !Object.prototype.hasOwnProperty.call(accounts, owner)) continue;
    registry[key] = {
      ...entry,
      owner_type: 'Organization',
      github_owner_type: 'User',
      publication_basis: 'project_account',
    };
  }
  return registry;
}
