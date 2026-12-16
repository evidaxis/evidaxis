import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';

it('reprojects published b1 and dated downloads with the current owner classification', async () => {
  const id = 'e_KR3M8ESKAEW';
  const fixture = process.env.EVIDAXIS_ETL_DIR!;
  const snapshot = JSON.parse(readFileSync(join(process.env.EVIDAXIS_DATA_DIR!, 'snapshots/2026-07-03/snapshot.json'), 'utf8'));
  const entity = snapshot.entities.find((e: { entity_id: string }) => e.entity_id === id);
  const registry = JSON.parse(readFileSync(join(fixture, 'owner_types.json'), 'utf8'));
  const owner = registry.repos[entity.github_repo];
  expect(owner.owner_type).toBe('Organization');
  const paper = snapshot.entities.find((e: { entity_id: string }) => e.entity_id === 'e_J32HBKYVHAT');
  const root = mkdtempSync(join(tmpdir(), 'evx-reclassification-'));
  try {
    owner.owner_type = 'User';
    registry.repos[paper.github_repo].owner_type = 'User';
    writeFileSync(join(root, 'owner_types.json'), JSON.stringify(registry));
    copyFileSync(join(fixture, 'project_accounts.json'), join(root, 'project_accounts.json'));
    // The registry must be in place before the routes import the archive.
    vi.stubEnv('EVIDAXIS_ETL_DIR', root);
    const route = await import('../../pages/e/[id]/[asset]');
    const cohorts = await import('../../pages/ai/cohorts/[cohort]/[asset].csv');
    const paths = route.getStaticPaths(), peers = cohorts.getStaticPaths();
    for (const release of ['f1f2495d518d-b1', '2026-07-03-f1f2495d518d-b2']) {
      const asset = 'values-' + release;
      const path = paths.find(p => p.params.id === id && p.params.asset === asset + '.csv');
      const body = await (await route.GET(path as any)).text();
      expect(body.includes(owner.full_name)).toBe(false);
      expect(body.includes('/repositories/' + owner.repo_id + '/stats/commit_activity')).toBe(true);
      const cohort = peers.find(p => p.params.cohort === entity.sub_niche && p.params.asset === asset);
      const csv = await (await cohorts.GET(cohort as any)).text();
      expect(csv.includes(id + ',System ' + id + ',')).toBe(true);
      // This fixture still has the reclassified handle in a paper title.
      // A checksum warning must never replace the existing privacy failure.
      const blocked = paths.find(p => p.params.id === paper.entity_id && p.params.asset === asset + '.csv');
      expect(() => route.GET(blocked as any)).toThrow(/person_free violation/);
    }
  } finally {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  }
});
