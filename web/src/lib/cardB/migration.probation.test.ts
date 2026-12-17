import { expect, it } from 'vitest';
import { entityUniverse } from '../archive';
import { cardBFor } from './context';
import { HEADLINE_EXPERIMENT, cardIndexability, isTemplateB, presentsTemplateB } from './policy.mjs';
import { FORMER_A_MIGRATION, cardLastmod, transitionOf } from './presentation.mjs';
import { wasTemplateA } from './published.mjs';

// The P8a conversion on the live archive. Every card outside the 48 shells
// renders B; former A are the systems published as A in the reviewed inventory.
// The full census (2026-12-12: 3,578 former A, all admitted, 280 newly) is in the
// release record; the build audit checks every card, this guards the classification.
it('classifies every system and admits a stratified sample of former A by its own measurements', async () => {
  const formerA: typeof entityUniverse = [];
  for (const record of entityUniverse) {
    const id = record.entity.entity_id;
    if (HEADLINE_EXPERIMENT.has(`https://evidaxis.org/e/${id}/`)) {
      expect(presentsTemplateB(id), id).toBe(false);
      expect(transitionOf(id), id).toBeUndefined();
      continue;
    }
    expect(presentsTemplateB(id), id).toBe(true);
    // Checked against the inventory itself, not through transitionOf. A later
    // admission with A parity, even on a recaptured Saturday, was never A.
    const migrated = !isTemplateB(id) && wasTemplateA(id);
    expect(transitionOf(id), id).toBe(migrated ? FORMER_A_MIGRATION.snapshot : undefined);
    const lastmod = migrated && record.lastSeenSnapshot < FORMER_A_MIGRATION.released ? FORMER_A_MIGRATION.released : record.lastSeenSnapshot;
    expect(cardLastmod(id, record.lastSeenSnapshot), id).toBe(lastmod);
    if (migrated) formerA.push(record);
  }
  expect(formerA.length).toBeGreaterThan(0);
  // Absent at the transition, in a niche, and the first 30 others by ID.
  const byId = [...formerA].sort((a, b) => a.entity.entity_id.localeCompare(b.entity.entity_id));
  const strata = new Set([...byId.filter(r => r.lastSeenSnapshot < FORMER_A_MIGRATION.snapshot),
    ...byId.filter(r => r.entity.cohort !== 'unassigned-v1'), ...byId.slice(0, 30)]);
  const reasons: Record<string, number> = {};
  for (const [i, record] of [...strata].entries()) {
    if (i % 25 === 0) await new Promise(resolve => setImmediate(resolve));
    const id = record.entity.entity_id;
    const m = cardBFor(record);
    expect(m.display.template, id).toBe('B');
    const decision = cardIndexability({ entity: record.entity, canonical: `https://evidaxis.org/e/${id}/`, display: m.display, readings: m.readings });
    reasons[decision.reason] = (reasons[decision.reason] ?? 0) + 1;
    // A defect, not missing data, would surface here: B always projects a niche answer.
    expect(['missing_b_projection', 'unassigned_niche_comparison'], id).not.toContain(decision.reason);
  }
  console.log('P8a sample ' + JSON.stringify({ formerA: formerA.length, sampled: strata.size, reasons }));
  expect(strata.size).toBeGreaterThanOrEqual(30);
}, 600_000);
