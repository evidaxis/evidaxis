import { describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { recordNameMasks, recordPackageMasks } from '../../scripts/archive-name-masks.mjs';
import { BADGE_TEMPLATES, acceptedTemplates, templateHash } from '../../scripts/badge-template.mjs';
import { GET as badge } from '../pages/badge/[id]/[period].svg';
import { cohortCSV } from './cardB/exports';
import { summarizeCohort } from './cardB/build';
import {
  buildEntityUniverse, enumerateSnapshots, hasSnapshotArtifact, readSnapshotArtifactRaw, snapshots,
  observationEvidence, observationStatus, recordAvailability,
} from './archive';

const entity = (entity_id: string, name: string): any => ({ entity_id, name });
const snap = (snapshot_date: string, entities: any[]): any => ({ snapshot_date, entities });

it('retains a recorded cohort name correction after a second transfer, only on the recorded release', () => {
  const root = mkdtempSync(join(tmpdir(), 'archive-mask-'));
  try {
    const dir = join(root, 'data/snapshots/2026-07-03');
    mkdirSync(dir, { recursive: true });
    mkdirSync(join(root, 'etl'));
    mkdirSync(join(root, 'web/src/data'), { recursive: true });
    writeFileSync(join(root, 'web/src/data/archive-name-masks.json'), '{}');
    const name = 'zz-drill-archive', id = 'e_J32HBKYVHAT', repo = `${name}/tool`;
    const e = { entity_id: id, name, slug: name, github_repo: repo };
    const render = (owner_type: string, snapshot_id = 'first') => {
      writeFileSync(join(dir, 'snapshot.json'), JSON.stringify({ ...snap('2026-07-03', [e]), snapshot_id }));
      writeFileSync(join(root, 'etl/owner_types.json'), JSON.stringify({ repos: {
        [repo]: { owner_type, full_name: repo, repo_id: 77 },
      } }));
      const [s] = enumerateSnapshots(root);
      return cohortCSV({ peers: summarizeCohort(s.entities, {}).peers, snapshot_id, date: s.snapshot_date } as any);
    };
    expect(render('Organization')).toContain(name);
    expect(recordNameMasks(root, false)).toBe(0);
    const masked = render('User');
    expect(masked).toContain(`System ${id}`);
    expect(recordNameMasks(root, false)).toBe(1);
    expect(recordNameMasks(root, true)).toBe(1);
    expect(recordNameMasks(root, true)).toBe(0);
    expect(render('Organization')).toBe(masked);
    expect(recordNameMasks(root, true)).toBe(0);
    expect(render('Organization')).toBe(masked);
    expect(render('Organization', 'second')).toContain(name);
    expect(recordNameMasks(root, true)).toBe(0);
    expect(render('Organization')).toBe(masked);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// Review 2026-12-16, P1 3: a note or citation proxy that repeats the private
// compound name is withheld with the name; ordinary hyphenated prose stays.
it('withholds free text that repeats a masked compound name when the snapshot loads', () => {
  const root = mkdtempSync(join(tmpdir(), 'archive-identity-'));
  try {
    const dir = join(root, 'data/snapshots/2026-07-03');
    mkdirSync(dir, { recursive: true });
    mkdirSync(join(root, 'etl'));
    writeFileSync(join(root, 'etl/owner_types.json'), JSON.stringify({ repos: {
      'zz-drill-owner/widget-zz-drill-owner': { owner_type: 'User', full_name: 'zz-drill-owner/widget-zz-drill-owner', repo_id: 61 },
      'zq/zq-lab': { owner_type: 'User', full_name: 'zq/zq-lab', repo_id: 62 },
      'zz-drill-guild/guild-tool': { owner_type: 'Organization', full_name: 'zz-drill-guild/guild-tool', repo_id: 63 },
    } }));
    const proxy = (text: string) => ({ openalex_citation_momentum: { status: 'proxy', proxy: text } });
    writeFileSync(join(dir, 'snapshot.json'), JSON.stringify({ ...snap('2026-07-03', [
      { entity_id: 'e_DRILLOWN', name: 'Widget-ZZ-Drill-Owner', slug: 'widget-zz-drill-owner', github_repo: 'zz-drill-owner/widget-zz-drill-owner',
        note: 'widget-zz-drill-owner: a fast widget', axes: proxy('Widget-ZZ-Drill-Owner preprint') },
      { entity_id: 'e_DRILLZQ', name: 'zq-lab', slug: 'zq-lab', github_repo: 'zq/zq-lab', note: 'see zq-lab docs', axes: proxy('zq-lab paper') },
      { entity_id: 'e_DRILLORG', name: 'guild-tool', slug: 'guild-tool', github_repo: 'zz-drill-guild/guild-tool',
        note: 'a drill-owner-style zq-lab-like widget', axes: proxy('guild-tool paper') },
    ]), snapshot_id: 'first' }));
    const byId = new Map(enumerateSnapshots(root)[0].entities.map((e: any) => [e.entity_id, e]));
    for (const id of ['e_DRILLOWN', 'e_DRILLZQ']) {
      const e: any = byId.get(id);
      expect(e).toMatchObject({ name: `System ${id}`, slug: id.toLowerCase() });
      expect(e).not.toHaveProperty('note');
      expect(e.axes.openalex_citation_momentum.proxy).toBeNull();
    }
    // github_repo stays internal at load; pages publish it through publicEntity.
    const { github_repo: _internal, ...published } = byId.get('e_DRILLOWN') as any;
    expect(JSON.stringify(published).toLowerCase()).not.toContain('drill-owner');
    expect(byId.get('e_DRILLORG')).toMatchObject({ name: 'guild-tool', note: 'a drill-owner-style zq-lab-like widget',
      axes: proxy('guild-tool paper') });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// Review 2026-12-16, P1 4: the package decision is stored by release coordinates
// (snapshot id and entity id) without any login, and survives a later transfer.
it('records a hidden daily package by release and keeps it after the owner becomes public', () => {
  const root = mkdtempSync(join(tmpdir(), 'archive-package-'));
  try {
    const dir = join(root, 'data/snapshots/2026-07-03');
    mkdirSync(dir, { recursive: true });
    mkdirSync(join(root, 'etl'));
    mkdirSync(join(root, 'web/src/data'), { recursive: true });
    writeFileSync(join(root, 'web/src/data/archive-name-masks.json'), '{}');
    const repo = 'zz-drill-cycle/widget', id = 'e_J32HBKYVHAP';
    writeFileSync(join(root, 'data/deps_id_map.json'), JSON.stringify({ pins: { [repo]: { system: 'pypi', package: 'widget-zz-drill-cycle-plugin' } } }));
    writeFileSync(join(dir, 'snapshot.json'), JSON.stringify({ ...snap('2026-07-03', [{ entity_id: id, name: 'Widget', slug: 'widget', github_repo: repo }]), snapshot_id: 'first' }));
    const owner = (owner_type: string) => writeFileSync(join(root, 'etl/owner_types.json'), JSON.stringify({ repos: {
      [repo]: { owner_type, full_name: repo, repo_id: 78 } } }));
    const file = join(root, 'web/src/data/archive-package-masks.json');
    owner('Organization');
    expect(recordPackageMasks(root, true)).toBe(0);
    owner('User');
    expect(recordPackageMasks(root, false)).toBe(1);
    expect(recordPackageMasks(root, true)).toBe(1);
    const recorded = readFileSync(file, 'utf8');
    expect(JSON.parse(recorded)).toEqual({ first: [id] });
    expect(recorded).not.toContain('drill-cycle');
    owner('Organization');
    expect(recordPackageMasks(root, true)).toBe(0);
    expect(readFileSync(file, 'utf8')).toBe(recorded);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('keeps the W50 neutral badge byte-identical even after the account becomes public', async () => {
  const template = snapshots.at(-1)!;
  const e = { ...template.entities[0], entity_id: 'e_36TP847274S', name: 'New public label', momentum: 41, rising: false };
  const recordSnapshot = { ...template, snapshot_id: '1369d5074de2', period: '2026-w50', entities: [e] };
  const response = await badge({ props: { e, recordSnapshot } } as any);
  expect(createHash('sha256').update(await response.text()).digest('hex'))
    .toBe('36605da6df6be0dd877cbdf822750e4d2528f15c9d095c415885b7d41dc9aad6');
});

// Review 2026-12-16, P2 7: a new system with a raw rising flag but too little
// history is published as a weekly measurement; the dist check must accept it.
it('accepts the weekly badge template for a raw rising flag that the gate does not publish', async () => {
  const template = snapshots.at(-1)!;
  const source = template.entities.find(e => e.rising === true)!;
  const e = { ...source, entity_id: 'e_ZZNEWRISING', name: 'Fixture rising label' };
  const recordSnapshot = { ...template, entities: [...template.entities, e] };
  const svg = await (await badge({ props: { e, recordSnapshot } } as any)).text();
  expect(svg).toContain('WEEKLY MEASUREMENT');
  const hash = templateHash(svg, e.name, e.momentum, recordSnapshot.period);
  expect(hash).toBe(BADGE_TEMPLATES.weekly);
  expect(acceptedTemplates(true)).toContain(hash);
  expect(acceptedTemplates(false)).toEqual([BADGE_TEMPLATES.weekly]);
});

describe('verification artifacts (WP-H)', () => {
  it('dropped.json is optional (absent on genesis, present later)', () => {
    expect(hasSnapshotArtifact('2026-06-27', 'dropped.json')).toBe(false);
    expect(hasSnapshotArtifact('2026-07-10', 'dropped.json')).toBe(true);
  });
});

describe('entity universe', () => {
  const old = snap('2026-07-03', [entity('e_OLDOLDOLD01', 'Old v1'), entity('e_SHARED00001', 'Shared v1')]);
  const latest = snap('2026-07-04', [entity('e_SHARED00001', 'Shared v2'), entity('e_CURRENT0001', 'Current')]);
  const universe = buildEntityUniverse([latest, old], latest.snapshot_date);

  it('preserves an unexplained absence with its last measured values and date', () => {
    const record = universe.find((r) => r.entity.entity_id === 'e_OLDOLDOLD01')!;
    expect(record.entity.name).toBe('Old v1');
    expect(record.firstSeenSnapshot).toBe('2026-07-03');
    expect(record.lastSeenSnapshot).toBe('2026-07-03');
    expect(record.snapshot).toBe(old);
    expect(record.recordStatus).toBe('absence_unexplained');
    expect(recordAvailability(record).message).toBe('Not in the latest snapshot; last measured 2026-07-03.');
  });

  it('uses the latest complete record, marks it current, and does not duplicate IDs', () => {
    const record = universe.find((r) => r.entity.entity_id === 'e_SHARED00001')!;
    expect(record.entity.name).toBe('Shared v2');
    expect(record.firstSeenSnapshot).toBe('2026-07-03');
    expect(record.lastSeenSnapshot).toBe('2026-07-04');
    expect(record.recordStatus).toBe('measured');
    expect(universe.filter((r) => r.entity.entity_id === 'e_SHARED00001')).toHaveLength(1);
  });
});

describe('evidence-based observation states', () => {
  it('distinguishes all four states, keeps departures until measured again, and ignores future snapshots', () => {
    const old = snap('2026-10-03', ['current', 'gap', 'gone', 'renamed', 'unknown', 'returned'].map(id => entity(id, id)));
    const current = snap('2026-10-17', [entity('current', 'Current'), entity('returned', 'Returned')]);
    const evidence = { declaredGaps: new Set(['gap']), departures: [
      { entity_id: 'gone', reason: 'gone', date: '2026-10-10' },
      { entity_id: 'renamed', reason: 'repo_id_changed', date: '2026-10-10' },
      { entity_id: 'returned', reason: 'gone', date: '2026-10-10' },
    ] };
    const universe = buildEntityUniverse([old, current, snap('2026-10-24', [entity('unknown', 'Future')])], current.snapshot_date, evidence);
    expect(Object.fromEntries(universe.map(r => [r.entity.entity_id, r.recordStatus]))).toEqual({
      current: 'measured', gap: 'observation_skipped', gone: 'departure_confirmed', renamed: 'departure_confirmed', unknown: 'absence_unexplained', returned: 'measured',
    });
    for (const record of universe) {
      expect(record.snapshot.snapshot_date).toBe(record.lastSeenSnapshot);
      expect(recordAvailability(record).message.includes('superseded')).toBe(record.recordStatus === 'departure_confirmed');
    }
  });

  it('reads declared gaps and both departure filenames, excludes unsupported reasons and future evidence', () => {
    const root = mkdtempSync(join(tmpdir(), 'honesty-states-'));
    const put = (path: string, body: object) => { const full = join(root, 'data', path); mkdirSync(join(full, '..'), { recursive: true }); writeFileSync(full, JSON.stringify(body)); };
    try {
      put('snapshots/2026-10-17/dropped.json', { dropped: [
        { entity_id: 'gap', reason: 'A DECLARED gap, not a silent drop.' }, { entity_id: 'other', reason: 'unknown' },
      ] });
      put('observations/2026-10-10/seed-departures.json', { departures: [
        { github_repo: 'org/gone', reason: 'gone' }, { entity_id: 'uncertain', reason: 'timeout' },
      ] });
      put('observations/2026-10-17/departed.json', { departed: [{ entity_id: 'renamed', reason: 'repo_id_changed' }] });
      put('observations/2026-10-24/seed-departures.json', { departures: [{ entity_id: 'future', reason: 'gone' }] });
      const evidence = observationEvidence('2026-10-17', root);
      expect([...evidence.declaredGaps]).toEqual(['gap']);
      expect(evidence.departures).toHaveLength(2);
      expect(observationStatus({ ...entity('gone', 'Gone'), github_repo: 'Org/Gone' }, '2026-10-03', '2026-10-17', evidence)).toBe('departure_confirmed');
      expect(observationStatus(entity('unrelated', 'Other'), '2026-10-03', '2026-10-17', evidence)).toBe('absence_unexplained');
      expect(observationStatus(entity('renamed', 'Renamed'), '2026-10-03', '2026-10-17', evidence)).toBe('departure_confirmed');
      expect(observationStatus(entity('future', 'Future'), '2026-10-03', '2026-10-17', evidence)).toBe('absence_unexplained');
    } finally { rmSync(root, { recursive: true, force: true }); }
  });

  it.each(['2026-10-10', '2026-10-17'])('never retires any declared gap in the real %s snapshot', (date) => {
    const evidence = observationEvidence(date);
    const rows = JSON.parse(readSnapshotArtifactRaw(date, 'dropped.json')!.toString()).dropped;
    expect(rows.length).toBeGreaterThan(0);
    const universe = buildEntityUniverse(snapshots, date, evidence);
    for (const row of rows) {
      expect(observationStatus(row, null, date, evidence)).toBe('observation_skipped');
      const record = universe.find(r => r.entity.entity_id === row.entity_id);
      if (record) {
        expect(record.recordStatus).toBe('observation_skipped');
        expect(recordAvailability(record).message).not.toContain('superseded');
      }
    }
    for (const id of ['e_EY620A0EAK9', 'e_TEXN6TK2CRK']) {
      const record = universe.find(r => r.entity.entity_id === id)!;
      expect(record).toBeDefined();
      expect(record.recordStatus).not.toBe('departure_confirmed');
    }
  });
});

describe('legacy collection-gap evidence', () => {
  it('counts every 2026-07-01 dropped row as a declared gap, though its reason names 202-exhaustion', () => {
    const rows = JSON.parse(readSnapshotArtifactRaw('2026-07-01', 'dropped.json')!.toString('utf8')).dropped as { entity_id: string }[];
    expect(rows.length).toBeGreaterThan(0);
    const gaps = observationEvidence('2026-07-01').declaredGaps;
    for (const row of rows) expect(gaps.has(row.entity_id)).toBe(true);
  });
});
