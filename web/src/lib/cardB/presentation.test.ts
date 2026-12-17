import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { csvRows } from '../../../scripts/csv-rows.mjs';
import { archiveEntityById, snapshotByDate } from '../archive';
import { assetReleases, bRecords, cardBFor } from './context';
import { chartsFor } from './charts';
import { productionManifest } from './published.mjs';
import { historyCSV, systemAtom, systemFeed, valuesCSV } from './exports';
import * as entityRoute from '../../pages/e/[id]/[asset]';
import * as chartRoute from '../../pages/charts/e/[id]/[asset].svg';
import * as cohortRoute from '../../pages/ai/cohorts/[cohort]/[asset].csv';
import { legacyReleaseId, modelCacheKey, presentationReleaseId } from './config';

const id = 'f1f2495d518d';

it('freezes b1 availability while the card and current b2 report the latest observation', () => {
  const record = archiveEntityById.get('e_H6PPP8CA9RR')!;
  const current = { ...record, latestSnapshot: '2026-12-19', lastSeenSnapshot: '2026-12-19', recordStatus: 'measured' as const };
  const b1 = cardBFor(current, 'b1');
  const b2 = { ...cardBFor(current, 'b2'), date: '2026-12-19' };
  expect(b1.availability).toMatchObject({ state: 'measured', latest_snapshot: '2026-12-19', last_measured: '2026-12-19' });
  for (const body of [valuesCSV(b1), historyCSV(b1)]) {
    const rows = csvRows(body);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row).toMatchObject({ record_status: 'absence_unexplained', latest_snapshot: '2026-12-12', last_measured: record.lastSeenSnapshot });
  }
  for (const body of [valuesCSV(b2), historyCSV(b2)]) {
    const rows = csvRows(body);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row).toMatchObject({ record_status: 'measured', latest_snapshot: '2026-12-19', last_measured: '2026-12-19' });
  }
});

describe('presentation release keys', () => {
  it('keeps the legacy b1 key free of a date', () => {
    expect(legacyReleaseId(id)).toBe(`${id}-b1`);
    expect(legacyReleaseId(id)).not.toContain('2026-07-03');
  });
  it('puts the snapshot date in the new key so the two July dates differ', () => {
    const july3 = presentationReleaseId('2026-07-03', id);
    const july4 = presentationReleaseId('2026-07-04', id);
    expect(july3).toBe('2026-07-03-f1f2495d518d-b2');
    expect(july4).toBe('2026-07-04-f1f2495d518d-b2');
    expect(july3).not.toBe(july4);
  });
  it('includes the date, the system and the presentation version in the model key', () => {
    const entity = 'e_H6PPP8CA9RR';
    const a = modelCacheKey(entity, '2026-07-03', id);
    const b = modelCacheKey(entity, '2026-07-04', id);
    expect(a).not.toBe(b);
    expect(a).toContain(entity);
    expect(a).toContain('2026-07-03');
    expect(a).toContain('b1');
  });
});

