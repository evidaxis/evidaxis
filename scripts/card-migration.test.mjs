import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { FORMER_A_MIGRATION, transitions } from '../web/src/lib/cardB/presentation.mjs';
import { datedAudit } from '../web/scripts/presentation-checks.mjs';

// P8a: robots, the JSON decision, sitemap membership and lastmod of a converted
// A card must agree in the built site. check-dist runs on a one-card build.
const id = 'e_A466AX07Z8F';
const canonical = `https://evidaxis.org/e/${id}/`;
const seen = '2026-12-12';
const reading = (key, value) => ({ entity_id: id, key, value, source: 'https://api.github.com/repositories/1', date: seen });
const measured = {
  display: { template: 'B', answer: 'Fixture system has 42 stars against a niche median of 7.', niche_assigned: true,
    answer_comparison: { key: 'stars', median: 7, n: 3, rendered_value: '42' } },
  readings: [reading('stars', 42), reading('commits', 3)],
  indexability: { indexable: true, reason: 'measured_with_niche_comparator', lastmod: FORMER_A_MIGRATION.released },
};
// An assigned-niche card with one measured value: no number, no median, noindex.
const insufficient = {
  display: { template: 'B', answer: 'Fixture system has no second dated reading in this snapshot.', niche_assigned: true, answer_comparison: null },
  readings: [reading('commit_series', [1, 2])],
  indexability: { indexable: false, reason: 'fewer_than_two_measurements', lastmod: FORMER_A_MIGRATION.released },
};
const entry = (lastmod, gap = '') => `<url>${gap}<loc>${canonical}</loc>${gap}<lastmod>${lastmod}T00:00:00.000Z</lastmod>${gap}</url>`;

