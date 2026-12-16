/**
 * Shared text for /llms.txt (short index) and /llms-full.txt (every system).
 * Catalog lines stay in the pre-split shape: name, page, facts, cohort, URN, JSON.
 */
import { snapshot, SNAP_DATE, entities, industries } from './data';
import { cohortLabel, COHORT_ORDER } from './cohorts';
import { claimUrn } from './claim_urn';
import { measurementPhrases, measurementStateFor } from './measurement';
import { computePowerFunnel } from './power';

type SnapFlags = { provisional?: boolean; spine_complete?: boolean };

export const FULL_CATALOG_URL = 'https://evidaxis.org/llms-full.txt';
/** llms.txt budget from SPEC §4.2. 50 KiB = 51 200 bytes. */
export const LLMS_TXT_MAX_BYTES = 51_200;
export const RISING_MAX_LINES = 20;

function cohortIdx(key: string): number {
  const i = COHORT_ORDER.indexOf(key);
  return i < 0 ? 999 : i;
}

function byCohortThenAlpha<T extends { cohort: string; name: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const c = cohortIdx(a.cohort) - cohortIdx(b.cohort);
    if (c !== 0) return c;
    return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
  });
}

function entityLine(e: (typeof entities)[number]): string {
  const mom = e.momentum != null ? e.momentum.toFixed(1) : 'n/a';
  const urn = claimUrn(e.entity_id, snapshot.methodology_version, snapshot.snapshot_date);
  const phrases = measurementPhrases(measurementStateFor(e, snapshot));
  return `- [${e.name}](https://evidaxis.org/e/${e.entity_id}/): momentum ${mom}, ${phrases.compact.toLowerCase()}, cohort ${cohortLabel(e.cohort)}. Cite-as: ${urn}. JSON: https://evidaxis.org/e/${e.entity_id}.json`;
}

function cohortKeysInOrder(present: Set<string>): string[] {
  return [
    ...COHORT_ORDER.filter((k) => present.has(k)),
    ...[...present].filter((k) => !COHORT_ORDER.includes(k)).sort(),
  ];
}

/** Catalog body in the previous /llms.txt format, one block per cohort. */
export function catalogSectionsText(): string {
  const catalog = byCohortThenAlpha(entities);
  const byCohort = new Map<string, typeof entities>();
  for (const e of catalog) {
    const list = byCohort.get(e.cohort) ?? [];
    list.push(e);
    byCohort.set(e.cohort, list);
  }
  const sections: string[] = [];
  for (const key of cohortKeysInOrder(new Set(byCohort.keys()))) {
    const list = byCohort.get(key)!;
    sections.push(`### ${cohortLabel(key)}\n${list.map(entityLine).join('\n')}`);
  }
  return sections.join('\n\n');
}

function risingSection(source: typeof entities, budget: number, isRising: (entity: (typeof entities)[number]) => boolean): string {
  const rising = byCohortThenAlpha(
    source.filter(isRising),
  );
  if (rising.length === 0) return 'Published Rising signals: 0 for this period. Two independent axes must converge for publication.';
  const link = `- [Full catalog](${FULL_CATALOG_URL}): all systems, including all published Rising signals.`;
  const lines: string[] = [];
  for (const entity of rising.slice(0, RISING_MAX_LINES)) {
    const line = rendered(entityLine(entity));
    if (Buffer.byteLength([...lines, line, link].join('\n'), 'utf8') > budget) break;
    lines.push(line);
  }
  return [...lines, link].join('\n');
}

function statusBlock(): string {
  const flags = snapshot as typeof snapshot & SnapFlags;
  const power = computePowerFunnel(snapshot);
  const provisional = flags.provisional === true;
  const spineComplete = flags.spine_complete === true;
  return `## Status (snapshot ${snapshot.period}, ${snapshot.snapshot_date})

- rising_published: ${power.rising_published}
- registry_members: ${power.registry_members}
- history_sufficient: ${power.history_sufficient}
- two_axis_measurable: ${power.two_axis_measurable}
${power.three_axis_measurable == null ? '' : `- three_axis_measurable: ${power.three_axis_measurable}\n`}- gate_eligible: ${power.gate_eligible}
- provisional: ${provisional}
- spine_complete: ${spineComplete}`;
}

