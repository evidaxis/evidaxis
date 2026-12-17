// Failure paths of static pairs on fixed in-memory records (review 2026-12-17). No live archive:
// a gap, a rename or a new snapshot in the real data cannot change these results.
import { describe, expect, it } from 'vitest';
import evidence from '../data/comparison-evidence.json';
import { assemblePair, buildPair, distinctAnswers, pairHistory, type PairSystem } from './compare-pairs';
import { toolSystem } from './compare-tool';
import type { EvidencePair } from './compare';
import type { Entity, Snapshot } from './data';

// Two organisation repositories of the unit fixture registry give the records a fixed identity.
const REPO = { A: 'ARISE-Initiative/robosuite', B: 'ChatGPTNextWeb/NextChat' };
const IDS = ['e_TESTA00001', 'e_TESTB00002'] as const;
const day = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const labels = Array.from({ length: 14 }, (_, i) => day('2026-09-19', 7 * i));
const captured = (label: string) => day(label, 2);   // collected two days after the weekly label

const entity = (id: string, repo: string, i: number, datedDependents = true) => ({
  entity_id: id, name: id === IDS[0] ? 'Alpha' : 'Beta', slug: id.toLowerCase(), entity_type: 'repo', homepage: null,
  github_repo: repo, openalex_work_ids: [],
  axes: {
    github_commit_velocity: { recent_weekly_commits: 10 + i, stars_not_scored: 1_000 + i },
    openalex_citation_momentum: { status: 'absent', total_citations: 0 },
    deps_direct_dependents_momentum: { status: 'scored', latest: 50 + i, as_of_partition: datedDependents ? day(labels[i] ?? labels[0], -5) : null },
  },
}) as unknown as Entity;
const snap = (label: string, entities: Entity[]) =>
  ({ snapshot_date: label, captured_at: `${captured(label)}T03:00:00+00:00`, entities }) as unknown as Snapshot;
const archive = (undatedFrom = Infinity) => labels.map((label, i) =>
  snap(label, [entity(IDS[0], REPO.A, i), entity(IDS[1], REPO.B, i, i < undatedFrom)]));

const claim = (name: string, repoId: number) => ({ name, repository: 'org/repo', repo_id: repoId, identity: 'confirmed',
  identity_note: 'fixture', purpose: `${name} is a fixture system.`, source: `gh:${repoId}`, checked: '2026-12-17' });
const pair: EvidencePair = {
  ids: [...IDS], query: 'alpha vs beta', relation: 'same_task', task: 'A fixture task.', scenarios: ['One.', 'Two.'],
  demand: { value: 30, month: '2026-11', annual_average: 30, measured: '2026-12-13', market: 'us', meets: 'dataforseo_30' },
  difference: { text: 'A fixture difference.', sources: ['gh:154626012'] },
  systems: { [IDS[0]]: claim('Alpha', 154626012), [IDS[1]]: claim('Beta', 612344730) },
};
const side = (id: string, snaps: Snapshot[], latest: string): PairSystem => ({
  id, name: pair.systems[id].name, claim: pair.systems[id], repoLabel: 'fixture', repoUrl: null, ...pairHistory(id, snaps, latest),
});
const assemble = (snaps: Snapshot[], latest = labels.at(-1)!) => assemblePair(pair, side(IDS[0], snaps, latest), side(IDS[1], snaps, latest));

describe('pair history stops at the selected latest snapshot', () => {
  it('a snapshot after the latest pointer changes neither history nor the pair', () => {
    const future = snap(day(labels.at(-1)!, 7), [entity(IDS[0], REPO.A, 99), entity(IDS[1], REPO.B, 99)]);
    const latest = labels.at(-1)!;
    const history = pairHistory(IDS[0], [...archive(), future], latest);
    expect(history.dates).toEqual(labels);
    const plain = assemble(archive()), withFuture = assemble([...archive(), future]);
    expect('csv' in withFuture && withFuture.csv).toBe('csv' in plain && plain.csv);
  });
});

