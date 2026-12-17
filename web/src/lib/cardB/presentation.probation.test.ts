import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ambiguousSnapshotIds, archiveEntityById, entityUniverse, snapshotByDate, snapshots } from '../archive';
import { dataPath } from '../data-path';
import { HEADLINE_EXPERIMENT, isTemplateB, presentsTemplateB } from './policy.mjs';
import { buildCardB } from './build';
import { assetReleases, datedAssetRecords, bRecords, cardBFor, contextFor } from './context';
import { presentationReleaseId } from './config';
import { sha256 } from './published.mjs';
import { FORMER_A_MIGRATION, baselineDate, releaseDate, transitionOf } from './presentation.mjs';
import { getStaticPaths, GET } from '../../pages/e/[id]/[asset]';
import * as chartRoute from '../../pages/charts/e/[id]/[asset].svg';
import * as cohortRoute from '../../pages/ai/cohorts/[cohort]/[asset].csv';
import { datedAudit, matchesAsset } from '../../../scripts/presentation-checks.mjs';
import { historyCSV, systemFeed, systemAtom, valuesCSV } from './exports';
import { csvRows } from '../../../scripts/csv-rows.mjs';

const COLLISION = 'f1f2495d518d';
const LEROBOT = 'e_H6PPP8CA9RR';

function stars(date: string) {
  const snap = JSON.parse(readFileSync(join(dataPath('snapshots'), date, 'snapshot.json'), 'utf8'));
  const entity = snap.entities.find((row: { entity_id: string }) => row.entity_id === LEROBOT);
  return entity.axes.github_commit_velocity.stars_not_scored as number;
}

describe('July snapshot_id collision', () => {
  it('separates all dates for every ambiguous id, including the July pair', () => {
    const ambiguous = ambiguousSnapshotIds();
    expect(ambiguous.get(COLLISION)).toEqual(expect.arrayContaining(['2026-07-03', '2026-07-04']));
    for (const sid of new Set(snapshots.map(s => s.snapshot_id))) {
      const dates = snapshots.filter(s => s.snapshot_id === sid).map(s => s.snapshot_date);
      expect(ambiguous.get(sid)).toEqual(dates.length > 1 ? dates : undefined);
      expect(new Set(dates.map(date => presentationReleaseId(date, sid))).size).toBe(dates.length);
    }
  });

  it('does not mint a dated file for former A and keeps one legacy b1 path', async () => {
    const dated = datedAssetRecords().filter(r => r.snapshot.snapshot_id === COLLISION);
    expect(dated.length).toBeGreaterThan(0);
    expect(dated.every(r => isTemplateB(r.entity.entity_id))).toBe(true);
    const le = dated.filter(r => r.entity.entity_id === LEROBOT).map(r => r.snapshot.snapshot_date).sort();
    expect(le).toEqual(snapshots.filter(s => s.snapshot_id === COLLISION && s.entities.some(e => e.entity_id === LEROBOT))
      .map(s => s.snapshot_date));
    expect(le).toEqual(expect.arrayContaining(['2026-07-03', '2026-07-04']));
    const paths = getStaticPaths().filter(p => p.params.id === LEROBOT && p.params.asset === `values-${COLLISION}-b1.csv`);
    expect(paths).toHaveLength(1);
    expect(await (await GET(paths[0] as any)).text()).toContain(',stars,2026-07-03,25467,');
  });

  it('stores different star counts under different release ids and points the feed at both files', () => {
    const models = ['2026-07-03', '2026-07-04'].map(date => {
      const record = datedAssetRecords().find(r => r.entity.entity_id === LEROBOT && r.snapshot.snapshot_date === date)!;
      const release = presentationReleaseId(date, COLLISION);
      const model = cardBFor(record, 'b2');
      expect(valuesCSV(model)).toContain(`,${release},stars,${date},${stars(date)},`);
      return model;
    });
    expect(models[0].release).not.toBe(models[1].release);
    expect(models.map(m => m.medians.stars.value)).toEqual([7019, 7023.5]);
    const feed = systemFeed(models[1]);
    const readingIds = feed.items.map(item => item.id).filter(id => id.includes(COLLISION));
    expect(new Set(readingIds).size).toBe(readingIds.length);
    expect(readingIds.some(id => id.includes('-b1'))).toBe(true);
    expect(readingIds.some(id => id.includes('-b2'))).toBe(true);
    for (const item of feed.items) {
      if (!item.url.includes('/values-')) continue;
      expect(item.url).toMatch(/values-(?:[0-9a-f]{12}-b1|\d{4}-\d{2}-\d{2}-[0-9a-f]{12}-b2)\.csv$/);
    }
  });
});

