import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import * as checks from '../web/scripts/presentation-checks.mjs';
import { csvRows } from '../web/scripts/csv-rows.mjs';
import { assetVersion } from '../web/src/lib/cardB/presentation.mjs';

const manifest = new URL('../web/scripts/b1-immutable.sha256', import.meta.url);
const bytes = readFileSync(manifest);
const first = bytes.toString().split('\n', 1)[0] + '\n';

test('the reviewed production inventory cannot be replaced or truncated', () => {
  assert.throws(() => checks.productionManifest({ EVIDAXIS_B1_MANIFEST: 'other' }), /override/);
  assert.throws(() => checks.productionManifest({ EVIDAXIS_UNIT_TEST: '1' }), /harness/);
  assert.throws(() => checks.parseManifest(Buffer.from(first)), /digest/);
  assert.throws(() => checks.parseManifest(Buffer.concat([bytes, Buffer.from(first)])), /digest/);
  assert.throws(() => checks.parseManifest(Buffer.from(first + first), true), /duplicate/);
});

test('the baseline includes all dated badges and the generator excludes undated badges', t => {
  assert.equal((bytes.toString().match(/  badge\//g) ?? []).length, 79421);
  const root = mkdtempSync(join(tmpdir(), 'presentation-badges-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'badge', 'e_FIXTURE');
  mkdirSync(dir, { recursive: true });
  for (const name of ['2026-w27.svg', 'growth.svg']) writeFileSync(join(dir, name), 'badge');
  const file = join(root, 'manifest');
  execFileSync(process.execPath, ['web/scripts/presentation-manifest.mjs', file], {
    env: { ...process.env, EVIDAXIS_DIST: root },
  });
  assert.equal(readFileSync(file, 'utf8'), createHash('sha256').update('badge').digest('hex') + '  badge/e_FIXTURE/2026-w27.svg\n');
  assert.deepEqual(readdirSync(root).sort(), ['badge', 'manifest']);
  assert.equal(checks.parseManifest(bytes).size, 289705);
});

test('changed and missing baseline bytes are reported without blocking release', () => {
  const audit = checks.immutableAudit(checks.parseManifest(bytes));
  audit.inspect(first.slice(66).trim(), Buffer.from('changed'));
  const { errors, warnings } = audit.finish();
  assert.deepEqual(errors, []);
  assert.match(warnings.join(), /1 changed, 289704 missing/);
  assert.equal(warnings.length, 1);
});

test('the baseline key is the published system and snapshot pair, even on a recaptured Saturday', () => {
  const id = 'e_H6PPP8CA9RR', date = '2026-12-12', sid = '1369d5074de2';
  assert.equal(assetVersion(id, date, sid), 'b1');
  assert.equal(assetVersion(id, date, 'aaaaaaaaaaaa'), 'b2');
  assert.equal(assetVersion('e_FIXTURE', date, sid), 'b2');
  assert.equal(assetVersion('e_357KR6Z8TFG', date, sid), 'b2');
});

test('production guard finds broken dated assets, signal links and missing feeds in a partial build', t => {
  const root = mkdtempSync(join(tmpdir(), 'presentation-guard-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (path, body) => {
    const file = join(root, path);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, typeof body === 'string' ? body : JSON.stringify(body));
  };
  const id = 'e_H6PPP8CA9RR', sid = 'f1f2495d518d';
  const dir = 'dist/e/' + id;
  const entity = { entity_id: id, cohort: 'robotics', sub_niche: 'robotics', axes: {} };
  for (const date of ['2026-07-03', '2026-07-04']) {
    put('data/snapshots/' + date + '/snapshot.json', { snapshot_id: sid, snapshot_date: date, entities: [entity] });
    put('data/snapshots/' + date + '/provenance.json', {});
  }
  put('data/latest.json', { snapshot_date: '2026-07-04' });
  put(dir + '/history-2026-07-04-' + sid + '-b2.csv', 'entity_id,snapshot_id,snapshot_date\n' + id + ',' + sid + ',2026-07-03\n');
  put(dir + '/values-2026-08-01-aaaaaaaaaaaa-b2.csv', 'unexpected');
  const [privateOwner] = JSON.parse(readFileSync('web/src/data/person-free-handles.json')).filter(word => word.length > 4);
  put('dist/' + privateOwner + '/wrong-b2.csv', 'unexpected');
  put(dir + '/feed.json', { items: [{ id: 'event', url: 'https://evidaxis.org/signals/missing-asset/' }] });
  const legacy = first.slice(66).trim();
  put('dist/' + legacy, 'one changed byte');
  put('preload.mjs', `
    import fs from 'node:fs';
    import { syncBuiltinESMExports } from 'node:module';
    const read = fs.readFileSync;
    let reads = 0;
    fs.readFileSync = (file, ...args) => {
      if (String(file).endsWith('${legacy}')) reads++;
      return read(file, ...args);
    };
    syncBuiltinESMExports();
    process.on('exit', () => console.error('legacy reads=' + reads));
  `);
  const result = spawnSync(process.execPath, ['--import', join(root, 'preload.mjs'), 'web/scripts/check-dist.mjs'], {
    env: { ...process.env, EVIDAXIS_DATA_DIR: join(root, 'data'), EVIDAXIS_DIST: join(root, 'dist') }, encoding: 'utf8',
  });
  assert.equal(result.status, 1);
  assert.ok(!result.stderr.includes(privateOwner), 'private asset path printed in CI diagnostics');
  assert.doesNotMatch(result.stderr, /RangeError|TypeError/);
  assert.match(result.stderr, /legacy reads=1\b/);
  assert.match(result.stdout, /presentation probation: 1 changed, 289704 missing/);
  assert.doesNotMatch(result.stderr, /presentation probation/);
  for (const problem of ['missing ai/cohorts/robotics/values-2026-07-03', 'missing charts/e/' + id + '/changes-',
    'identity e/' + id + '/history-2026-07-04', '2 unexpected b2 assets',
    'feed link missing', 'missing e/' + id + '/feed.atom']) {
    assert.ok(result.stderr.includes(problem), problem);
  }
  const unguarded = spawnSync(process.execPath, ['web/scripts/check-dist.mjs'], {
    env: { ...process.env, EVIDAXIS_UNIT_TEST: '1', EVIDAXIS_DATA_DIR: join(root, 'data'), EVIDAXIS_DIST: join(root, 'dist') },
    encoding: 'utf8',
  });
  assert.equal(unguarded.status, 1);
  assert.ok(unguarded.stderr.includes('missing hermetic unit harness'));
});

test('no new b1 addresses can be added outside the publication inventory', () => {
  const audit = checks.immutableAudit(new Map());
  audit.inspect('e/e_FIXTURE/values-aaaaaaaaaaaa-b1.csv', Buffer.from('extra'));
  assert.match(audit.finish().errors.join(), /unexpected/);
});

test('a dated SVG and cohort export cannot be substituted across days', () => {
  const date = '2026-07-03', sid = 'f1f2495d518d', id = 'e_FIXTURE';
  const release = date + '-' + sid + '-b2';
  const chart = { id, date, release, kind: 'chart', block: 'changes' };
  const svg = `<svg data-entity="${id}" data-release="${release}" aria-labelledby="changes-title changes-desc"><desc>captured ${date}.</desc></svg>`;
  assert.ok(checks.matchesAsset(chart, svg));
  assert.ok(!checks.matchesAsset(chart, svg.replace(date, '2026-07-04')));
  const entity = { entity_id: id, cohort: 'group', momentum: -1, percentile: 45, openalex_work_ids: ['work'],
    axes: { github_commit_velocity: { recent_weekly_commits: 1.5, stars_not_scored: 25467 },
      openalex_citation_momentum: { total_citations: 17 }, deps_direct_dependents_momentum: { latest: 0 } } };
  const cohort = { date, sid, kind: 'cohort', cohort: 'group', snapshot: { entities: [entity] } };
  const labels = `entity_id,snapshot_date,snapshot_id\n${id},${date},${sid}\n`;
  const csv = `entity_id,snapshot_date,snapshot_id,commits_per_week,citing_works,direct_dependents,stars,momentum,percentile\n${id},${date},${sid},1.5,17,0,25467,-1,45\n`;
  assert.ok(checks.matchesAsset(cohort, csv));
  assert.ok(!checks.matchesAsset(cohort, labels));
  assert.ok(!checks.matchesAsset(cohort, csv.replace(date, '2026-07-04')));
  assert.ok(!checks.matchesAsset(cohort, csv.replace('stars,', 'stars,stars,').replace('25467,', '25487,25467,')));
  const unranked = { ...cohort, snapshot: { entities: [{ ...entity, percentile: null }] } };
  assert.ok(checks.matchesAsset(unranked, csv.replace(',45\n', ',\n')));
  assert.ok(!checks.matchesAsset(unranked, csv.replace(',45\n', '\n')));
  for (const value of ['1.5', '17', '0', '25467', '-1', '45']) {
    assert.ok(!checks.matchesAsset(cohort, csv.replace(',' + value, ',99999')), value);
  }
});

test('both feeds require observation and signal identities from the current projection', () => {
  const id = 'e_357KR6Z8TFG';
  for (const event of [`https://evidaxis.org/e/${id}/#observation-2026-12-12`, 'https://evidaxis.org/signals/missing/']) {
    for (const [ext, body] of [['json', '{"items":[]}'], ['atom', '<feed></feed>']]) {
      assert.match(checks.checkFeedLinks('', body, 'e/' + id + '/feed.' + ext, [], [event]).join(), /published event ID missing/);
    }
  }
});

test('CSV quoting is confined to entire fields and empty records are invalid', () => {
  const head = 'metric,value\r\n';
  const valid = head + '"line, ""one""\r\ntwo","25467"\r\n';
  assert.deepEqual(csvRows(valid), [{ metric: 'line, "one"\r\ntwo', value: '25467' }]);
  for (const bad of ['stars,25""467', 'stars,"25"467', 'stars,"25467', ',', ',,', '"",""', '']) {
    assert.deepEqual(csvRows(valid + bad + '\r\n'), [], JSON.stringify(bad));
  }
  assert.deepEqual(csvRows(valid + '""'), []);
});
