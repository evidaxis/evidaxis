import { describe, expect, it } from 'vitest';
import { atomFeed, diffFeedEntries, entryId, jsonFeed, SITE_FEED_LIMIT, siteFeedEntries } from './feed';
import { CITATION_AXIS, DEVELOPMENT_AXIS, deriveMeasurementState } from './measurement';
import { snapshots } from './archive';

function entity(id: string, axes: string[], rising = false): any {
  return {
    entity_id: id, name: `System ${id}`, cohort: 'fixture', incumbent: false,
    openalex_work_ids: axes.includes(CITATION_AXIS) ? ['W1'] : [], axes_present: axes,
    convergent_axes: rising ? [DEVELOPMENT_AXIS, CITATION_AXIS] : [], rising,
    axes: {
      github_commit_velocity: { slope: 0.2, cohort_z: 1.2, recent_weekly_commits: 8 },
      openalex_citation_momentum: axes.includes(CITATION_AXIS)
        ? { status: 'present', slope: 0.3, cohort_z: 1.3 }
        : { status: 'absent', slope: null, cohort_z: null },
    },
  };
}

function snap(date: string, period: string, entities: any[]): any {
  return { snapshot_date: date, period, captured_at: `${date}T08:00:00Z`, methodology_version: 'm2', entities };
}

