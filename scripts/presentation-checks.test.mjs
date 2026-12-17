import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs, { mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { transitions } from '../web/src/lib/cardB/presentation.mjs';
import { datedAudit, checkFeedLinks, immutableAudit, parseManifest } from '../web/scripts/presentation-checks.mjs';

test('presentation checks protect bytes, dated CSVs, and feed targets', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'evidaxis-presentation-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const entity = { entity_id: 'e_H6PPP8CA9RR', sub_niche: 'robotics', axes: { github_commit_velocity: { stars_not_scored: 42 } } };
  const date = '2026-07-03';
  const release = `${date}-f1f2495d518d-b2`;
  const dir = join(root, 'e', entity.entity_id);
  mkdirSync(dir, { recursive: true });
  const legacy = 'values-f1f2495d518d-b1.csv';
  const original = 'legacy bytes\n';
  const hash = createHash('sha256').update(original).digest('hex');
  const manifest = join(root, 'manifest.sha256');
  writeFileSync(manifest, `${hash}  e/${entity.entity_id}/${legacy}\n`);
  writeFileSync(join(dir, legacy), process.env.P3_MUTATION === 'byte' ? original + 'x' : original);
  const id = entity.entity_id;
  const metrics = ['commits', 'citations', 'dependents', 'daily', 'stars', 'commit_series', 'citation_series', 'dependents_series'];
  const captured = date + 'T09:00:00Z';
  // The only reading spans one history row, so its 52-week range is [42, 42].
  const values = 'entity_id,release_id,metric,period,value,niche_median,n,captured_date,record_status,latest_snapshot,last_measured,range_52w_min,range_52w_max,previous_reading,delta_4w,delta_26w,niche_p25,niche_p75\n'
    + metrics.map(key => {
      const period = key === 'daily' ? 'not captured' : date;
      return [id, release, key, period, key === 'stars' ? 42 : '', key === 'stars' ? 42 : '',
        key === 'stars' ? 1 : 0, period, 'measured', date, date, key === 'stars' ? 42 : '', key === 'stars' ? 42 : '', '', '', '', '', ''].join(',');
    }).join('\n');
  const history = 'entity_id,snapshot_id,snapshot_date,record_status,latest_snapshot,last_measured,commits_per_week,citing_works,direct_dependents,stars,captured_at,dependents_partition,daily_dependents_unscored,daily_dependents_date\n'
    + `${id},f1f2495d518d,${date},measured,${date},${date},,,,42,${captured},,,\n`;
  const url = `https://evidaxis.org/e/${id}/${process.env.P3_MUTATION === 'feed' ? 'missing.csv' : legacy}`;
  const audit = immutableAudit(parseManifest(readFileSync(manifest), true));
  audit.inspect(`e/${id}/${legacy}`, readFileSync(join(dir, legacy)));
  assert.deepEqual(audit.finish(), { warnings: [], errors: [] });
  const valuesPath = `e/${id}/values-${release}.csv`;
  writeFileSync(join(root, valuesPath), values);
  const path = `e/${id}/history-${release}.csv`;
  if (process.env.P3_MUTATION !== 'csv') writeFileSync(join(root, path), history);
  const snapshot = { snapshot_id: 'f1f2495d518d', snapshot_date: date, captured_at: captured, entities: [entity] };
  mkdirSync(join(root, 'snapshots', date), { recursive: true });
  writeFileSync(join(root, 'snapshots', date, 'provenance.json'), '{}');
  const dated = datedAudit([{ date, snapshot }], root, root);
  for (const file of readdirSync(dir)) dated.inspect(`e/${id}/${file}`, readFileSync(join(dir, file), 'utf8'));
  assert.deepEqual(dated.finish().filter(error => error.includes(path) || error.includes(valuesPath)), []);
  // A previous reading, range or delta from another cutoff is a wrong identity.
  for (const column of ['range_52w_max', 'previous_reading', 'delta_4w']) {
    const header = values.split('\n')[0].split(','), at = header.indexOf(column);
    const mutated = values.split('\n').map(line => line.includes(',stars,')
      ? line.split(',').map((cell, i) => i === at ? '41' : cell).join(',') : line).join('\n');
    const audit = datedAudit([{ date, snapshot }], root, root);
    audit.inspect(valuesPath, mutated);
    assert.ok(audit.finish().includes('presentation: wrong identity ' + valuesPath), column);
  }
  assert.deepEqual(checkFeedLinks(root, JSON.stringify({ items: [{ id, url }] }), 'e/e_FIXTURE/feed.json'), []);
});