it('keeps the published bytes and July 4 niche comparisons of the legacy July b1 files', () => {
  // Recorded in governance/ERRATUM-2026-12-16-july-presentation.md and matched to the public file.
  const legacy = assetReleases().filter(r => r.version === 'b1' && r.record.snapshot.snapshot_id === COLLISION);
  const le = cardBFor(legacy.find(r => r.record.entity.entity_id === LEROBOT)!.record, 'b1');
  expect(sha256(valuesCSV(le))).toBe('085e2a7cc05e5d0ba1c455b078bce60f609ba17903686626da61beda647038a4');
  // Derived from the July 4 snapshot file, independently of the card cache.
  const july4 = JSON.parse(readFileSync(join(dataPath('snapshots'), '2026-07-04', 'snapshot.json'), 'utf8'));
  const median = (values: number[]) => {
    const v = values.filter(Number.isFinite).sort((a, b) => a - b), mid = Math.floor(v.length / 2);
    return v.length ? String(v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2) : '';
  };
  const dates = new Set<string>();
  for (const { record } of legacy) {
    dates.add(record.snapshot.snapshot_date);
    const peers = july4.entities.filter((e: { cohort: string }) => e.cohort === record.entity.cohort);
    const rows = csvRows(valuesCSV(cardBFor(record, 'b1')));
    for (const [metric, value] of [['stars', (e: any) => e.axes?.github_commit_velocity?.stars_not_scored],
      ['commits', (e: any) => e.axes?.github_commit_velocity?.recent_weekly_commits]] as const) {
      const row = rows.find((r: Record<string, string>) => r.metric === metric);
      expect(row?.niche_median, record.entity.entity_id + ' ' + metric).toBe(median(peers.map(value)));
      expect(row?.period, record.entity.entity_id).toBe(record.snapshot.snapshot_date);
    }
  }
  expect(legacy).toHaveLength(38);
  expect(dates).toEqual(new Set(['2026-07-03', '2026-07-04']));
});

it('rejects a cohort with correct labels but missing or mixed measurements', async () => {
  const snapshot = snapshots.find(s => s.snapshot_date === '2026-07-03')!;
  const entity = snapshot.entities.find(e => e.entity_id === LEROBOT)!;
  const path = cohortRoute.getStaticPaths().find(p => p.params.cohort === entity.sub_niche
    && p.params.asset === 'values-2026-07-03-' + COLLISION + '-b2')!;
  const csv = await (await cohortRoute.GET(path as any)).text();
  const entry = { kind: 'cohort', date: snapshot.snapshot_date, sid: COLLISION, cohort: entity.cohort, snapshot };
  const labels = ['entity_id,snapshot_id,snapshot_date', ...snapshot.entities.filter(e => e.cohort === entity.cohort)
    .map(e => [e.entity_id, COLLISION, snapshot.snapshot_date].join(','))].join('\n');
  expect(matchesAsset(entry, csv)).toBe(true);
  expect(matchesAsset(entry, labels)).toBe(false);
  expect(matchesAsset(entry, csv.replace(',25467,', ',25487,'))).toBe(false);
  expect(matchesAsset(entry, csv.replace(',25467,', ',25""467,'))).toBe(false);
  expect(matchesAsset(entry, csv + ',,\r\n')).toBe(false);
});

