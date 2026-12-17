// Review 2026-12-17: pairs read only the selected latest snapshot, and a pair that loses
// admission is left out without stopping the build. Values come from the live archive;
// nothing here pins a weekly value.
import { describe, expect, it } from 'vitest';
import evidence from '../data/comparison-evidence.json';
import { snapshots, latest } from './archive';
import { buildPair, comparisonPairs, pairHistory, type History } from './compare-pairs';
import { captureDate, type EvidencePair } from './compare';
import { toolSystems } from './compare-tool';

const pilot = (evidence.pairs as EvidencePair[]).find(p => p.ids.join('/') === 'e_TRJN6D7V12H/e_Z7YDNC4F139')!;
const nextWeek = new Date(Date.parse(`${latest.snapshot_date}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);

describe('pair history stops at the selected latest snapshot', () => {
  // A snapshot directory after data/latest.json (a rehearsal or a release in progress).
  const future = {
    ...latest, snapshot_date: nextWeek,
    entities: latest.entities.map(e => e.entity_id !== 'e_TRJN6D7V12H' ? e
      : { ...e, axes: { ...e.axes, github_commit_velocity: { ...e.axes.github_commit_velocity, stars_not_scored: 200_000 } } }),
  };
  it('leaves out a snapshot dated after the latest pointer', () => {
    const h = pairHistory('e_TRJN6D7V12H', [...snapshots, future], latest.snapshot_date);
    expect(h.dates).not.toContain(nextWeek);
    expect(h.dates.at(-1)).toBe(latest.snapshot_date);
  });
  it('builds the same pair and CSV with or without the future snapshot', () => {
    const plain = buildPair(pilot);
    const withFuture = buildPair(pilot, id => pairHistory(id, [...snapshots, future], latest.snapshot_date));
    expect('csv' in withFuture && withFuture.csv).toBe('csv' in plain && plain.csv);
  });
});

describe('a pair that loses admission is left out, not thrown', () => {
  it('six undated dependents weeks exclude the pair with its reason', () => {
    const undated = (id: string): History => {
      const h = pairHistory(id);
      const lastSix = new Set(h.dates.slice(-6));
      return { ...h, observations: h.observations.map(o => o.family === 'dependents' && lastSix.has(o.date) ? { ...o, sourceDate: null } : o) };
    };
    let result: ReturnType<typeof buildPair> | undefined;
    expect(() => { result = buildPair(pilot, undated); }).not.toThrow();
    expect(result && 'excluded' in result && result.excluded).toBe(true);
    expect(result && 'reasons' in result ? result.reasons.join(' ') : '').toMatch(/fewer than 3/);
  });
});

describe('the weekly label and the capture day stay separate', () => {
  const capturedOn = new Map(snapshots.map(s => [s.snapshot_date, captureDate(s)]));
  it('GitHub readings in pairs carry the capture day of their snapshot', () => {
    for (const c of comparisonPairs) for (const f of ['commits', 'stars'] as const) {
      for (const p of c.families[f] ?? []) expect(p.sourceDate).toBe(capturedOn.get(p.date));
    }
  });
  it('the snapshot labelled 2026-10-10 is dated by its recorded capture on 2026-10-12', () => {
    // Archived bytes described in governance/NOTE-2026-10-18-snapshot-2026-10-10-capture-date.md.
    const stars = pairHistory('e_TRJN6D7V12H').observations.find(o => o.date === '2026-10-10' && o.family === 'stars');
    expect(stars?.sourceDate).toBe('2026-10-12');
  });
  it('tool readings keep the label and carry the capture day', () => {
    const ollama = toolSystems().find(s => s.id === 'e_TRJN6D7V12H')!;
    expect(ollama.snapshot).toBe(latest.snapshot_date);
    expect(ollama.readings[0].date).toBe(captureDate(latest));
    expect(ollama.readings[3].date).toBe(captureDate(latest));
  });
});