test('resolves relative, mistyped and Atom destinations and requires a directory index', t => {
  const root = mkdtempSync(join(tmpdir(), 'ev-links-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'signals', 'empty'), { recursive: true });
  for (const url of ['../absent', '/sgnals/absent', '/signals/empty/', '/%zz']) {
    const json = JSON.stringify({ items: [{ id: 'item', url }] });
    const atom = `<feed><entry><id>item</id><link href="${url}"/></entry></feed>`;
    assert.ok(checkFeedLinks(root, json, 'e/e_FIXTURE/feed.json').length, url);
    assert.ok(checkFeedLinks(root, atom, 'e/e_FIXTURE/feed.atom').length, url);
  }
});

test('both feeds bind retained and new readings to their exact observation, including pre-transition snapshots', t => {
  const root = mkdtempSync(join(tmpdir(), 'ev-dates-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const sid = 'f1f2495d518d';
  const first = '2026-07-03-' + sid + '-b2', second = '2026-07-04-' + sid + '-b2';
  const snapshot = 'https://evidaxis.org/snapshots/2026-07-03/snapshot.json';
  for (const id of ['e_H6PPP8CA9RR', 'e_FIXTURE']) {
    const base = 'https://evidaxis.org/e/' + id + '/';
    const values = release => base + 'values-' + release + '.csv';
    for (const url of [values(first), values(second), snapshot]) {
      const file = join(root, new URL(url).pathname);
      mkdirSync(join(file, '..'), { recursive: true });
      writeFileSync(file, 'present');
    }
    for (const ext of ['json', 'atom']) {
      const event = (key, url, date) => checkFeedLinks(root, ext === 'json'
        ? JSON.stringify({ items: [{ id: base + '#reading-' + key, url, title: date }] })
        : `<feed><entry><id>${base}#reading-${key}</id><title>${date}</title><link href="${url}"/></entry></feed>`,
        'e/' + id + '/feed.' + ext);
      if (id === 'e_H6PPP8CA9RR') {
        assert.deepEqual(event(sid + '-b1', values(first), '2026-07-03'), []);
        assert.match(event(sid + '-b1', values(second), '2026-07-03').join(), /destination/);
        continue;
      }
      assert.deepEqual(event(second, values(second), '2026-07-04'), []);
      assert.match(event(second, values(first), '2026-07-04').join(), /destination/);
      try {
        transitions.set(id, '2026-12-12');
        assert.deepEqual(event(first, snapshot, '2026-07-03'), []);
        assert.match(event(first, values(first), '2026-07-03').join(), /destination/);
      } finally {
        transitions.delete(id);
      }
    }
  }
});

test('dated audit parses each history once but applies both capture cutoffs', t => {
  const root = mkdtempSync(join(tmpdir(), 'ev-history-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const id = 'e_H6PPP8CA9RR';
  const entity = { entity_id: id, sub_niche: 'robotics', axes: {} };
  const archive = ['2026-07-03', '2026-07-04'].map(date => {
    mkdirSync(join(root, 'snapshots', date), { recursive: true });
    writeFileSync(join(root, 'snapshots', date, 'provenance.json'), '{}');
    return { date, snapshot: { snapshot_id: 'f1f2495d518d', snapshot_date: date, period: date, entities: [entity] } };
  });
  mkdirSync(join(root, 'observations/backfill'), { recursive: true });
  const file = join(root, 'observations/backfill', id + '.backfill.jsonl');
  writeFileSync(file, archive.map(({ date }) => JSON.stringify({ period: date, reconstructable: true, signal: 'github_commit_velocity_weekly' })).join('\n'));
  const read = t.mock.method(fs, 'readFileSync');
  syncBuiltinESMExports();
  try {
    const errors = datedAudit(archive, root, root).finish();
    assert.equal(read.mock.calls.filter(c => c.arguments[0] === file).length, 1);
    assert.equal(errors.filter(e => e.includes('/backfill-')).length, 1);
    assert.ok(errors.some(e => e.includes('/backfill-2026-07-04')));
  } finally {
    read.mock.restore();
    syncBuiltinESMExports();
  }
});

test('a second ambiguous ID requires both dated downloads and all changes confined to series', t => {
  const root = mkdtempSync(join(tmpdir(), 'ev-ambiguous-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const id = 'e_H6PPP8CA9RR', sid = '1369d5074de2';
  const base = 'https://evidaxis.org/e/' + id + '/';
  mkdirSync(join(root, 'e', id), { recursive: true });
  const archive = ['2026-12-12', '2026-12-19', '2026-12-26'].map((date, i) => {
    const dir = join(root, 'snapshots', date);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'provenance.json'), JSON.stringify({ github_weekly_raw: { [id]: i ? [1, 0] : [0, 1] } }));
    writeFileSync(join(root, 'e', id, `values-${date}-${sid}-b2.csv`), 'present');
    const entity = { entity_id: id, axes: { openalex_citation_momentum: { by_year: { 2026: i === 2 ? 1 : 0 } } } };
    return { date, snapshot: { snapshot_id: sid, snapshot_date: date, captured_at: date, entities: [entity] } };
  });
  const items = archive.map(({ date }, i) => ({
    title: date, id: base + '#reading-' + (i ? date + '-' + sid + '-b2' : sid + '-b1'),
    url: base + 'values-' + date + '-' + sid + '-b2.csv', date_published: date,
    _evidaxis: { release_id: date + '-' + sid + '-b2', values: { commits: null, citations: null, dependents: null, stars: null,
      weekly_commits: i ? [1, 0] : [0, 1], citations_by_year: { 2026: i === 2 ? 1 : 0 }, daily_dependents: null } },
  }));
  for (const omit of [-1, 1, 2]) {
    const audit = datedAudit(archive, root, root);
    audit.inspect(`e/${id}/feed.json`, JSON.stringify({ items: items.filter((_, i) => i !== omit) }));
    const errors = audit.finish();
    for (const { date } of archive) assert.ok(errors.includes(`presentation: missing e/${id}/values-${date}-${sid}-b2.csv`));
    assert.deepEqual(errors.filter(e => e.endsWith('/feed.json')), omit < 0 ? [] : [`presentation: published reading ID missing e/${id}/feed.json`]);
  }
  // The identity and destination of December 26 with the payload, release or
  // capture time of December 19 is a substituted reading.
  for (const field of ['_evidaxis', 'date_published']) {
    const audit = datedAudit(archive, root, root);
    audit.inspect(`e/${id}/feed.json`, JSON.stringify({ items: items.map((item, i) => i === 2 ? { ...item, [field]: items[1][field] } : item) }));
    assert.deepEqual(audit.finish().filter(e => e.endsWith('/feed.json')), [`presentation: wrong reading payload e/${id}/feed.json`], field);
  }
});