describe('typed feeds and immutable signal ids', () => {
  it.each([
    ['2026-10-03', '2026-w40', '90944349187e1883'],
    ['2026-10-24', '2026-w43', 'eb0ff1991ecd7479'],
  ])('retains the published threshold-loss address after masking on %s', (date, period, digest) => {
    const id = 'e_6Y1JB29DYJA';
    const current = { ...entity(id, [DEVELOPMENT_AXIS]), cohort: 'unassigned-v1' };
    const prior = { ...current, convergent_axes: [DEVELOPMENT_AXIS] };
    const entries = diffFeedEntries(snap('2026-09-26', '2026-w39', [prior]), snap(date, period, [current]),
      { dropped: new Set(), resolveState: (e, s) => deriveMeasurementState(e, s, 4) });
    const route = `observation-${period}-${digest}`;
    expect(entries.map(e => e.id)).toEqual([route]);
    expect(jsonFeed(entries).items[0].id).toBe(`https://evidaxis.org/signals/${route}/`);
    expect(atomFeed(entries)).toContain(`/signals/${route}/`);
  });

  it('keeps identifiers and routes when redacting text, and distinguishes newly available axes', () => {
    const before = { ...entity('e_TEST', [DEVELOPMENT_AXIS]), convergent_axes: [DEVELOPMENT_AXIS] };
    const previous = snap('2099-01-03', '2099-w01', [before]);
    const entries = (name: string) => diffFeedEntries(previous,
      snap('2099-01-10', '2099-w02', [{ ...before, name, convergent_axes: [] }]),
      { dropped: new Set(), resolveState: (e, s) => deriveMeasurementState(e, s, 4) });
    const original = entries('Fixture name'), masked = entries('System e_TEST');
    expect(masked.map(e => e.url)).toEqual(original.map(e => e.url));
    expect(masked[0].event_kind).toBe('axis_threshold_lost');
    expect(jsonFeed(masked).items[0].id).toBe(original[0].url);
    expect(atomFeed(masked)).toContain(original[0].url);
    expect(JSON.stringify(jsonFeed(masked)) + atomFeed(masked)).not.toContain('Fixture name');
    const axis = { ...masked[0], event_kind: 'axis_available' as const };
    expect(entryId({ ...axis, source_fields: ['/axes/a'] })).not.toBe(entryId({ ...axis, source_fields: ['/axes/b'] }));
  });
  it('emits moment_signal only for two-axis convergence and keeps ids deterministic', () => {
    const previous = snap('2026-08-08', '2026-w32', Array.from({ length: 5 }, (_, i) => entity(`e_${i}`, [DEVELOPMENT_AXIS, CITATION_AXIS])));
    const currentEntities = Array.from({ length: 5 }, (_, i) => entity(`e_${i}`, [DEVELOPMENT_AXIS, CITATION_AXIS], i === 0));
    const current = snap('2026-08-15', '2026-w33', currentEntities);
    const counts = new Map(currentEntities.map((candidate) => [candidate.entity_id, 4]));
    const resolve = (candidate: any, snapshot: any) => deriveMeasurementState(candidate, snapshot, counts.get(candidate.entity_id) ?? 4);
    const first = diffFeedEntries(previous, current, { resolveState: resolve, dropped: new Set() });
    const second = diffFeedEntries(previous, current, { resolveState: resolve, dropped: new Set() });
    expect(first.map((entry) => entry.id)).toEqual(second.map((entry) => entry.id));
    expect(first.filter((entry) => entry.type === 'moment_signal')).toHaveLength(1);
    expect(first.find((entry) => entry.type === 'moment_signal')?.entity_ids).toEqual(['e_0']);
  });

  it('emits one aggregate record for a quiet week', () => {
    const entities = Array.from({ length: 5 }, (_, i) => entity(`e_${i}`, [DEVELOPMENT_AXIS]));
    const previous = snap('2026-08-08', '2026-w32', entities);
    const current = snap('2026-08-15', '2026-w33', entities);
    const resolve = (candidate: any, snapshot: any) => deriveMeasurementState(candidate, snapshot, 4);
    const entries = diffFeedEntries(previous, current, { resolveState: resolve, dropped: new Set() });
    expect(entries).toHaveLength(1);
    expect(entries[0].event_kind).toBe('quiet_week');
  });

  it('does not announce an axis the previous methodology lacked as a per-system event', () => {
    const deps = { status: 'scored', slope: 0.2, cohort_z: 1.1, theil_sen: 0.2, latest: 30, points: 20,
      points_reconstructable: 14, as_of_partition: '2026-08-24', unstable: false, rising_vote: false };
    const previous = snap('2026-09-12', '2026-w37', Array.from({ length: 5 }, (_, i) => entity(`e_${i}`, [DEVELOPMENT_AXIS])));
    const currentEntities = Array.from({ length: 5 }, (_, i) => {
      const base = entity(`e_${i}`, [DEVELOPMENT_AXIS]);
      return { ...base, axes_present: [DEVELOPMENT_AXIS, 'deps_direct_dependents_momentum'],
        axes: { ...base.axes, deps_direct_dependents_momentum: deps } };
    });
    const current = { ...snap('2026-09-19', '2026-w38', currentEntities), methodology_version: 'm3' };
    const resolve = (candidate: any, snapshot: any) => deriveMeasurementState(candidate, snapshot, 8);
    const entries = diffFeedEntries(previous, current, { resolveState: resolve, dropped: new Set() });
    expect(entries.some((entry: any) => entry.event_kind === 'axis_available')).toBe(false);
  });

  it('uses the canonical gate phrase in typed state, JSON Feed, and Atom', () => {
    const currentEntities = Array.from({ length: 5 }, (_, i) => entity(`e_${i}`, [DEVELOPMENT_AXIS]));
    const previous = snap('2026-08-08', '2026-w32', [entity('e_prior', [DEVELOPMENT_AXIS])]);
    const current = snap('2026-08-15', '2026-w33', currentEntities);
    const resolve = (candidate: any, snapshot: any) => deriveMeasurementState(candidate, snapshot, 4);
    const entries = diffFeedEntries(previous, current, { resolveState: resolve, dropped: new Set() });
    const gate = 'Gate: not computable — 1 of 2 axes measurable (unmeasured)';
    const gateSentence = `${gate}.`;
    expect(entries).toHaveLength(5);
    expect(entries.every((entry: any) => entry.state.phrases.gate === gate && entry.summary.endsWith(gateSentence))).toBe(true);

    const json = jsonFeed(entries);
    expect(json.items.every((item) => item.content_text.endsWith(gateSentence))).toBe(true);
    expect(atomFeed(entries)).toContain(gate);
  });

  it('serializes valid JSON Feed and Atom structures', () => {
    const body = jsonFeed([]);
    expect(body.version).toBe('https://jsonfeed.org/version/1.1');
    expect(body.items).toEqual([]);
    const atom = atomFeed([]);
    expect(atom).toMatch(/^<\?xml version="1\.0"/);
    expect(atom).toContain('<feed xmlns="http://www.w3.org/2005/Atom">');
    expect(atom.trimEnd().endsWith('</feed>')).toBe(true);
  });

  it('caps only the site-wide feed projection at 100 entries', () => {
    const previous = snap('2026-08-08', '2026-w32', [entity('e_prior', [DEVELOPMENT_AXIS])]);
    const current = snap('2026-08-15', '2026-w33', Array.from({ length: 140 }, (_, index) => entity(`e_${index}`, [DEVELOPMENT_AXIS])));
    expect(siteFeedEntries([previous, current])).toHaveLength(SITE_FEED_LIMIT);
    expect(diffFeedEntries(previous, current)).toHaveLength(140);
  });

  it('hashes only the fixed canonical identity fields, with snapshot date included', () => {
    const payload: any = {
      schema_version: 'typed_feed_entry_1', type: 'observation', event_kind: 'quiet_week',
      title: 'Quiet', summary: 'Quiet.', snapshot_date: '2026-08-15', period: '2026-w33',
      date_published: '2026-08-15T08:00:00Z', cohort: null, entity_ids: ['e_b', 'e_a'],
      source_fields: ['/one'], state: { volatile: 1 },
    };
    const first = entryId(payload);
    expect(entryId({ ...payload, state: { volatile: 2 }, source_fields: ['/two'], date_published: '2026-08-16T00:00:00Z' }))
      .toBe(first);
    expect(entryId({ ...payload, entity_ids: ['e_a', 'e_b'] })).toBe(first);
    expect(entryId({ ...payload, snapshot_date: '2026-08-16' })).not.toBe(first);
  });

  it('suppresses diffs when the previous baseline is empty', () => {
    const current = snap('2026-08-15', '2026-w33', Array.from({ length: 5 }, (_, i) => entity(`e_${i}`, [DEVELOPMENT_AXIS])));
    const entries = diffFeedEntries(snap('2026-08-08', '2026-w32', []), current, { dropped: new Set() });
    expect(entries).toHaveLength(1);
    expect(entries[0].event_kind).toBe('baseline_unavailable');
    expect(entries.some((entry) => entry.event_kind === 'measurement_resumed')).toBe(false);
  });

  it('fails closed on undefined inputs and an empty current snapshot', () => {
    const previous = snap('2026-08-08', '2026-w32', [entity('e_1', [DEVELOPMENT_AXIS])]);
    expect(() => diffFeedEntries(undefined, previous)).toThrow('snapshot_diff_input_undefined');
    expect(() => diffFeedEntries(previous, snap('2026-08-15', '2026-w33', []))).toThrow('current_snapshot_empty');
  });

  it('excludes dropped rows from normal events and emits only collection_failed', () => {
    const priorEntity = entity('e_drop', [DEVELOPMENT_AXIS]);
    const previous = snap('2026-08-08', '2026-w32', [priorEntity]);
    const current = snap('2026-08-15', '2026-w33', [{ ...priorEntity, convergent_axes: [DEVELOPMENT_AXIS] }]);
    const resolve = (candidate: any, snapshot: any) => deriveMeasurementState(candidate, snapshot, 4);
    const entries = diffFeedEntries(previous, current, { resolveState: resolve, dropped: new Set(['e_drop']) });
    expect(entries.map((entry) => entry.event_kind)).toEqual(['collection_failed']);
  });

  it('preserves published collection-event identities while annotating the declared gap', () => {
    const previous = snapshots.find(s => s.snapshot_date === '2026-10-03')!;
    const current = snapshots.find(s => s.snapshot_date === '2026-10-10')!;
    const entry = diffFeedEntries(previous, current).find(e => e.event_kind === 'collection_failed' && e.entity_ids.includes('e_TEXN6TK2CRK'))!;
    const name = previous.entities.find(e => e.entity_id === entry.entity_ids[0])!.name;
    const publishedSummary = `No observation record was produced for ${name} in ${current.period}; collection state: failed.`;
    expect(entry.id).toBe(entryId({ ...entry, summary: publishedSummary }));
    expect(entry.state).toMatchObject({ record_status: 'observation_skipped', observation: {
      message: 'Not measured in this snapshot: the weekly collection produced no record for this system (a declared gap). Last measured 2026-10-03. The next attempt is the next weekly snapshot.',
    } });
  });

  it.each([
    ['axis_threshold_recorded', false],
    ['axis_threshold_lost', true],
  ] as const)('keeps one immutable %s receipt with every changed axis', (kind, losing) => {
    const axes = [CITATION_AXIS, DEVELOPMENT_AXIS];
    const receipt = (changed: string[]) => {
      const base = entity('e_1', axes);
      const before = { ...base, convergent_axes: losing ? changed : [] };
      const after = { ...base, convergent_axes: losing ? [] : changed };
      return diffFeedEntries(
        snap('2026-08-08', '2026-w32', [before]), snap('2026-08-15', '2026-w33', [after]),
        { resolveState: (record, snapshot) => deriveMeasurementState(record, snapshot, 4), dropped: new Set() },
      ).filter(entry => entry.event_kind === kind);
    };
    const single = receipt([CITATION_AXIS]);
    const together = receipt(axes);
    expect(single).toHaveLength(1);
    expect(together.map(entry => entry.url)).toEqual([single[0].url]);
    expect(together[0].source_fields).toEqual(axes.map(axis => `/entities/e_1/convergent_axes/${axis}`).sort());
    expect(receipt([...axes].reverse())).toEqual(together);
  });

  it('preserves both published receipts when one axis rises and another falls in the same week', () => {
    const previous = snapshots.find(s => s.snapshot_date === '2026-09-12')!;
    const current = snapshots.find(s => s.snapshot_date === '2026-09-19')!;
    const receipts = diffFeedEntries(previous, current).filter(entry =>
      entry.entity_ids.includes('e_N0ZEZQYXT6K') && entry.event_kind.startsWith('axis_threshold_'));
    expect(receipts.map(({ event_kind, url, source_fields }) => [event_kind, url, source_fields])).toEqual([
      ['axis_threshold_lost', 'https://evidaxis.org/signals/observation-2026-w38-5f20e11a1fb36c4e/',
        ['/entities/e_N0ZEZQYXT6K/convergent_axes/openalex_citation_momentum']],
      ['axis_threshold_recorded', 'https://evidaxis.org/signals/observation-2026-w38-b2f2f99d1e38f2f8/',
        ['/entities/e_N0ZEZQYXT6K/convergent_axes/github_commit_velocity']],
    ]);
  });

  it('records threshold loss in feed without publishing a moment', () => {
    const priorEntity = { ...entity('e_1', [DEVELOPMENT_AXIS]), convergent_axes: [DEVELOPMENT_AXIS] };
    const currentEntity = entity('e_1', [DEVELOPMENT_AXIS]);
    const resolve = (candidate: any, snapshot: any) => deriveMeasurementState(candidate, snapshot, 4);
    const entries = diffFeedEntries(
      snap('2026-08-08', '2026-w32', [priorEntity]),
      snap('2026-08-15', '2026-w33', [currentEntity]),
      { resolveState: resolve, dropped: new Set() },
    );
    expect(entries.map((entry) => entry.event_kind)).toContain('axis_threshold_lost');
    expect(entries.some((entry) => entry.type === 'moment_signal')).toBe(false);
  });

  it('excludes losses from the first 100 site entries while keeping them in the complete JSON feed', () => {
    const rows = Array.from({ length: 140 }, (_, i) => ({ ...entity(`e_loss_${i}`, [DEVELOPMENT_AXIS]), convergent_axes: [DEVELOPMENT_AXIS] }));
    const previous = snap('2026-08-08', '2026-w32', rows);
    const current = snap('2026-08-15', '2026-w33', [
      ...rows.map(e => ({ ...e, convergent_axes: [] })), ...Array.from({ length: 110 }, (_, i) => entity(`e_new_${i}`, [DEVELOPMENT_AXIS])),
    ]);
    const full = diffFeedEntries(previous, current);
    expect(full.filter(e => e.event_kind === 'axis_threshold_lost')).toHaveLength(140);
    expect(jsonFeed(full).items.some(i => i.content_text.includes('no longer recorded'))).toBe(true);
    const site = siteFeedEntries([previous, current]);
    expect(site).toHaveLength(100);
    expect(JSON.stringify(site)).not.toContain('no longer recorded');
    expect(site.every(e => e.event_kind === 'measurement_activated')).toBe(true);
    expect(JSON.stringify(siteFeedEntries())).not.toContain('no longer recorded');
  });

  it('uses reference baseline events for incumbents and never publishes their convergence', () => {
    const peers = Array.from({ length: 4 }, (_, i) => entity(`e_peer_${i}`, [DEVELOPMENT_AXIS, CITATION_AXIS]));
    const incumbent = { ...entity('e_ref', [DEVELOPMENT_AXIS, CITATION_AXIS], true), incumbent: true };
    const previous = snap('2026-08-08', '2026-w32', peers);
    const current = snap('2026-08-15', '2026-w33', [...peers, incumbent]);
    const resolve = (candidate: any, snapshot: any) => deriveMeasurementState(candidate, snapshot, 4);
    const entries = diffFeedEntries(previous, current, { resolveState: resolve, dropped: new Set() });
    expect(entries.find((entry) => entry.entity_ids.includes('e_ref'))?.event_kind).toBe('reference_baseline_added');
    expect(entries.some((entry) => entry.event_kind === 'convergence_published' && entry.entity_ids.includes('e_ref'))).toBe(false);
  });

  it('uses the maximum publication date for Atom updated', () => {
    const base: any = {
      schema_version: 'typed_feed_entry_1', id: 'one', url: 'https://evidaxis.org/signals/one/',
      type: 'observation', event_kind: 'quiet_week', title: 'One', summary: 'One.',
      snapshot_date: '2026-08-15', period: '2026-w33', cohort: null, entity_ids: [], source_fields: [], state: {},
    };
    const atom = atomFeed([
      { ...base, date_published: '2026-08-15T08:00:00Z' },
      { ...base, id: 'two', url: 'https://evidaxis.org/signals/two/', date_published: '2026-08-16T08:00:00Z' },
    ]);
    expect(atom).toContain('<updated>2026-08-16T08:00:00Z</updated>');
  });
});
