import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  maskName, publicEntity, publicHomepage, publicName, publicPackageLabel, publicRepoApi, publicRepoLabel, publicRepoUrl, revealsHandle, type OwnerTypes,
} from './person_free';

const registry: OwnerTypes = {
  schema_version: 'owner_types_1',
  repos: {
    'vllm-project/vllm': { owner_type: 'Organization', repo_id: 1, full_name: 'vllm-project/vllm' },
    'paul-gauthier/aider': { owner_type: 'Organization', repo_id: 2, full_name: 'Aider-AI/aider' },
    'fixture-user-alpha/sample-alpha': { owner_type: 'User', repo_id: 3, full_name: 'fixture-user-alpha/sample-alpha' },
    'fixture-user-beta/sample-beta': { owner_type: 'User', repo_id: 4, full_name: 'fixture-user-beta/sample-beta' },
    'mensfeld/code-on-incus': { owner_type: 'Organization', repo_id: 1129585228, full_name: 'coipond/coi' },
  },
};

describe('person-free repository publication', () => {
  it('keeps canonical organization labels and repository URLs', () => {
    const e = { github_repo: 'vllm-project/vllm', homepage: null };
    expect(publicRepoLabel(e, registry)).toBe('vllm-project/vllm');
    expect(publicRepoUrl(e, registry)).toBe('https://github.com/vllm-project/vllm');
  });

  it('publishes the canonical organization after a repository move', () => {
    const e = { github_repo: 'paul-gauthier/aider', homepage: 'https://aider.chat/' };
    expect(publicRepoLabel(e, registry)).toBe('Aider-AI/aider');
    expect(publicRepoUrl(e, registry)).toBe('https://github.com/Aider-AI/aider');
    expect(publicEntity(e, registry)).toMatchObject({ github_repo: 'Aider-AI/aider', homepage: 'https://aider.chat/' });
  });

  it.each([
    'https://github.com/mensfeld/code-on-incus',
    'https://www.GitHub.com/mensfeld/code-on-incus?tab=readme#top',
  ])('canonicalizes a confirmed transfer without changing its internal identity: %s', (homepage) => {
    const e = { entity_id: 'e_WJWEQY59YG9', github_repo: 'mensfeld/code-on-incus', homepage };
    expect(publicRepoLabel(e, registry)).toBe('coipond/coi');
    expect(publicRepoUrl(e, registry)).toBe('https://github.com/coipond/coi');
    expect(publicHomepage(e, registry)).toBe('https://github.com/coipond/coi');
    const projected = publicEntity(e, registry);
    expect(projected).toEqual({ ...e, github_repo: 'coipond/coi', homepage: 'https://github.com/coipond/coi' });
    expect(JSON.stringify(projected)).not.toContain('mensfeld');
    expect(e.github_repo).toBe('mensfeld/code-on-incus');
    expect(e.homepage).toBe(homepage);
  });

  it.each(['mensfeld', 'MENSFELD', '@mensfeld', 'https://github.com/mensfeld/code-on-incus'])(
    'keeps a confirmed former personal owner banned: %s', (text) => {
      expect(revealsHandle(text, registry)).toBe(true);
      expect(revealsHandle(text, { schema_version: 'owner_types_1', repos: {} })).toBe(true);
      expect(publicName({ name: text, entity_id: 'e_WJWEQY59YG9' }, registry)).toBe('System e_WJWEQY59YG9');
      expect(revealsHandle('coipond/coi', registry)).toBe(false);
    },
  );

  it('uses the durable former-owner ban and canonical URLs in Card B context', async () => {
    const { entityUniverse } = await import('./archive');
    const { contextFor } = await import('./cardB/context');
    const record = entityUniverse.find(r => r.entity.entity_id === 'e_WJWEQY59YG9')!;
    const context = contextFor(record);
    expect(context.bannedOwners).toContain('mensfeld');
    expect(context.repoLabel).toBe('coipond/coi');
    expect(context.repoUrl).toBe('https://github.com/coipond/coi');
    expect(context.repoApi).toBe('https://api.github.com/repos/coipond/coi');
    expect(context.homepage).toBe('https://github.com/coipond/coi');
  });

  it('publishes a User-owned repository name without its owner or GitHub URL', () => {
    const e = { github_repo: 'fixture-user-alpha/sample-alpha', homepage: 'https://github.com/fixture-user-alpha/sample-alpha' };
    expect(publicRepoLabel(e, registry)).toBe('sample-alpha');
    expect(publicRepoUrl(e, registry)).toBeNull();
    expect(publicHomepage(e, registry)).toBeNull();
    const projected = publicEntity(e, registry);
    expect(projected).not.toHaveProperty('github_repo');
    expect(JSON.stringify(projected)).not.toContain('fixture-user-alpha');
    expect(projected.repository).toEqual({ repo_name: 'sample-alpha', owner_type: 'user', repo_ref: 'gh:3' });
  });

  it.each([
    'https://github.com/fixture-user-beta/sample-beta',
    'https://www.GitHub.com/fixture-user-beta/sample-beta/',
    'https://github.com/fixture-user-beta/sample-beta?tab=readme#top',
  ])('filters every GitHub homepage form for User ownership: %s', (homepage) => {
    expect(publicRepoUrl({ github_repo: 'fixture-user-beta/sample-beta', homepage }, registry)).toBeNull();
  });

  it('keeps a safe external homepage for User ownership', () => {
    expect(publicRepoUrl({ github_repo: 'fixture-user-beta/sample-beta', homepage: 'https://project.example/' }, registry))
      .toBe('https://project.example/');
  });

  it('filters an external homepage that embeds the User owner handle', () => {
    expect(publicRepoUrl({ github_repo: 'fixture-user-beta/sample-beta', homepage: 'https://models.example/fixture-user-beta/sample-beta' }, registry))
      .toBeNull();
  });

  it('fails closed when classification is unavailable', () => {
    expect(() => publicRepoLabel({ github_repo: 'new/repo' }, registry)).toThrow(/classification/);
  });
  it('masks the personal owner in its own compound identity, without splitting unrelated prose', () => {
    const name = 'Widget-FIXTURE-user-alpha-Core';
    const github_repo = `fixture-user-alpha/${name}`;
    const own: OwnerTypes = { ...registry, repos: { ...registry.repos,
      [github_repo]: { owner_type: 'User', full_name: github_repo, repo_id: 99 } } };
    const e = { name, entity_id: 'e_EXAMPLE', slug: name.toLowerCase(), github_repo };
    expect(publicName(e, own)).toBe('System e_EXAMPLE');
    expect(publicRepoLabel(e, own)).toBe('repository not shown');
    expect(publicEntity(e, own)).toMatchObject({ name: 'System e_EXAMPLE', slug: 'e_example', repository: { repo_name: null } });
    expect(publicName({ ...e, github_repo: 'fixture-user-beta/sample-beta' }, own)).toBe(name);
    expect(revealsHandle(name, own)).toBe(false);
  });

  // Review 2026-12-16, P1 2, and the second pass P1 a: after a transfer to an
  // organization, a repository name that repeats the former personal owner hides
  // the name and slug, the organization path, its GitHub URL and API address.
  it('masks the former personal owner in a compound name after a transfer to an organization', () => {
    const name = 'fixture-former-kit', github_repo = `fixture-former/${name}`;
    const moved: OwnerTypes = { ...registry, repos: { ...registry.repos,
      [github_repo]: { owner_type: 'Organization', full_name: `fixture-guild/${name}`, repo_id: 98 } } };
    const e = { name, entity_id: 'e_MOVED', slug: name, github_repo, note: `${name} release notes`, homepage: `https://github.com/fixture-guild/${name}` };
    expect(publicName(e, moved)).toBe('System e_MOVED');
    expect(maskName(e, moved)).toBe(true);
    const projected = publicEntity(e, moved);
    expect(projected).toMatchObject({ name: 'System e_MOVED', slug: 'e_moved', homepage: null,
      repository: { repo_name: null, owner_type: 'organization', repo_ref: 'gh:98' } });
    expect(projected).not.toHaveProperty('github_repo');
    expect(projected).not.toHaveProperty('note');
    expect(JSON.stringify(projected)).not.toContain('fixture-former');
    expect(publicRepoLabel(e, moved)).toBe('repository not shown');
    expect(publicRepoUrl(e, moved)).toBeNull();
    expect(publicRepoApi(e, moved)).toBe('https://api.github.com/repositories/98');
    expect(publicName({ ...e, name: 'Guild Kit', slug: 'guild-kit' }, moved)).toBe('Guild Kit');
    // An organization path without a personal owner stays public.
    const kept = { github_repo: 'vllm-project/vllm', homepage: null };
    expect(publicRepoApi(kept, registry)).toBe('https://api.github.com/repos/vllm-project/vllm');
  });

  // Review 2026-12-16, P1 5: short and all-digit logins are not distinctive
  // words, but the system's own owner is compared component by component.
  it.each([['zq', 'zq-lab'], ['4242', 'tool-4242']])('masks the short or numeric owner %s in its own compound name', (owner, name) => {
    const github_repo = `${owner}/${name}`;
    const own: OwnerTypes = { ...registry, repos: { ...registry.repos,
      [github_repo]: { owner_type: 'User', full_name: github_repo, repo_id: 97 } } };
    const e = { name, entity_id: 'e_SHORT', slug: name, github_repo };
    expect(maskName(e, own)).toBe(true);
    expect(publicRepoLabel(e, own)).toBe('repository not shown');
    expect(publicEntity(e, own)).toMatchObject({ name: 'System e_SHORT', slug: 'e_short', repository: { repo_name: null } });
    // Ordinary text that contains another account's short login stays public.
    expect(maskName({ ...e, github_repo: 'fixture-user-beta/sample-beta' }, own)).toBe(false);
  });
});