function errorsFor({ card = measured, robots = 'index, follow', sitemap = entry(FORMER_A_MIGRATION.released), images = '', published, pattern = /indexab|sitemap|robots|canonical/ } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'card-migration-'));
  const put = (path, body) => {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), typeof body === 'string' ? body : JSON.stringify(body));
  };
  try {
    const entity = { entity_id: id, name: 'Fixture system', cohort: 'robotics', sub_niche: 'robotics', axes: {} };
    put('data/snapshots/' + seen + '/snapshot.json', { snapshot_id: '1369d5074de2', snapshot_date: seen, entities: [entity] });
    put('data/snapshots/' + seen + '/provenance.json', {});
    put('data/latest.json', { snapshot_date: seen });
    put('dist/e/' + id + '.json', { entity: { entity_id: id, name: 'Fixture system' }, canonical, last_seen_snapshot: seen, ...card,
      indexability: published ?? card.indexability });
    put('dist/e/' + id + '/index.html', `<html><head><title>t</title><link rel="canonical" href="${canonical}"><meta name="robots" content="${robots}"></head>`
      + `<body><article data-card-b><p data-b-answer>${card.display.answer}</p></article></body></html>`);
    put('dist/sitemap-0.xml', `<urlset>\n${sitemap}\n</urlset>`);
    put('dist/sitemap-card-b-images.xml', `<urlset>${images}</urlset>`);
    const result = spawnSync(process.execPath, ['web/scripts/check-dist.mjs'], {
      env: { ...process.env, EVIDAXIS_DATA_DIR: join(root, 'data'), EVIDAXIS_DIST: join(root, 'dist') }, encoding: 'utf8',
    });
    return result.stderr.split('\n').filter(line => pattern.test(line) && line.includes(id));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('a converted card agrees across robots, JSON decision, sitemap membership and release lastmod', () => {
  assert.deepEqual(errorsFor({}), []);
  // Formatting whitespace inside a sitemap entry changes nothing.
  assert.deepEqual(errorsFor({ sitemap: entry(FORMER_A_MIGRATION.released, '\n  ') }), []);
  assert.deepEqual(errorsFor({ sitemap: entry(FORMER_A_MIGRATION.released, '<!--<loc>https://evidaxis.org/e/other/</loc>-->') }), []);
});

test('check-dist rejects a converted card whose sitemap keeps the old lastmod', () => {
  assert.match(errorsFor({ sitemap: entry(seen) }).join('\n'), /sitemap lastmod 2026-12-12T00:00:00.000Z differs from/);
});

test('check-dist rejects robots and a published decision that disagree with the evidence', () => {
  assert.match(errorsFor({ robots: 'noindex, follow' }).join('\n'), /indexable record must set robots index, follow/);
  const published = { indexable: false, reason: 'fewer_than_two_measurements', lastmod: FORMER_A_MIGRATION.released };
  assert.match(errorsFor({ published }).join('\n'), /published indexability disagrees/);
});

test('an assigned-niche card without two measurements stays published with noindex and passes the build audit', () => {
  const pattern = /indexab|sitemap|robots|canonical|median comparator|measured number/;
  assert.deepEqual(errorsFor({ card: insufficient, robots: 'noindex, follow', sitemap: '', pattern }), []);
  // Listing it anywhere, also in a formatted entry or the image sitemap, fails.
  for (const options of [{ sitemap: entry(seen, '\n  ') }, { sitemap: '', images: `<url>\n<loc>${canonical}</loc><image:image><image:loc>https://evidaxis.org/x.svg</image:loc></image:image></url>` },
    { sitemap: '', images: `<url><!--page--><loc>${canonical}</loc><image:image><image:loc>https://evidaxis.org/x.svg</image:loc></image:image></url>` },
    { sitemap: '', images: `<url><!--<loc>https://evidaxis.org/e/other/</loc>--><loc>${canonical}</loc></url>` }]) {
    assert.match(errorsFor({ card: insufficient, robots: 'noindex, follow', ...options, pattern }).join('\n'), /must be absent from every sitemap/);
  }
});

test('the dated audit keeps the transition gap event of a former A absent at the transition', t => {
  const root = mkdtempSync(join(tmpdir(), 'ev-gap-'));
  const former = 'e_FIXTURE', sid = '0123456789ab', base = `https://evidaxis.org/e/${former}/`;
  const [measuredOn, transition, later] = ['2026-12-05', '2026-12-12', '2026-12-19'];
  t.after(() => { rmSync(root, { recursive: true, force: true }); transitions.delete(former); });
  transitions.set(former, transition);
  const archive = [measuredOn, transition, later].map(date => {
    mkdirSync(join(root, 'snapshots', date), { recursive: true });
    writeFileSync(join(root, 'snapshots', date, 'provenance.json'), '{}');
    return { date, snapshot: { snapshot_id: date === measuredOn ? sid : 'ffffffffffff', snapshot_date: date, captured_at: date + 'T09:00:00Z',
      entities: date === measuredOn ? [{ entity_id: former, axes: {} }] : [] } };
  });
  mkdirSync(join(root, 'e', former), { recursive: true });
  writeFileSync(join(root, 'e', former, 'index.html'), '');
  mkdirSync(join(root, 'snapshots', measuredOn), { recursive: true });
  writeFileSync(join(root, 'snapshots', measuredOn, 'snapshot.json'), '{}');
  const reading = { id: base + '#reading-' + measuredOn + '-' + sid + '-b2', url: `https://evidaxis.org/snapshots/${measuredOn}/snapshot.json`,
    title: measuredOn, date_published: measuredOn + 'T09:00:00Z', _evidaxis: { release_id: measuredOn + '-' + sid + '-b2',
      values: { commits: null, citations: null, dependents: null, stars: null, weekly_commits: [], citations_by_year: null, daily_dependents: null } } };
  const gap = { id: base + '#observation-' + transition, url: base, title: 'gap', date_published: transition + 'T00:00:00Z' };
  for (const [items, missing] of [[[reading, gap], false], [[reading], true]]) {
    const audit = datedAudit(archive, root, root);
    audit.inspect(`e/${former}/feed.json`, JSON.stringify({ items }));
    const errors = audit.finish().filter(e => e.endsWith(`e/${former}/feed.json`));
    assert.deepEqual(errors, missing ? [`presentation: published event ID missing e/${former}/feed.json`] : []);
  }
});

test('the H check compares all 48 protected shells with the earlier build and never with itself', t => {
  const root = mkdtempSync(join(tmpdir(), 'ev-shells-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const { pairs } = JSON.parse(readFileSync('web/src/data/canary-assignment.json', 'utf8'));
  const shells = pairs.flatMap(p => [p.control, p.treatment]).map(url => new URL(url).pathname.split('/')[2]);
  for (const shell of shells) {
    mkdirSync(join(root, 'dist', 'e', shell), { recursive: true });
    writeFileSync(join(root, 'dist', 'e', shell, 'index.html'), 'page ' + shell);
    writeFileSync(join(root, 'dist', 'e', shell + '.json'), '{}');
  }
  const run = (...args) => spawnSync(process.execPath, ['web/scripts/a-half-hashes.mjs', ...args],
    { env: { ...process.env, EVIDAXIS_DIST: join(root, 'dist') }, encoding: 'utf8' });
  const before = join(root, 'before.sha256'), after = join(root, 'after.sha256');
  assert.equal(run(before).status, 0);
  assert.equal(readFileSync(before, 'utf8').trimEnd().split('\n').length, 96);
  assert.equal(run(after, '--compare', before).status, 0);
  writeFileSync(join(root, 'dist', 'e', shells[0], 'index.html'), 'changed');
  const drift = run(after, '--compare', before);
  assert.equal(drift.status, 1);
  assert.match(drift.stderr, new RegExp('protected shell changed or missing: e/' + shells[0] + '/index.html'));
  // Comparing a list with itself, also through a link, would refresh the baseline and hide the change.
  const kept = readFileSync(before, 'utf8');
  const link = join(root, 'link.sha256');
  symlinkSync(before, link);
  for (const output of [before, link]) {
    const self = run(output, '--compare', before);
    assert.notEqual(self.status, 0);
    assert.match(self.stderr, /must name the earlier list/);
  }
  assert.equal(readFileSync(before, 'utf8'), kept);
});