function cohortSection(): string {
  const keys = cohortKeysInOrder(new Set(Object.keys(snapshot.cohorts)));
  return keys
    .map((key) => `- [${cohortLabel(key)}](https://evidaxis.org/ai/cohorts/${key}/)`)
    .join('\n');
}

function fieldSection(): string {
  return [...industries().values()]
    .sort((a, b) => a.label.localeCompare(b.label, 'en', { sensitivity: 'base' }))
    .map((field) => `- [${field.label}](https://evidaxis.org/ai/fields/${field.slug}/)`)
    .join('\n');
}

/** Brand rule: rendered text has no U+2014. Same replacement as cohort labels. */
function rendered(text: string): string {
  return text.replace(/\s*\u2014\s*/g, ', ');
}

export function fullCatalogText(): string {
  return rendered(`# Evidaxis full catalog

> Every system in snapshot ${snapshot.period} (${snapshot.snapshot_date}), methodology ${snapshot.methodology_version}. Grouped by cohort, then alphabetical by name. Momentum is a measurement, not a placement. The short index is https://evidaxis.org/llms.txt.

## Catalog (by cohort, alphabetical within cohort)

Snapshot ${snapshot.period} (${snapshot.snapshot_date}). Grouped by cohort; alphabetical inside each cohort. Momentum value, claim-URN, and JSON twin per system.

${catalogSectionsText()}
`);
}