describe('publicPackageLabel', () => {
  it('hides a deps.dev package named like its personal owner and keeps others', async () => {
    const { publicPackageLabel } = await import('./person_free');
    const registry = { schema_version: 'owner_types_1', repos: {
      'some-person/some-person': { owner_type: 'User', repo_id: 11, full_name: 'some-person/some-person' },
    } } as never;
    expect(publicPackageLabel('pypi', 'some-person', registry)).toBe('package not shown');
    expect(publicPackageLabel('pypi', 'torch', registry)).toBe('pypi/torch');
  });
});

// Review 2026-12-16 (third pass), P1: the HTML package label follows the daily
// reading rule: a component equal to the repository's own short or numeric owner.
describe('entity package label on HTML pages', () => {
  it.each([['zq', 'zq-lab'], ['4242', 'tool-4242']])('hides the own owner %s in the package label', (owner, pkg) => {
    const github_repo = `${owner}/${pkg}`;
    const own: OwnerTypes = { ...registry, repos: { ...registry.repos,
      [github_repo]: { owner_type: 'User', full_name: github_repo, repo_id: 96 } } };
    expect(publicPackageLabel('npm', pkg, own, github_repo)).toBe('package not shown');
    expect(publicPackageLabel('npm', pkg, own, 'fixture-user-beta/sample-beta')).toBe(`npm/${pkg}`);
  });

  it('passes the entity at every page and component call site', () => {
    const calls: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) walk(path);
        else if (/\.(astro|ts)$/.test(entry.name) && !entry.name.includes('.test.') && !/person_free\.ts$|data\.ts$/.test(path)) {
          for (const m of readFileSync(path, 'utf8').matchAll(/publicPackageLabel\(([^,)]*)/g)) calls.push(`${path}: ${m[1].trim()}`);
        }
      }
    };
    walk(new URL('..', import.meta.url).pathname);
    expect(calls.length).toBeGreaterThanOrEqual(4);
    for (const call of calls) expect(call).toMatch(/: (?:e|entity)$/);
  });

  it('refuses a call without the entity', async () => {
    const { publicPackageLabel: siteLabel } = await import('./data');
    expect(() => (siteLabel as any)('npm', 'pkg')).toThrow(/entity/);
  });
});