describe('a pair that loses admission is excluded, not thrown', () => {
  it('admits three families over the common window', () => {
    const built = assemble(archive());
    expect('excluded' in built).toBe(false);
  });
  it('undated dependents leave that family out and name it plainly, the pair stays published', () => {
    const built = assemble(archive(0));
    if ('excluded' in built) throw new Error('two families must still publish the pair');
    expect(built.admission.families).toEqual(['commits', 'stars']);
    expect(built.answer).toContain('No dated deps.dev dependents recorded for Beta in these weeks.');
    expect(built.answer).toContain('No OpenAlex citations recorded for Alpha or Beta in these weeks.');
  });
  it('a system seen in one common weekly snapshot excludes the pair with that reason, without throwing', () => {
    const snaps = labels.map((label, i) => snap(label, i === labels.length - 1
      ? [entity(IDS[0], REPO.A, i), entity(IDS[1], REPO.B, i)] : [entity(IDS[0], REPO.A, i)]));
    let built: ReturnType<typeof assemble> | undefined;
    expect(() => { built = assemble(snaps); }).not.toThrow();
    expect(built && 'excluded' in built && built.reasons.join(' ')).toMatch(/1 common weekly dates, fewer than 2/);
  });
  it('a pair without any measured family is excluded with that reason', () => {
    const blank = (id: string, repo: string, i: number) => {
      const e = entity(id, repo, i) as unknown as { axes: Record<string, Record<string, unknown>> };
      e.axes.github_commit_velocity = {}; e.axes.deps_direct_dependents_momentum = { status: 'out_of_panel' };
      return e as unknown as Entity;
    };
    const snaps = labels.map((label, i) => snap(label, [blank(IDS[0], REPO.A, i), blank(IDS[1], REPO.B, i)]));
    const built = assemble(snaps);
    expect('excluded' in built && built.reasons.join(' ')).toMatch(/0 comparable measure families, fewer than 1/);
  });
  it('an answer that repeats another pair once names are removed excludes the later pair, not the build', () => {
    const built = assemble(archive());
    const twin = { ...built, query: 'alpha vs beta again' } as typeof built;
    const [first, second] = distinctAnswers([built, twin]);
    expect('excluded' in first).toBe(false);
    expect('excluded' in second && second.reasons.join(' ')).toMatch(/repeats another pair/);
  });
  it('the heading follows the searched order while the URL keeps the ID order', () => {
    const built = assemblePair({ ...pair, query: 'beta vs alpha' }, side(IDS[0], archive(), labels.at(-1)!), side(IDS[1], archive(), labels.at(-1)!));
    if ('excluded' in built) throw new Error('fixture pair must be admitted');
    expect(built.headline).toBe('Beta vs Alpha');
    expect(built.path).toBe(`/compare/${IDS[0]}/${IDS[1]}/`);
    expect(built.names).toEqual(['Alpha', 'Beta']);
  });
  it('a system the archive does not resolve excludes the pair with an identity reason', () => {
    // The unit fixture archive holds neither pilot system.
    const pilot = (evidence.pairs as EvidencePair[])[0];
    const built = buildPair(pilot);
    expect('excluded' in built && built.reasons.join(' ')).toMatch(/not in the archive/);
  });
});

describe('the weekly label and the capture day stay separate', () => {
  const built = assemble(archive());
  const last = labels.at(-1)!, lastCaptured = captured(last);
  it('answer, CSV and chart text date the last reading by its capture day', () => {
    if ('excluded' in built) throw new Error('fixture pair must be admitted');
    expect(built.answer).toContain(`captured on ${lastCaptured}`);
    expect(built.csv).toContain(`${last},Stars,stars,count at capture,${lastCaptured},`);
    const stars = built.charts.find(c => c.family === 'stars')!.svg;
    expect(stars).toContain(`recorded on ${lastCaptured}`);
    expect(stars).not.toContain(`recorded on ${last}`);
    // The axis still names the weekly snapshots.
    expect(stars).toContain(`>${labels.at(-13)}</text>`);
    expect(stars).toContain(`>${last}</text>`);
  });
  it('tool readings keep the label and carry the capture day', () => {
    const system = toolSystem(entity(IDS[0], REPO.A, 0), last, undefined, lastCaptured);
    expect(system.snapshot).toBe(last);
    expect(system.readings.map(r => r.date)).toEqual([lastCaptured, lastCaptured, day(labels[0], -5), lastCaptured]);
  });
});