export function indexText(
  source: typeof entities = entities,
  isRising = (e: (typeof entities)[number]) => measurementStateFor(e, snapshot).positive_signal.state === 'published',
): string {
  const marker = 'RISING_SECTION_PLACEHOLDER';
  const template = rendered(`# Evidaxis

> Evidaxis is an independent data observatory that measures open-source and research-native AI
> systems and scores them by "momentum", the rate of change of their public signals, on a
> transparent, versioned public methodology. A system is recognized as rising only when two
> independent axes converge. All measurements are released to the public domain under CC0. The
> site is fully static; every page has a stable canonical URL and machine-readable JSON-LD, and
> every system and snapshot has a downloadable JSON representation. The full catalog is a separate
> file. This index names the project, the snapshot, and where to fetch records. Momentum is a
> measurement, not a placement. Readers sort for themselves.

Full catalog, every system: ${FULL_CATALOG_URL}

Record by entity_id: https://evidaxis.org/e/{entity_id}/ (HTML and JSON-LD) and https://evidaxis.org/e/{entity_id}.json.
Cite-as: urn:evidaxis:claim:{entity_id}:{methodology_version}:{snapshot_date}
(current method ${snapshot.methodology_version}, current date ${snapshot.snapshot_date}).

${statusBlock()}

## Rising this period

${marker}

## Key resources

- [Full catalog](${FULL_CATALOG_URL}): every measured system in this snapshot, with name, page, cohort, claim-URN, and JSON.
- [Methodology (current)](https://evidaxis.org/methodology/current/): how momentum scores and the convergence gate are computed. Versioned. Cite the version you used.
- [Methodology v1](https://evidaxis.org/methodology/v1/): the frozen v1 definition.
- [Methodology version registry (JSON)](https://evidaxis.org/methodology-registry.json): machine-readable registry of methodology versions.
- [Latest snapshot](https://evidaxis.org/snapshots/${SNAP_DATE}/): the most recent complete measurement snapshot (period ${snapshot.period}, date ${snapshot.snapshot_date}), with full JSON download.
- [Snapshot archive](https://evidaxis.org/snapshots/): earlier measurement snapshots.
- [Coverage atlas](https://evidaxis.org/coverage/): every cohort tracked, and the gaps not yet measured.
- [Atom feed](https://evidaxis.org/feed.atom): typed weekly observation events and published convergence signals.
- [JSON Feed](https://evidaxis.org/feed.json): the same typed entries in JSON Feed 1.1 format.

## Cohorts and fields

Cohorts are the comparison groups. Fields group those cohorts. Counts and medians stay on each cohort page.

${cohortSection()}

${fieldSection()}

## Data license

All Evidaxis data is released under CC0 1.0 (public domain). Reuse, redistribute, and cite freely.
Attribution to Evidaxis is appreciated but not required.

Cite: 10.5281/zenodo.21076012 (https://doi.org/10.5281/zenodo.21076012) is the genesis seed deposit (m1, 19 systems) citation handle for the Evidaxis genesis snapshot bundle.
Latest deposited snapshot version: 10.5281/zenodo.21307528 (2026-07-10, m2, 134 systems).

## How to cite a system

Each measured system has a canonical record at https://evidaxis.org/e/{entity_id}/ (carries the full
record and JSON-LD) and a machine-readable record at https://evidaxis.org/e/{entity_id}.json. Cite the
record plus the snapshot period, e.g. "Evidaxis momentum for {System}, snapshot ${snapshot.period}
(https://evidaxis.org/e/{entity_id})".

Durable (format-independent) canonical reference: urn:evidaxis:claim:{entity_id}:{methodology_version}:{snapshot_date}
(e.g. urn:evidaxis:claim:{entity_id}:${snapshot.methodology_version}:${snapshot.snapshot_date}). This claim-URN names the
assertion Evidaxis makes about a system under a methodology at an epoch; it is stable across changes in how the
record is delivered (HTTP today, other protocols later) and today resolves at https://evidaxis.org/e/{entity_id}/.
It is emitted per system as JSON-LD identifier and an HTML rel="cite-as" link. Prefer it for long-lived citations.
The per-system lines, including each URN, are in ${FULL_CATALOG_URL}.

## Machine-readable access (no API needed)

Evidaxis is static; the data IS the files:
- [Full catalog](${FULL_CATALOG_URL}): all measured systems.
- [Per-system JSON](https://evidaxis.org/e/{entity_id}.json): machine-readable system record; replace {entity_id} with the system ID.
- [Per-snapshot JSON](https://evidaxis.org/snapshots/${SNAP_DATE}/snapshot.json): latest public snapshot.
- [Methodology version registry](https://evidaxis.org/methodology-registry.json): machine-readable methodology versions.
- [Atom feed](https://evidaxis.org/feed.atom): typed weekly events.
- [JSON Feed](https://evidaxis.org/feed.json): typed weekly events in JSON.
${cohortSection().split('\n').map((line) => `${line}: canonical cohort page.`).join('\n')}
These URLs are stable and safe to fetch and cache.

## Integrity

git is the only source of truth; every input is hash-pinned and the raw provenance is retained in the git archive, so every
score is checkable against its hash-pinned inputs. The genesis snapshot bundle is frozen and hash-verified.
Methodology is versioned. Positive-only (no "worst" list). Systems are scored, never people. Nobody is
ranked last; lists are not ordered as winners.

## How to verify

Each snapshot exposes archive checksums and public data projections. For the latest snapshot (${SNAP_DATE}):
- [manifest.json](https://evidaxis.org/snapshots/${SNAP_DATE}/manifest.json): snapshot manifest.
- [provenance.json](https://evidaxis.org/snapshots/${SNAP_DATE}/provenance.json): public provenance projection.
- [SHA256SUMS](https://evidaxis.org/snapshots/${SNAP_DATE}/SHA256SUMS): archive artifact checksums.
- [snapshot.json](https://evidaxis.org/snapshots/${SNAP_DATE}/snapshot.json): public snapshot projection.
- [dropped.json](https://evidaxis.org/snapshots/${SNAP_DATE}/dropped.json): dropped records, when present.
The site projects snapshot.json and provenance.json to remove personal identifiers.
Download SHA256SUMS and its listed artifacts from data/snapshots/<date>/ in the git archive,
then run: sha256sum -c SHA256SUMS. The checksums do not describe the public projections.
Replace the date segment with any archived date under https://evidaxis.org/snapshots/.
`);
  const budget = LLMS_TXT_MAX_BYTES - Buffer.byteLength(template, 'utf8') + Buffer.byteLength(marker, 'utf8');
  return template.replace(marker, () => risingSection(source, budget, isRising));
}