it.each([
  ['e_KFRVE2CAS8W', '2026-09-12', '2026-09-19', false],
  ['e_DQT3XHMXA2C', '2026-07-03', '2026-07-04', true],
] as const)('audits absent axes and daily-only changes in both feeds for %s', (id, first, last, changed) => {
  const m = cardBFor(archiveEntityById.get(id)!);
  const history = m.history.filter(p => p.snapshot.snapshot_date === first || p.snapshot.snapshot_date === last);
  expect(history).toHaveLength(2);
  const archive = history.map(({ snapshot, entity }) => ({ date: snapshot.snapshot_date, snapshot: { ...snapshot, entities: [entity] } }));
  const model = { ...m, history, date: last };
  const readings = systemFeed(model).items.filter(i => i.id.includes('#reading-'));
  expect(readings).toHaveLength(changed ? 2 : 1);
  const root = mkdtempSync(join(tmpdir(), 'ev-feed-'));
  try {
    const dir = join(root, 'e', id);
    mkdirSync(dir, { recursive: true });
    for (const file of ['index.html', 'feed.atom', ...readings.map(i => i.url.split('/').at(-1)!)]) writeFileSync(join(dir, file), '');
    for (const omit of changed ? [false, true] : [false]) {
      const source = omit ? { ...model, history: history.slice(0, 1) } : model;
      const audit = datedAudit(archive, dataPath(), root);
      audit.inspect(`e/${id}/feed.json`, JSON.stringify(systemFeed(source)));
      audit.inspect(`e/${id}/feed.atom`, systemAtom(source));
      expect(audit.finish().filter((e: string) => e.includes('/feed.'))).toEqual(omit
        ? ['json', 'atom'].map(ext => `presentation: published reading ID missing e/${id}/feed.${ext}`) : []);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('checks daily captures, weekly dates and history against the July cutoff', () => {
  const id = 'e_DQT3XHMXA2C';
  const record = datedAssetRecords().find(r => r.entity.entity_id === id && r.snapshot.snapshot_date === '2026-07-04')!;
  const m = cardBFor(record);
  const archive = snapshots.filter(s => s.snapshot_date <= m.date).map(snapshot => ({ date: snapshot.snapshot_date, snapshot }));
  const values = valuesCSV(m), history = historyCSV(m);
  const prior = m.history.at(-2)!;
  const daily = valuesCSV(cardBFor({ ...record, entity: prior.entity, snapshot: prior.snapshot })).split('\r\n')
    .find(line => line.includes(',daily,'))!.replaceAll('2026-07-03', m.date);
  const cases = [
    [m.valuesUrl, values, values.replace(/^.*?,daily,.*$/m, daily)],
    [m.valuesUrl, values, values.replace(',daily,2026-07-03,0,', ',daily,2026-07-03,1,')],
    [m.valuesUrl, values, values.replace(/^.*?,daily,.*$/m, line => line.replaceAll('2026-07-03', m.date))],
    [m.valuesUrl, values, values.replace(',weekly_commits,' + m.ruler.weeks[0].date, ',weekly_commits,2026-07-04')],
    [m.historyUrl, history, history.replace(record.snapshot.captured_at, prior.snapshot.captured_at)],
    [m.historyUrl, history, history.replace(/,2026-07-03,(?=[^,]*,unscored_context,)/, ',2026-07-02,')],
  ];
  for (const [url, original, bad] of cases) {
    expect(bad !== original).toBe(true);
    const path = url.slice(1);
    for (const body of [original, bad]) {
      const audit = datedAudit(archive, dataPath(), '');
      audit.inspect(path, body);
      expect.soft(audit.finish().includes('presentation: wrong identity ' + path), path).toBe(body === bad);
    }
  }
});

it('keeps the original event date when the CSV was published for the other day', () => {
  for (const id of ['e_G2Q1BRT8GSR', 'e_NA2QKMK6XZM', 'e_SNWV2DC244A', 'e_TPZFR15XYF6']) {
    const feed = systemFeed(cardBFor(archiveEntityById.get(id)!));
    const old = feed.items.find(i => i.id.endsWith('#reading-' + COLLISION + '-b1'));
    const date = id === 'e_G2Q1BRT8GSR' ? '2026-07-04' : '2026-07-03';
    expect(old?.title.endsWith(date), id).toBe(true);
    expect(old?.url, id).toContain('values-' + date + '-' + COLLISION + '-b2.csv');
  }
});

it('builds both versions independently and derives every link from the selected version', () => {
  const row = datedAssetRecords().find(r => r.entity.entity_id === LEROBOT)!;
  const a = cardBFor(row, 'b1'), b = cardBFor(row, 'b2');
  expect(a === b).toBe(false);
  expect(a.release).toBe(COLLISION + '-b1');
  expect(b.release).toBe(presentationReleaseId(row.snapshot.snapshot_date, COLLISION));
  expect(b.display.release_id).toBe(b.release);
  for (const link of [b.valuesUrl, b.historyUrl, b.nicheCsv]) expect(link).toContain(b.release);
  expect(cardBFor(row, 'b2') === b).toBe(true);
});

it('moving A to B cannot create earlier downloads or change the b1 inventory', () => {
  // Former A by the reviewed inventory; a later admission with A parity never was A.
  const a = entityUniverse.filter(r => transitionOf(r.entity.entity_id) !== undefined);
  expect(a.length).toBeGreaterThan(0);
  expect(a.every(r => !isTemplateB(r.entity.entity_id) && !HEADLINE_EXPERIMENT.has('https://evidaxis.org/e/' + r.entity.entity_id + '/'))).toBe(true);
  const ids = new Set(a.map(r => r.entity.entity_id));
  expect(bRecords.filter(r => ids.has(r.entity.entity_id))).toHaveLength(a.length);
  expect(getStaticPaths().filter(p => p.params.asset.endsWith('-b1.csv') && ids.has(p.params.id))).toEqual([]);
  // Individual files start at the recorded transition. An absent former A
  // publishes its last measurement once; nothing earlier gets a file.
  const seenById = new Map<string, string[]>();
  for (const s of snapshots) for (const e of s.entities) {
    if (ids.has(e.entity_id)) seenById.set(e.entity_id, [...seenById.get(e.entity_id) ?? [], s.snapshot_date]);
  }
  const expected = new Map(a.map(r => {
    const id = r.entity.entity_id, start = transitionOf(id)!, seen = seenById.get(id)!;
    const last = seen.findLast(date => date <= start);
    return [id, seen.filter(date => date >= start || date === last)];
  }));
  const moved = datedAssetRecords().filter(r => ids.has(r.entity.entity_id));
  expect(moved.map(r => r.entity.entity_id + ':' + r.snapshot.snapshot_date).sort())
    .toEqual([...expected].flatMap(([id, dates]) => dates.map(date => id + ':' + date)).sort());
  const row = a.find(r => r.firstSeenSnapshot < r.latestSnapshot && r.lastSeenSnapshot === r.latestSnapshot)!;
  const card = cardBFor(row);
  expect(historyCSV(card)).toContain(row.firstSeenSnapshot);
  expect(card.historyUrl).toContain(row.latestSnapshot);
  expect(systemFeed(card).items.some(i => i.url.endsWith('/snapshots/' + row.firstSeenSnapshot + '/snapshot.json'))).toBe(true);
});

it('checks the actual July routes and embedded identities against both snapshots', async () => {
  const dates = snapshots.filter(s => s.snapshot_date <= '2026-07-04');
  const audit = datedAudit(dates.map(snapshot => ({ date: snapshot.snapshot_date, snapshot })), dataPath(), '');
  const seen = new Set<string>();
  async function inspect(path: string, result: ReturnType<typeof GET>) {
    expect(seen.has(path), path).toBe(false);
    seen.add(path);
    audit.inspect(path, await (await result).text());
  }
  const july = (name: string) => dates.some(s => name.includes(s.snapshot_date + '-' + COLLISION + '-b2'));
  for (const row of getStaticPaths()) {
    const { id, asset } = row.params;
    if (july(asset)) await inspect(`e/${id}/${asset}`, GET(row as any));
  }
  // Restrict chart rendering to systems in this audit's archive. Former A
  // systems have no July files; their transition charts are not July routes.
  const ids = new Set(dates.flatMap(s => s.entities.map(e => e.entity_id)));
  const all = bRecords.splice(0);
  let charts;
  try {
    bRecords.push(...all.filter(r => ids.has(r.entity.entity_id) && transitionOf(r.entity.entity_id) === undefined));
    charts = chartRoute.getStaticPaths();
  } finally {
    bRecords.splice(0, bRecords.length, ...all);
  }
  for (const row of charts) {
    const { id, asset } = row.params;
    if (july(asset)) await inspect(`charts/e/${id}/${asset}.svg`, chartRoute.GET(row as any));
  }
  for (const row of cohortRoute.getStaticPaths()) {
    const { cohort, asset } = row.params;
    if (july(asset)) await inspect(`ai/cohorts/${cohort}/${asset}.csv`, cohortRoute.GET(row as any));
  }
  expect(seen.size).toBe(519);
  // A July-only replay ends before the P8a transition, so the audit also
  // expects the transition release of each former A; those are not July routes.
  const transition = '-' + FORMER_A_MIGRATION.snapshot + '-';
  const errors = audit.finish().filter((message: string) => !message.includes('/feed.')
    && !(message.startsWith('presentation: missing ') && message.includes(transition)));
  expect(errors).toEqual([]);
});

it('keeps the dated values and history bytes when the current observation changes', () => {
  const row = datedAssetRecords().find(r => r.entity.entity_id === LEROBOT)!;
  const before = buildCardB(row, contextFor(row), 'b2');
  const later = { ...row, latestSnapshot: '2026-12-19', recordStatus: 'observation_skipped' as const };
  const after = buildCardB(later, contextFor(later), 'b2');
  expect(after.availability.latest_snapshot).toBe(later.latestSnapshot);
  const cached = cardBFor(row, 'b2');
  expect(cardBFor(later, 'b2').availability).toEqual(after.availability);
  for (const serialize of [valuesCSV, historyCSV]) {
    expect(sha256(serialize(after))).toBe(sha256(serialize(before)));
    expect(sha256(serialize(cached))).toBe(sha256(serialize(before)));
    expect(serialize(after)).toContain(',measured,' + before.date + ',' + before.date);
  }
});

it('publishes one transition release for each absent former A with full history and real targets', async () => {
  // Absent at the recorded transition and not measured since: exactly one release.
  const absent = entityUniverse.filter(r => {
    const start = transitionOf(r.entity.entity_id);
    return start !== undefined && r.lastSeenSnapshot < start;
  });
  expect(absent.length).toBeGreaterThan(0);
  expect(absent.every(r => presentsTemplateB(r.entity.entity_id))).toBe(true);
  const original = bRecords.splice(0);
  try {
    bRecords.push(...absent);
    const paths = getStaticPaths();
    const charts = chartRoute.getStaticPaths();
    const cohorts = cohortRoute.getStaticPaths();
    for (const record of absent) {
      const id = record.entity.entity_id;
      const m = cardBFor(record);
      const csv = paths.filter(p => p.params.id === id && p.params.asset.endsWith('.csv'));
      expect(csv.map(p => m.path + p.params.asset), id).toEqual([m.valuesUrl, m.historyUrl]);
      expect(m.release.startsWith(transitionOf(id) + '-')).toBe(true);
      expect(releaseDate(id, record.lastSeenSnapshot)).toBe(transitionOf(id));
      expect(m.date).toBe(record.lastSeenSnapshot);
      const history = await (await GET(csv[1] as any)).text();
      expect(history).toContain(record.firstSeenSnapshot);
      expect(history).toContain(record.lastSeenSnapshot);
      expect(cohorts.some(p => '/ai/cohorts/' + p.params.cohort + '/' + p.params.asset + '.csv' === m.nicheCsv)).toBe(true);
      expect(charts.some(p => p.params.id === id && p.params.asset === 'changes-' + m.release)).toBe(true);
      expect(systemFeed(m).items.filter(i => i.id.includes('#reading-')).every(i => i.url.includes('/snapshots/'))).toBe(true);
    }
  } finally {
    bRecords.splice(0, bRecords.length, ...original);
  }
});

it('keeps the December gap in both feeds only when the replay contains that gap', () => {
  const m = cardBFor(archiveEntityById.get('e_357KR6Z8TFG')!);
  const next = { ...m, availability: { ...m.availability, latest_snapshot: '2026-12-19' } };
  const old = m.url + '#observation-2026-12-12';
  const items = systemFeed(next).items.filter(i => i.id === old);
  const capture = snapshotByDate.get(baselineDate);
  // An older candidate can end on December 5. A recapture can also contain
  // a measurement where the published December 12 snapshot had a gap.
  if (!capture || capture.entities.some(e => e.entity_id === m.entity.id)) {
    expect(items).toHaveLength(0);
    expect(systemAtom(next)).not.toContain('<id>' + old + '</id>');
    return;
  }
  expect(items).toHaveLength(1);
  expect(items[0]._evidaxis).toMatchObject({ observation: { latest_snapshot: '2026-12-12', last_measured: '2026-12-05' } });
  expect(systemAtom(next)).toContain('<id>' + old + '</id>');
});

it('rejects the wrong comparison date and a stars-only values CSV on the actual route', () => {
  const row = datedAssetRecords().find(r => r.entity.entity_id === LEROBOT && r.snapshot.snapshot_date === '2026-07-03')!;
  const m = cardBFor(row, 'b2');
  const original = valuesCSV(m);
  const mixed = original.replace(',7019,', ',7023.5,');
  const starsOnly = original.split('\r\n').filter((line, i) => !i || line.includes(',stars,')).join('\r\n');
  const path = m.valuesUrl.slice(1);
  // The daily row also exports the previous snapshot's reading.
  const archive = snapshots.filter(s => s.snapshot_date <= m.date).map(snapshot => ({ date: snapshot.snapshot_date, snapshot }));
  for (const body of [original, mixed, starsOnly]) {
    const audit = datedAudit(archive, dataPath(), '');
    audit.inspect(path, body);
    expect(audit.finish().some((error: string) => error.includes('wrong identity ' + path))).toBe(body !== original);
  }
  expect(mixed !== original).toBe(true);
});

it('rejects July 3 bands, previous readings and ranges in the July 4 values CSV', () => {
  const [m3, m4] = ['2026-07-03', '2026-07-04'].map(date => cardBFor(datedAssetRecords()
    .find(r => r.entity.entity_id === LEROBOT && r.snapshot.snapshot_date === date)!, 'b2'));
  const archive = snapshots.filter(s => s.snapshot_date <= m4.date).map(snapshot => ({ date: snapshot.snapshot_date, snapshot }));
  // Each case keeps the July 4 reading and takes one comparison from July 3.
  const swap = (key: string, field: 'previous' | 'range' | 'delta4') => ({ ...m4, readings: m4.readings
    .map(r => r.key === key ? { ...r, [field]: m3.readings.find(q => q.key === key)![field] } : r) });
  const cases: [string, typeof m4][] = [['original', m4], ['band', { ...m4, commitBand: m3.commitBand }],
    ['previous', swap('stars', 'previous')], ['range', swap('stars', 'range')], ['commit delta', swap('commits', 'delta4')], ['commit previous', swap('commits', 'previous')]];
  const path = m4.valuesUrl.slice(1);
  for (const [name, model] of cases) {
    const body = valuesCSV(model);
    expect(body === valuesCSV(m4), name).toBe(name === 'original');
    const audit = datedAudit(archive, dataPath(), '');
    audit.inspect(path, body);
    expect(audit.finish().includes('presentation: wrong identity ' + path), name).toBe(name !== 'original');
  }
});

it('rejects a JSON feed reading that carries the payload of another date', () => {
  const feed = systemFeed(cardBFor(archiveEntityById.get(LEROBOT)!));
  const at = (date: string) => feed.items.find(i => i.id.includes('#reading-') && i.title.endsWith(', ' + date))!;
  const [july3, july4] = [at('2026-07-03'), at('2026-07-04')];
  const swapped = { ...feed, items: feed.items.map(i => i !== july4 ? i
    : { ...i, _evidaxis: july3._evidaxis, content_text: july3.content_text, date_published: july3.date_published }) };
  const archive = snapshots.filter(s => s.snapshot_date <= '2026-07-04').map(snapshot => ({ date: snapshot.snapshot_date, snapshot }));
  const path = `e/${LEROBOT}/feed.json`;
  for (const [body, bad] of [[feed, false], [swapped, true]] as const) {
    const audit = datedAudit(archive, dataPath(), '');
    audit.inspect(path, JSON.stringify(body));
    expect(audit.finish().filter((e: string) => e.startsWith('presentation: wrong reading payload'))).toEqual(bad ? ['presentation: wrong reading payload ' + path] : []);
  }
}, 120_000);
