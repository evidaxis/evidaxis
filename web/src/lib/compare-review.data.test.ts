// Live archive: invariants that hold for any valid archive state, including declared gaps,
// renames and new snapshots. Failure paths run on fixed records in compare-pairs.test.ts.
import { describe, expect, it } from 'vitest';
import { archiveEntityById, latest, snapshotByDate, snapshots } from './archive';
import { comparisonPairs, pairHistory } from './compare-pairs';
import { captureDate } from './compare';
import { toolSystems } from './compare-tool';

const capturedOn = new Map(snapshots.map(s => [s.snapshot_date, captureDate(s)]));

describe('pairs read only archived snapshots up to the latest pointer', () => {
  it('every history date is an archived label at or before data/latest.json', () => {
    for (const c of comparisonPairs) for (const id of c.ids) {
      for (const date of pairHistory(id).dates) {
        expect(snapshotByDate.has(date)).toBe(true);
        expect(date <= latest.snapshot_date).toBe(true);
      }
    }
  });
});

describe('the weekly label and the capture day stay separate', () => {
  it('GitHub readings in pairs carry the capture day of their snapshot', () => {
    for (const c of comparisonPairs) for (const f of ['commits', 'stars'] as const) {
      for (const p of c.families[f] ?? []) expect(p.sourceDate).toBe(capturedOn.get(p.date));
    }
  });
  it('the archived snapshot labelled 2026-10-10 records its capture on 2026-10-12', () => {
    // Immutable archive bytes, see governance/NOTE-2026-10-18-snapshot-2026-10-10-capture-date.md.
    const october = snapshotByDate.get('2026-10-10');
    if (october) expect(captureDate(october)).toBe('2026-10-12');
  });
  it('tool readings keep each system\'s own snapshot label and carry its capture day', () => {
    for (const system of toolSystems()) {
      const record = archiveEntityById.get(system.id)!;
      expect(system.snapshot).toBe(record.snapshot.snapshot_date);
      expect(system.readings[0].date).toBe(captureDate(record.snapshot));
      expect(system.readings[3].date).toBe(captureDate(record.snapshot));
    }
  });
});
