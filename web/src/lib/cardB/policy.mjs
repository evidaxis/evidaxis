import assignment from '../../data/canary-assignment.json' with { type: 'json' };

export const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const HEADLINE_EXPERIMENT = new Set(assignment.pairs.flatMap(p => [p.control, p.treatment]));

function canonicalHref(entityId, url) {
  if (CROCKFORD.indexOf(entityId.at(-1)) < 0) throw new Error(`Invalid Crockford entity id: ${entityId}`);
  const canonical = new URL(url, 'https://evidaxis.org');
  canonical.pathname = canonical.pathname.replace(/\/?$/, '/');
  return canonical.href;
}

// Arm of the 2026-09-26 template experiment (FOUNDATION-RETROFIT-CARDS-PREREG-2026-09-23).
// Kept unchanged for analysis and history; the served template is presentsTemplateB.
export function isTemplateB(entityId, url = `/e/${entityId}/`) {
  const href = canonicalHref(entityId, url);
  return CROCKFORD.indexOf(entityId.at(-1)) % 2 === 0 && !HEADLINE_EXPERIMENT.has(href)
    && !HEADLINE_EXPERIMENT.has(`https://evidaxis.org/e/${entityId}/`);
}

// The 48 headline-experiment URLs keep their shell byte for byte.
export function isProtectedShell(entityId, url = `/e/${entityId}/`) {
  return HEADLINE_EXPERIMENT.has(canonicalHref(entityId, url))
    || HEADLINE_EXPERIMENT.has(`https://evidaxis.org/e/${entityId}/`);
}

// CARD-PRESENTATION-POLICY-2026-12-16: every other card, the former A arm
// included, renders template B.
export function presentsTemplateB(entityId, url = `/e/${entityId}/`) {
  return !isProtectedShell(entityId, url);
}

const PRIMARY = new Set(['commits', 'commit_series', 'citations', 'citation_series', 'dependents', 'dependents_series', 'stars']);

// One decision for the HTML robots tag, the JSON export, every sitemap and the
// post-build audit. All of them read the same serialized evidence. A card is
// admitted by its measurements from the first observation (amendment of
// 2026-09-23); only the protected shells keep the four-observation rule.
export function cardIndexability(record) {
  const id = record.entity.entity_id;
  if (record.display?.template !== 'B') {
    if (presentsTemplateB(id, record.canonical)) return { indexable: false, reason: 'missing_b_projection' };
    return record.measurement_state?.history_sufficiency?.state === 'sufficient'
      ? { indexable: true, reason: 'history_sufficient' } : { indexable: false, reason: 'history_insufficient' };
  }
  const measured = (record.readings ?? []).filter(r => r.entity_id === id
    && r.source && r.date && (Number.isFinite(r.value)
      || (Array.isArray(r.value) && r.value.length > 0 && r.value.every(Number.isFinite))));
  const keys = new Set(measured.filter(r => PRIMARY.has(r.key)).map(r => r.key));
  if (keys.size < 2) return { indexable: false, reason: 'fewer_than_two_measurements' };
  const comparison = record.display.answer_comparison;
  if (record.display.niche_assigned === false) {
    return comparison === null && !/\bniche median\b/i.test(record.display.answer)
      ? { indexable: true, reason: 'measured_without_niche' } : { indexable: false, reason: 'unassigned_niche_comparison' };
  }
  return /\bmedian\b/i.test(record.display.answer)
    && measured.some(r => r.key === comparison?.key && Number.isFinite(r.value)
      && Number.isFinite(comparison?.median) && comparison.n > 0
      && record.display.answer.includes(String(comparison.rendered_value)))
    ? { indexable: true, reason: 'measured_with_niche_comparator' } : { indexable: false, reason: 'no_valid_niche_comparator' };
}

export function isIndexable(record) {
  return cardIndexability(record).indexable;
}