it('gives dated cohort CSVs the immutable export lifetime', () => {
  const { headers } = JSON.parse(readFileSync(new URL('../../../vercel.json', import.meta.url), 'utf8'));
  const rule = headers.find((r: any) => r.source.startsWith('/ai/cohorts/'));
  expect(rule?.headers).toContainEqual({ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' });
  expect(new RegExp('^' + rule.source.replace(':cohort', '[^/]+').replace(':file', '') + '$')
    .test('/ai/cohorts/robotics-embodied/values-2026-07-03-f1f2495d518d-b2.csv')).toBe(true);
});

it('keeps one legacy address and dates both releases for another published collision', () => {
  const record = archiveEntityById.get('e_H6PPP8CA9RR')!;
  const earlier = snapshotByDate.get('2026-10-10')!;
  const sid = record.snapshot.snapshot_id;
  const original = earlier.snapshot_id;
  try {
    earlier.snapshot_id = sid;
    const dated = [earlier, record.snapshot].map(s => presentationReleaseId(s.snapshot_date, sid));
    const releases = assetReleases().filter(r => r.record.entity.entity_id === record.entity.entity_id
      && r.record.snapshot.snapshot_id === sid);
    expect(releases.map(r => r.release)).toEqual([legacyReleaseId(sid), ...dated]);
    const model = cardBFor(record);
    expect(model.release).toBe(dated[1]);
    const items = systemFeed(model).items.filter(item => item.id.includes(sid));
    expect(items.map(i => i.url)).toEqual(dated.toReversed().map(r => model.url + 'values-' + r + '.csv'));
    expect(items[1].id).toBe(model.url + '#reading-' + legacyReleaseId(sid));
  } finally {
    earlier.snapshot_id = original;
  }
});

it('uses the same dated release for the card, feeds, downloads and charts on a recaptured Saturday', async () => {
  const record = archiveEntityById.get('e_H6PPP8CA9RR')!;
  const snapshot = record.snapshot;
  const original = snapshot.snapshot_id;
  expect(cardBFor(record).release).toBe(legacyReleaseId(original));
  const all = bRecords.splice(0);
  try {
    bRecords.push(record);
    snapshot.snapshot_id = 'aaaaaaaaaaaa';
    const release = presentationReleaseId(snapshot.snapshot_date, snapshot.snapshot_id);
    const m = cardBFor(record);
    expect(m.release).toBe(release);
    const paths = entityRoute.getStaticPaths();
    for (const url of [m.valuesUrl, m.historyUrl]) {
      const path = paths.find(p => m.path + p.params.asset === url)!;
      expect(path).toBeDefined();
      expect(await (await entityRoute.GET(path as any)).text()).toContain(snapshot.snapshot_id);
    }
    expect(paths.some(p => p.params.asset.endsWith(snapshot.snapshot_id + '-b1.csv'))).toBe(false);
    expect(cohortRoute.getStaticPaths().some(p => '/ai/cohorts/' + p.params.cohort + '/' + p.params.asset + '.csv' === m.nicheCsv)).toBe(true);
    expect(chartRoute.getStaticPaths().some(p => p.params.asset === 'changes-' + release)).toBe(true);
    const url = m.url + 'values-' + release + '.csv';
    expect(systemFeed(m).items.find(i => i.id.endsWith('#reading-' + release))?.url).toBe(url);
    expect(systemAtom(m)).toContain(`href="${url}"`);
  } finally {
    snapshot.snapshot_id = original;
    bRecords.splice(0, bRecords.length, ...all);
  }
});

it('keeps the published July 4 niche comparison in a legacy b1 file whose own reading is July 3', async () => {
  // The legacy address shows the July 3 reading of this system against the
  // niche model of its legacy cohort CSV (July 4), as published. The dated
  // b2 files compare each date with its own niche.
  const LEROBOT = 'e_H6PPP8CA9RR';
  const legacy = assetReleases().filter(r => r.version === 'b1' && r.record.snapshot.snapshot_id === id);
  const row = legacy.find(r => r.record.entity.entity_id === LEROBOT)!;
  expect(row.record.snapshot.snapshot_date).toBe('2026-07-03');
  const path = entityRoute.getStaticPaths().find(p => p.params.id === LEROBOT && p.params.asset === `values-${id}-b1.csv`)!;
  const stars = (csv: string) => csvRows(csv).find((r: Record<string, string>) => r.metric === 'stars');
  expect(stars(await (await entityRoute.GET(path as any)).text())).toMatchObject({ period: '2026-07-03', value: '25467', niche_median: '6553', n: '13' });
  const b2 = cardBFor(row.record, 'b2');
  expect(b2.readings.find(r => r.key === 'stars')).toMatchObject({ value: 25467, median: 6548, n: 13 });
  // Every b1 file of the pair shares the model its niche's legacy cohort CSV carries.
  const cohorts = cohortRoute.getStaticPaths().filter(p => p.params.asset === `values-${id}-b1`);
  expect(cohorts.length).toBeGreaterThan(0);
  for (const cohort of cohorts) {
    const csv = csvRows(await (await cohortRoute.GET(cohort as any)).text());
    expect(new Set(csv.map((r: Record<string, string>) => r.snapshot_date))).toEqual(new Set(['2026-07-04']));
    for (const { record } of legacy.filter(r => r.record.entity.sub_niche === cohort.params.cohort)) {
      const m = cardBFor(record, 'b1');
      expect(m.peers.map(p => [p.id, p.stars]), record.entity.entity_id).toEqual(csv.map((r: Record<string, string>) => [r.entity_id, r.stars === '' ? null : +r.stars]));
    }
  }
});

it('emits and links a legacy b1 chart only if the reviewed inventory has it', () => {
  // A replay can make a block eligible after publication, for example two
  // reconstructed or daily points. The immutable b1 address never gains it.
  const inventory = productionManifest();
  const row = assetReleases().find(r => r.version === 'b1' && r.record.snapshot.snapshot_id === id
    && r.record.entity.entity_id === 'e_H6PPP8CA9RR')!;
  const daily = [{ period: '2026-07-01', value: 60 }, { period: '2026-07-02', value: 69 }];
  const b1 = { ...cardBFor(row.record, 'b1'), dailySeries: daily };
  expect(inventory.has(`charts/e/e_H6PPP8CA9RR/daily-${id}-b1.svg`)).toBe(false);
  const charts = chartsFor(b1);
  expect(charts.daily).toBeUndefined();
  expect(Object.keys(charts).length).toBeGreaterThan(0);
  for (const chart of Object.values(charts)) expect(inventory.has(chart.url.slice(1)), chart.url).toBe(true);
  // The dated release still shows every eligible block.
  expect(chartsFor({ ...cardBFor(row.record, 'b2'), dailySeries: daily }).daily).toBeDefined();
  for (const path of chartRoute.getStaticPaths().filter(p => p.params.asset.endsWith('-b1'))) {
    expect(inventory.has(`charts/e/${path.params.id}/${path.params.asset}.svg`), path.params.asset).toBe(true);
  }
});
