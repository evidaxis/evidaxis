import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import handles from '../data/person-free-handles.json';
import masks from '../data/archive-name-masks.json';
import { FLOOR_HANDLES } from './personFree.mjs';
import { registryClassification } from './person_free';
import { publicDropped } from './public_dropped';
import { publicProvenance } from './public_provenance';
import { guardRegistry, runCheckDist, writeGuardDirs } from './dist-guard-fixture';

const bannedHandle = (handles as string[])[0];
const [userRepo] = Object.entries(guardRegistry.repos).find(([, entry]) => entry.owner_type === 'User')!;
const userLogin = userRepo.split('/')[0];
const stalePaths = [...registryClassification(guardRegistry).stalePaths];

it('rejects a restored name in a corrected cohort or snapshot even after a transfer', () => {
  const root = mkdtempSync(join(tmpdir(), 'evx-archive-privacy-'));
  try {
    const { dist, data, etl } = writeGuardDirs(root, '2026-10-03');
    const [snapshot_id, [entity_id]] = Object.entries(masks)[0];
    const header = 'entity_id,name,snapshot_id\n';
    writeFileSync(join(dist, 'cohort.csv'), header + `${entity_id},Restored label,${snapshot_id}\n`);
    writeFileSync(join(dist, 'current.csv'), header + `${entity_id},Restored label,new-release\n`);
    writeFileSync(join(dist, 'snapshot.json'), JSON.stringify({ snapshot_id, entities: [{ entity_id, name: 'Restored label' }] }));
    const { stderr } = runCheckDist(dist, data, etl);
    for (const file of ['cohort.csv', 'snapshot.json']) expect(stderr).toContain(`${file}: archive name correction missing`);
    expect(stderr).not.toContain('current.csv:');
    expect(stderr).not.toContain('Restored label');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// Review 2026-12-16, P2 6: a compound name that repeats its own personal owner
// is private on every text surface, outside its canonical organization path.
it('rejects a private compound name in HTML, Atom, SVG, text, search JSON and snapshot records', () => {
  const root = mkdtempSync(join(tmpdir(), 'evx-compound-privacy-'));
  try {
    const { dist, data, etl } = writeGuardDirs(root, '2026-10-03');
    const compound = `widget-${userLogin}-core`, moved = `moved-${userLogin}-kit`;
    const repos = { ...guardRegistry.repos,
      [`${userLogin}/${compound}`]: { owner_type: 'User', repo_id: 105, full_name: `${userLogin}/${compound}` },
      [`${userLogin}/${moved}`]: { owner_type: 'Organization', repo_id: 106, full_name: `acme-labs/${moved}` },
      'zq/zq-lab': { owner_type: 'User', repo_id: 107, full_name: 'zq/zq-lab' } };
    writeFileSync(join(etl, 'owner_types.json'), JSON.stringify({ schema_version: 'owner_types_1', repos }));
    writeFileSync(join(etl, 'id_map.json'), JSON.stringify(Object.fromEntries(Object.keys(repos).map(repo => [repo, repo]))));
    writeFileSync(join(dist, 'page.html'), `<p>${compound}</p>`);
    writeFileSync(join(dist, 'feed.atom'), `<title>${compound.toUpperCase()}: readings</title>`);
    writeFileSync(join(dist, 'badge.svg'), `<svg aria-label="Evidaxis, ${compound}"></svg>`);
    writeFileSync(join(dist, 'llms.txt'), `- ${compound.replaceAll('-', '%2D')}`);
    writeFileSync(join(dist, 'search.json'), JSON.stringify({ items: [{ t: compound }] }));
    // Neutral name, restored slug and repository name, including a short owner.
    writeFileSync(join(dist, 'snapshot.json'), JSON.stringify({ snapshot_id: 'fixture', entities: [
      { entity_id: 'e_X', name: 'System e_X', slug: 'e_x', repository: { repo_name: 'zq-lab', repo_ref: 'gh:107' } },
    ] }));
    // Second review pass: no canonical path is exempt, and one bare "%" must not
    // disable decoding of a double-encoded name.
    writeFileSync(join(dist, 'canonical.html'), `<a href="https://github.com/acme-labs/${moved}">kit</a>`);
    writeFileSync(join(dist, 'encoded.html'), `<p>100% of ${compound.replaceAll('-', '%252D')}</p>`);
    writeFileSync(join(dist, 'safe.html'), `${compound}x zq-lab acme-labs/widget 100%`);
    const { stderr } = runCheckDist(dist, data, etl);
    for (const file of ['page.html', 'feed.atom', 'badge.svg', 'llms.txt', 'search.json', 'snapshot.json', 'canonical.html', 'encoded.html']) {
      expect(stderr).toContain(`${file}: rule=i hash=`);
    }
    expect(stderr).not.toContain('safe.html: rule=');
    expect(stderr.toLowerCase()).not.toContain(userLogin.toLowerCase());
    expect(stderr).not.toContain('zq-lab');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// Review 2026-12-16 (second pass), P1 c: rule g also hides a package that repeats
// the row's own personal owner when that login is short or all digits.
it('rejects a package cell that repeats the row\'s own short or numeric owner', () => {
  const root = mkdtempSync(join(tmpdir(), 'evx-own-package-'));
  try {
    const { dist, data, etl } = writeGuardDirs(root, '2026-10-03');
    const repos = { ...guardRegistry.repos,
      'zq/zq-lab': { owner_type: 'User', repo_id: 108, full_name: 'zq/zq-lab' },
      '4242/tool-4242': { owner_type: 'User', repo_id: 109, full_name: '4242/tool-4242' } };
    writeFileSync(join(etl, 'owner_types.json'), JSON.stringify({ schema_version: 'owner_types_1', repos }));
    writeFileSync(join(etl, 'id_map.json'), JSON.stringify({ ...Object.fromEntries(Object.keys(guardRegistry.repos).map(repo => [repo, repo])),
      'zq/zq-lab': 'e_ZQLAB', '4242/tool-4242': 'e_DIGIT' }));
    const header = 'entity_id,metric,package_scope,source\r\n';
    writeFileSync(join(dist, 'values-zq.csv'), header + 'e_ZQLAB,daily,npm/zq-lab,\r\n');
    writeFileSync(join(dist, 'values-digit.csv'), header + 'e_DIGIT,daily,pypi/tool-4242,https://api.deps.dev/v3alpha/systems/pypi/packages/tool%2D4242\r\n');
    // The same package on another owner's row is ordinary text, and a numeric
    // owner is not matched against the date in a snapshot source address.
    writeFileSync(join(dist, 'values-other.csv'), header + 'e_DIGIT,daily,npm/zq-lab,\r\n'
      + 'e_DIGIT,dependents,,https://evidaxis.org/snapshots/4242-10-03/snapshot.json\r\n');
    const { stderr } = runCheckDist(dist, data, etl);
    for (const kind of ['zq', 'digit']) expect(stderr).toContain(`values-${kind}.csv: rule=g hash=`);
    expect(stderr).not.toContain('values-other.csv: rule=');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// Review 2026-12-16 (third pass), P1: a package label hidden by its own owner's
// rule must not reach the rendered HTML of that entity, nor any page when every
// entity that pins it hides it.
it('rejects a hidden package label on rendered HTML pages', () => {
  const root = mkdtempSync(join(tmpdir(), 'evx-html-package-'));
  try {
    const { dist, data, etl } = writeGuardDirs(root, '2026-10-03');
    const repos = { ...guardRegistry.repos,
      'zq/zq-lab': { owner_type: 'User', repo_id: 110, full_name: 'zq/zq-lab' },
      '4242/tool-4242': { owner_type: 'User', repo_id: 111, full_name: '4242/tool-4242' },
      'zz-other/kit': { owner_type: 'User', repo_id: 112, full_name: 'zz-other/kit' } };
    writeFileSync(join(etl, 'owner_types.json'), JSON.stringify({ schema_version: 'owner_types_1', repos }));
    writeFileSync(join(etl, 'id_map.json'), JSON.stringify({ ...Object.fromEntries(Object.keys(guardRegistry.repos).map(repo => [repo, repo])),
      'zq/zq-lab': 'e_ZQPKG', '4242/tool-4242': 'e_DIGPKG', 'zz-other/kit': 'e_OTHER' }));
    writeFileSync(join(data, 'deps_id_map.json'), JSON.stringify({ pins: {
      'zq/zq-lab': { system: 'npm', package: 'zq-lab' }, '4242/tool-4242': { system: 'pypi', package: 'tool-4242' },
      // The same package pinned by another owner's system is public there.
      'zz-other/kit': { system: 'npm', package: 'zq-lab' } } }));
    const page = (path: string, body: string) => {
      mkdirSync(join(dist, path, '..'), { recursive: true });
      writeFileSync(join(dist, path), `<!doctype html><html><head><title>t</title></head><body>${body}</body></html>`);
    };
    page('e/e_ZQPKG/index.html', '<span>5 direct · npm/zq-lab · deps.dev</span>');
    page('e/e_DIGPKG/index.html', 'Downstream packages depending on <b>pypi/tool-4242</b> (deps.dev)');
    page('ai/cohorts/x/index.html', '<td title="3 direct (deps.dev pypi/tool%2D4242); daily unscored count">3</td>');
    page('e/e_OTHER/index.html', '<span>5 direct · npm/zq-lab · deps.dev</span>');
    page('ai/cohorts/y/index.html', '<td title="5 direct (deps.dev npm/zq-lab); daily unscored count">5</td>');
    const { stderr } = runCheckDist(dist, data, etl);
    for (const path of ['e/e_ZQPKG/index.html', 'e/e_DIGPKG/index.html', 'ai/cohorts/x/index.html']) {
      expect(stderr).toContain(`${path}: rule=g hash=`);
    }
    for (const path of ['e/e_OTHER/index.html', 'ai/cohorts/y/index.html']) expect(stderr).not.toContain(`${path}: rule=`);
    expect(stderr).not.toContain('zq-lab');
    expect(stderr).not.toContain('tool-4242');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('checks package cells and source URLs in both CSV formats without splitting unrelated text', () => {
  const root = mkdtempSync(join(tmpdir(), 'evx-csv-privacy-'));
  try {
    const { dist, data, etl } = writeGuardDirs(root, '2026-10-03');
    const pkg = `widget-${userLogin.toUpperCase()}-plugin`;
    writeFileSync(join(dist, 'values.csv'), `metric,definition,package_scope,source\r\ndaily,"a,b\n""c""",npm/${pkg},\r\n`);
    writeFileSync(join(dist, 'history.csv'), `daily_package_scope,daily_dependents_source\n,https://api.deps.dev/v3alpha/systems/npm/packages/widget%252D${userLogin}-plugin\n`);
    writeFileSync(join(dist, 'safe.csv'), `metric,definition,source\ncommits,${pkg},https://github.com/example/${pkg}\n`);
    writeFileSync(join(dist, 'encoded.csv'), `metric,package_scope\ndaily,npm/widget-${userLogin}&#97;\n`);
    const { stderr } = runCheckDist(dist, data, etl);
    for (const kind of ['values', 'history', 'encoded']) expect(stderr).toContain(`${kind}.csv: rule=g hash=`);
    expect(stderr).not.toContain('safe.csv:');
    expect(stderr.toLowerCase()).not.toContain(userLogin.toLowerCase());
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

function provenanceRaw() {
  return Buffer.from(JSON.stringify({
    snapshot_id: 'fixture-snapshot',
    methodology_version: 'm-fixture',
    fetcher_version: 'f-fixture',
    captured_at: '2026-01-01T00:00:00Z',
    manifest_hash: 'fixture-manifest',
    source_manifest: { github_repos: Object.keys(guardRegistry.repos), openalex_works: [] },
    github_weekly_raw: {},
    openalex_raw: {},
    provisional: false,
    spine_complete: true,
  }));
}

it('keeps the dist guard strict for a former personal owner outside GitHub paths', () => {
  const banned = FLOOR_HANDLES[0];
  const safeRepo = Object.values(guardRegistry.repos).find(entry => entry.owner_type === 'Organization'
    && !FLOOR_HANDLES.includes(entry.full_name.split('/')[0].toLowerCase()))!.full_name;
  const fixture = mkdtempSync(join(tmpdir(), 'evx-owner-transfer-'));
  try {
    const { dist, data, etl } = writeGuardDirs(fixture, '2026-10-03');
    writeFileSync(join(dist, 'leak.json'), JSON.stringify({ text: banned }));
    writeFileSync(join(dist, 'safe.json'), JSON.stringify({ github_repo: safeRepo }));
    const result = runCheckDist(dist, data, etl);
    // The tiny fixture omits site routes; assert the specific privacy failure.
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/leak\.json: rule=f hash=[0-9a-f]{8} contains private repository owner/);
    expect(result.stderr.toLowerCase()).not.toContain(banned.toLowerCase());
    expect(result.stderr).not.toContain('safe.json:');
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});

it.each([['ban-list handle', bannedHandle], ['registry personal owner', userLogin]])(
  'check-dist rejects a %s in archived provenance', (_kind, owner) => {
    const fixture = mkdtempSync(join(tmpdir(), 'evx-archive-provenance-'));
    try {
      const date = '2026-09-26';
      const { dist, data, etl } = writeGuardDirs(fixture, date);
      const archive = join(dist, 'snapshots', date);
      mkdirSync(archive, { recursive: true });
      const path = join(archive, 'provenance.json');
      const raw = provenanceRaw();
      const projected = publicProvenance(raw, guardRegistry);
      writeFileSync(path, JSON.stringify({ ...projected, injected: owner }));
      const run = () => runCheckDist(dist, data, etl);
      const broken = run();
      expect(broken.error).toBeUndefined();
      expect(broken.status).toBe(1);
      expect(broken.stderr).toMatch(new RegExp(`snapshots/${date}/provenance\\.json: rule=f hash=[0-9a-f]{8} contains private repository owner`));
      expect(broken.stderr.toLowerCase()).not.toContain(owner.toLowerCase());
      // The minimal fixture omits site routes; isolate the privacy failure from those.
      writeFileSync(path, JSON.stringify(projected));
      const repaired = run();
      expect(repaired.stderr).not.toContain(`snapshots/${date}/provenance.json:`);
      expect(readFileSync(path, 'utf8').toLowerCase()).not.toContain(owner.toLowerCase());
    } finally {
      rmSync(fixture, { recursive: true, force: true });
    }
  },
);

it('check-dist rejects the old path of every repository a person owns today', () => {
  expect(stalePaths.length).toBeGreaterThan(0);
  const fixture = mkdtempSync(join(tmpdir(), 'evx-stale-provenance-'));
  try {
    const date = '2026-09-26';
    const { dist, data, etl } = writeGuardDirs(fixture, date);
    const archive = join(dist, 'snapshots', date);
    mkdirSync(archive, { recursive: true });
    const path = join(archive, 'provenance.json');
    const projected = publicProvenance(provenanceRaw(), guardRegistry);
    const twice = (value: string) => encodeURIComponent(encodeURIComponent(value));
    writeFileSync(path, JSON.stringify({ ...projected, injected: stalePaths, injected_twice: stalePaths.map(twice) }));
    const run = runCheckDist(dist, data, etl);
    expect(run.status).toBe(1);
    // Count, not paths: a failing run must not print personal locators into the CI log.
    const hits = run.stderr.split('\n').filter((line) => line.includes(`snapshots/${date}/provenance.json: rule=d hash=`));
    expect(hits.length).toBe(stalePaths.length);
    for (const path of stalePaths) expect(run.stderr.toLowerCase()).not.toContain(path);
    writeFileSync(path, JSON.stringify({ ...projected, injected_twice: stalePaths.map(twice) }));
    const encodedOnly = runCheckDist(dist, data, etl);
    expect(encodedOnly.stderr.split('\n').filter((line) => line.includes('contains stale repository path')).length).toBe(stalePaths.length);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});

const FAKE_OWNER = 'zzdroppedfixture';
const FAKE_REPO = `${FAKE_OWNER}/zznotarepo`;

it('check-dist rejects a raw dropped.json that still carries an invented User handle', () => {
  const fixture = mkdtempSync(join(tmpdir(), 'evx-archive-dropped-'));
  try {
    const date = '2026-09-26';
    const { dist, data, etl } = writeGuardDirs(fixture, date);
    const archive = join(dist, 'snapshots', date);
    mkdirSync(archive, { recursive: true });
    const diskRegistry = JSON.parse(readFileSync(join(etl, 'owner_types.json'), 'utf8'));
    expect(JSON.stringify(diskRegistry).toLowerCase()).not.toContain(FAKE_OWNER);
    const path = join(archive, 'dropped.json');
    const raw = Buffer.from(JSON.stringify({
      v: 'dropped_1',
      snapshot_date: date,
      note: 'synthetic fixture',
      dropped: [{
        entity_id: 'e_FIXTURE',
        github_repo: FAKE_REPO,
        previously_tracked: true,
        reason: `no record for ${FAKE_REPO}`,
      }],
    }));
    writeFileSync(path, raw);
    const run = () => runCheckDist(dist, data, etl);
    const broken = run();
    expect(broken.error).toBeUndefined();
    expect(broken.status).toBe(1);
    expect(broken.stderr).toContain(`snapshots/${date}/dropped.json: missing projection person_free_dropped_1`);
    expect(broken.stderr).toContain(`snapshots/${date}/dropped.json: contains github_repo`);
    expect(readFileSync(path, 'utf8').toLowerCase()).toContain(FAKE_OWNER);
    writeFileSync(path, JSON.stringify(publicDropped(raw, guardRegistry)));
    const repaired = run();
    expect(repaired.stderr).not.toContain(`snapshots/${date}/dropped.json:`);
    expect(readFileSync(path, 'utf8').toLowerCase()).not.toContain('"github_repo"');
    expect(readFileSync(path, 'utf8')).toContain('person_free_dropped_1');
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
