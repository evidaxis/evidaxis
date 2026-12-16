/** JSON-LD builders. v1 frozen external contract  -  property names are load-bearing
 *  (Google indexes them, LLMs train on them). Do not rename. */
import type { DepsSignal, Entity, Snapshot } from './data';
import { publicHomepage, publicOwnerType, publicRepoUrl, snapshots } from './data';
import { hasSnapshotArtifact } from './archive';
import { measurementPhrases, measurementStateFor } from './measurement';

import registry from './methodology-registry.json';
import { AXIS3_ATTRIBUTION, DEPENDENTS_AXIS, axis3Estimand, dailyDependentsDescription, methodologyAxes, methodologyEntry } from './methodology';

const SITE = 'https://evidaxis.org';
const CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/';
const ORG_ID = `${SITE}/#org`;
const CATALOG_ID = `${SITE}/#catalog`;
const FOUNDED = '2026-06';
// Genesis dataset DOI (Zenodo): the m1 / 19-system seed deposit of 2026-06-27.
// Cited as-is only on that snapshot page; elsewhere labeled "genesis seed deposit".
// Organization + DataCatalog carry it as an identifier + zenodo.org record sameAs;
// future weekly snapshots mint their own version DOIs under the concept DOI.
const GENESIS_SNAPSHOT = '2026-06-27';
const GENESIS_DOI = '10.5281/zenodo.21076012';
const GENESIS_DOI_URL = `https://doi.org/${GENESIS_DOI}`;
const GENESIS_ZENODO_RECORD = 'https://zenodo.org/records/21076012';
const DOI_IDENTIFIER = {
  '@type': 'PropertyValue',
  propertyID: 'DOI',
  value: GENESIS_DOI,
  url: GENESIS_DOI_URL,
};
// sameAs: institutional profiles only. No people links (person-free policy).
// Wikidata QID lands later (WP-I) once notability is anchored by this DOI.
const SAME_AS = [
  'https://github.com/evidaxis',
  'https://x.com/evidaxis',
  'https://huggingface.co/evidaxis',
  GENESIS_ZENODO_RECORD,
  // FAIRsharing knowledgebase record, curator-accepted 2026-10-01.
  'https://fairsharing.org/10.25504/FAIRsharing.70181b',
];

// Durable, VERSIONED methodology permalink for a given methodology_version. Records
// cite the version they were computed under, never the moving /methodology/current/
// alias, so a frozen citation never drifts when "current" advances (METHODOLOGY-VERSIONING.md).
const methodologyPath = (version: string) => SITE + methodologyEntry(version).page;

const typeForEntity = (t: string) =>
  t === 'org' || t === 'company' || t === 'lab' ? 'Organization'
  : t === 'model' || t === 'product' || t === 'app' ? 'SoftwareApplication'
  : 'SoftwareSourceCode';

// Self-consistent Organization stub spread into every @graph so deep pages resolve
// their creator/publisher @id locally; the full node on home/about accretes by @id.
const orgRef = () => ({ '@type': 'Organization', '@id': ORG_ID, name: 'Evidaxis', url: SITE + '/' });
// Self-consistent DataCatalog reference. Google's Dataset validator warns when an
// includedInDataCatalog node carries only @id ("Either name or url should be
// specified"), so every reference ships name + url (GSC 2026-07-14).
const catalogRef = () => ({ '@type': 'DataCatalog', '@id': CATALOG_ID, name: 'Evidaxis Open Measurements', url: SITE + '/' });

/** Snapshot Dataset entries for DataCatalog enumeration (every frozen archive date).
 *  Each must be a VALID standalone Dataset: Google's rich-result validator flags a
 *  missing `description` as a critical error (invalid, not rich-result eligible) and
 *  missing creator/license as warnings (GSC 2026-07-14). So every enumerated snapshot
 *  carries description + creator + license, not just @id/name/url. */
function catalogSnapshotEntries() {
  return snapshots.map((snap) => ({
    '@type': 'Dataset',
    '@id': `${SITE}/snapshots/${snap.snapshot_date}/#dataset`,
    name: `Evidaxis snapshot ${snap.snapshot_date}`,
    url: `${SITE}/snapshots/${snap.snapshot_date}/`,
    description: `Evidaxis measurement snapshot for ${snap.snapshot_date}: momentum scores and per-axis signals for ${snap.counts.entities} open AI systems, computed on methodology ${snap.methodology_version}. Released to the public domain under CC0.`,
    license: CC0,
    isAccessibleForFree: true,
    creator: { '@id': ORG_ID },
    publisher: { '@id': ORG_ID },
  }));
}

export function orgGraph() {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': ORG_ID,
        name: 'Evidaxis',
        alternateName: 'Evidaxis Observatory',
        url: SITE + '/',
        slogan: 'An observatory of momentum in open AI systems',
        description:
          'Evidaxis is an independent data observatory that measures open-source and research-native AI systems by the rate of change of their public signals, and publishes the results as open datasets under CC0.',
        disambiguatingDescription:
          'Independent open-data observatory measuring open-source AI momentum; not a company, product, or person.',
        foundingDate: FOUNDED,
        logo: { '@type': 'ImageObject', url: SITE + '/logo.png', width: 600, height: 600 },
        image: SITE + '/logo.png',
        knowsAbout: ['momentum measurement', 'open-source AI', 'software ecosystems', 'open data', 'scientometrics'],
        identifier: DOI_IDENTIFIER,
        sameAs: SAME_AS,
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE}/#website`,
        url: SITE + '/',
        name: 'Evidaxis',
        description: 'Open observatory scoring AI systems by measured momentum, published as CC0 datasets.',
        inLanguage: 'en',
        publisher: { '@id': ORG_ID },
      },
      {
        '@type': 'DataCatalog',
        '@id': CATALOG_ID,
        name: 'Evidaxis Open Measurements',
        description: 'The open corpus of Evidaxis measurements: weekly snapshots and per-cohort momentum measurements of open-source AI systems, released under CC0.',
        url: SITE + '/',
        license: CC0,
        isAccessibleForFree: true,
        identifier: DOI_IDENTIFIER,
        publisher: { '@id': ORG_ID },
        creator: { '@id': ORG_ID },
        // Every frozen snapshot Dataset in the archive (WP-C enumeration via archive.ts).
        dataset: catalogSnapshotEntries(),
      },
    ],
  };
}

export function entityGraph(e: Entity, snap: Snapshot, urn?: string, depsSig?: DepsSignal | null) {
  const a1 = e.axes.github_commit_velocity;
  const a2 = e.axes.openalex_citation_momentum;
  const a3 = e.axes.deps_direct_dependents_momentum;
  const axisCount = methodologyAxes(snap.methodology_version).length;
  const vars: any[] = [];
  const measurementState = measurementStateFor(e, snap);
  const statePhrases = measurementPhrases(measurementState, snap.methodology_version);
  if (e.momentum != null)
    vars.push({ '@type': 'PropertyValue', name: 'Evidaxis Momentum Score', value: e.momentum, minValue: 0, maxValue: 100, unitText: 'points', measurementTechnique: methodologyPath(snap.methodology_version) });
  if (a1.cohort_z != null)
    vars.push({ '@type': 'PropertyValue', name: 'Development-velocity z-score (within cohort)', value: a1.cohort_z });
  if (a2.cohort_z != null)
    vars.push({ '@type': 'PropertyValue', name: 'Citation-momentum z-score (within cohort)', value: a2.cohort_z });
  if (axisCount === 3 && a3?.status === 'scored') {
    vars.push({ '@type': 'PropertyValue', name: 'Direct-dependents momentum (deps.dev)', value: a3.cohort_z,
      description: `${axis3Estimand(snap.methodology_version)} As-of partition ${a3.as_of_partition}; ${a3.points_reconstructable} of ${a3.points} points are reconstructed history. ${AXIS3_ATTRIBUTION}`,
      measurementTechnique: `${methodologyPath(snap.methodology_version)}#dependents` });
  }
  // The daily REST count and the scored weekly union are separate series.
  if (depsSig)
    vars.push({ '@type': 'PropertyValue', name: 'Daily dependents count (unscored)', value: depsSig.value, description: dailyDependentsDescription(snap.methodology_version) });
  vars.push(
    { '@type': 'PropertyValue', name: 'Weekly observation history', value: measurementState.history_sufficiency.weekly_observations, minValue: 0, unitText: 'weekly observations' },
    { '@type': 'PropertyValue', name: 'Measurable axis count', value: measurementState.axis_coverage.measurable_axis_count, minValue: 0, maxValue: axisCount, unitText: 'axes' },
    { '@type': 'PropertyValue', name: 'Gate eligibility state', value: measurementState.gate_eligibility.state },
    { '@type': 'PropertyValue', name: 'Positive signal state', value: measurementState.positive_signal.state },
  );

  const desc =
    `Independent Evidaxis measurement of ${e.name}, an open ${e.entity_type} in the ${e.sub_niche} cohort. ` +
    (e.momentum != null ? `Momentum score ${e.momentum.toFixed(1)}/100. ` : '') +
    `${statePhrases.axis_coverage} ${statePhrases.gate} ` +
    `Computed on Evidaxis methodology ${snap.methodology_version} from public signals (snapshot ${snap.snapshot_date}).`;

  const paperId = e.openalex_work_ids?.[0];
  const ownerType = publicOwnerType(e);
  const repoUrl = publicRepoUrl(e);
  // An organization path that repeats a personal owner is withheld; its homepage
  // fallback is not a code repository.
  const sourceRepo = ownerType === 'Organization' && repoUrl?.startsWith('https://github.com/') ? repoUrl : null;
  const homepage = publicHomepage(e);
  const publicUrls = [...new Set([repoUrl, homepage].filter((url): url is string => !!url))];
  const recordUrl = `${SITE}/e/${e.entity_id}/`;
  const entityId = `${SITE}/e/${e.entity_id}/#entity`;
  // Per-measurement Dataset @id = claim-URN when present (date-epoched primary graph key).
  // HTTPS record stays on url + mainEntityOfPage so crawlers still resolve a page.
  // CLAIM-URN.md lock (re-read 2026-07-10 night): @id stays an HTTP-resolvable IRI;
  // the URN lives in identifier + rel=cite-as until a /resolve/{urn} layer ships.
  const datasetId = `${recordUrl}#dataset`;
  const sourceId = `${SITE}/e/${e.entity_id}/#source`;

  const entityNode: any = {
    '@type': typeForEntity(e.entity_type),
    '@id': entityId,
    name: e.name,
    description: `${e.name}, an open AI system in the ${e.sub_niche} cohort, measured by Evidaxis.`,
    subjectOf: { '@id': datasetId },
  };
  if (homepage ?? repoUrl) entityNode.url = homepage ?? repoUrl;
  if (publicUrls.length) entityNode.sameAs = publicUrls;
  if (paperId) entityNode.citation = { '@type': 'ScholarlyArticle', '@id': `https://openalex.org/${paperId}`, sameAs: `https://openalex.org/${paperId}` };
  // codeRepository belongs on SoftwareSourceCode (schema.org), not on Organization /
  // SoftwareApplication. When the measured repo is publishable (org-owned; person_free
  // withholds github URLs for user-owned repos), emit a linked SoftwareSourceCode node.
  if (sourceRepo) {
    entityNode.isBasedOn = { '@id': sourceId };
  }

  const graph: any[] = [
    orgRef(),
    {
      '@type': 'Dataset',
      '@id': datasetId,
      name: `Evidaxis measurement: ${e.name}`,
      description: desc,
      url: recordUrl,
      mainEntityOfPage: recordUrl,
      identifier: urn
        ? [e.entity_id, { '@type': 'PropertyValue', propertyID: 'claim-urn', value: urn }]
        : e.entity_id,
      license: CC0,
      isAccessibleForFree: true,
      creator: { '@id': ORG_ID },
      publisher: { '@id': ORG_ID },
      includedInDataCatalog: catalogRef(),
      datePublished: snap.snapshot_date,
      dateModified: snap.snapshot_date,
      temporalCoverage: snap.snapshot_date,
      isBasedOn: `${SITE}/snapshots/${snap.snapshot_date}/`,
      citation: {
        '@type': 'CreativeWork',
        '@id': `${methodologyPath(snap.methodology_version)}#doc`,
        name: `Evidaxis Methodology ${snap.methodology_version}`,
        url: methodologyPath(snap.methodology_version),
        version: snap.methodology_version,
      },
      measurementTechnique: methodologyPath(snap.methodology_version),
      keywords: ['AI', e.industry, e.sub_niche, 'momentum', 'open source'],
      ...(publicUrls.length ? { sameAs: publicUrls.length === 1 ? publicUrls[0] : publicUrls } : {}),
      mainEntity: { '@id': entityId },
      variableMeasured: vars,
      distribution: {
        '@type': 'DataDownload',
        contentUrl: `${SITE}/e/${e.entity_id}.json`,
        encodingFormat: 'application/json',
      },
    },
    entityNode,
  ];

  if (sourceRepo) {
    graph.push({
      '@type': 'SoftwareSourceCode',
      '@id': sourceId,
      name: `${e.name} source repository`,
      codeRepository: sourceRepo,
      url: repoUrl,
      about: { '@id': entityId },
    });
  }

  return { '@context': 'https://schema.org', '@graph': graph };
}

export function itemListDataset(opts: {
  path: string; name: string; description: string; period?: string; snap: Snapshot; entities: Entity[];
}) {
  const { path, name, description, period, snap, entities } = opts;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      orgRef(),
      {
        '@type': 'Dataset',
        '@id': `${SITE}${path}#dataset`,
        name, description,
        url: SITE + path,
        license: CC0,
        isAccessibleForFree: true,
        creator: { '@id': ORG_ID },
        publisher: { '@id': ORG_ID },
        includedInDataCatalog: catalogRef(),
        datePublished: snap.snapshot_date,
        dateModified: snap.snapshot_date,
        ...(period ? { temporalCoverage: period } : {}),
        isBasedOn: `${SITE}/snapshots/${snap.snapshot_date}/`,
        citation: {
        '@type': 'CreativeWork',
        '@id': `${methodologyPath(snap.methodology_version)}#doc`,
        name: `Evidaxis Methodology ${snap.methodology_version}`,
        url: methodologyPath(snap.methodology_version),
        version: snap.methodology_version,
      },
        mainEntity: { '@id': `${SITE}${path}#list` },
      },
      {
        '@type': 'ItemList',
        '@id': `${SITE}${path}#list`,
        itemListOrder: 'https://schema.org/ItemListUnordered',
        numberOfItems: entities.length,
        itemListElement: entities.map((e) => ({
          '@type': 'ListItem', url: `${SITE}/e/${e.entity_id}/`, name: e.name,
        })),
      },
    ],
  };
}

export function snapshotDataset(snap: Snapshot) {
  const isGenesis = snap.snapshot_date === GENESIS_SNAPSHOT;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      orgRef(),
      {
        '@type': 'Dataset',
        '@id': `${SITE}/snapshots/${snap.snapshot_date}/#dataset`,
        name: `Evidaxis snapshot ${snap.snapshot_date}`,
        description:
          `Complete Evidaxis measurement snapshot for ${snap.snapshot_date}: momentum scores and per-axis signals for ${snap.counts.entities} tracked AI systems across ${Object.keys(snap.cohorts).length} cohorts, computed on methodology ${snap.methodology_version}. Released to the public domain under CC0.`,
        url: `${SITE}/snapshots/${snap.snapshot_date}/`,
        // Non-genesis: snapshot_id is the durable identity until a per-version DOI is minted.
        // Future per-version DOI slot: replace/extend with PropertyValue DOI once Zenodo mints it.
        identifier: isGenesis
          ? DOI_IDENTIFIER
          : snap.snapshot_id || `evidaxis-snapshot-${snap.snapshot_date}`,
        ...(isGenesis ? { sameAs: GENESIS_DOI_URL } : {}),
        license: CC0,
        isAccessibleForFree: true,
        creator: { '@id': ORG_ID },
        publisher: { '@id': ORG_ID },
        includedInDataCatalog: catalogRef(),
        datePublished: snap.snapshot_date,
        dateModified: snap.snapshot_date,
        temporalCoverage: snap.snapshot_date,
        measurementTechnique: methodologyPath(snap.methodology_version),
        citation: {
        '@type': 'CreativeWork',
        '@id': `${methodologyPath(snap.methodology_version)}#doc`,
        name: `Evidaxis Methodology ${snap.methodology_version}`,
        url: methodologyPath(snap.methodology_version),
        version: snap.methodology_version,
      },
        keywords: ['AI systems', 'momentum', 'open data', 'software ecosystems'],
        // Canonical machine surface: the variables this dataset measures. Only the
        // primary, universally-present quantities are declared here; per-entity
        // derived signals are emitted on each entity page and only when shipped
        // (reserved signals are never published as a number).
        variableMeasured: [
          {
            '@type': 'PropertyValue',
            name: 'Evidaxis Momentum Score',
            description: `Mean of present-axis z-scores mapped to 0-100 under a ${methodologyAxes(snap.methodology_version).length}-axis methodology.`,
            minValue: 0, maxValue: 100, unitText: 'points',
            measurementTechnique: methodologyPath(snap.methodology_version),
          },
          {
            '@type': 'PropertyValue',
            name: 'Development-velocity z-score (within cohort)',
            description: 'Log-slope of weekly commit activity, robust-z normalized within the cohort.',
            measurementTechnique: `${methodologyPath(snap.methodology_version)}#velocity`,
          },
          {
            '@type': 'PropertyValue',
            name: 'Citation-momentum z-score (within cohort)',
            description: 'Log-slope of yearly citations to the system paper, robust-z normalized within the cohort. Absent for systems with no measurable citation axis.',
            measurementTechnique: `${methodologyPath(snap.methodology_version)}#citation`,
          },
          ...(methodologyAxes(snap.methodology_version).includes(DEPENDENTS_AXIS) ? [{
            '@type': 'PropertyValue', name: 'Direct-dependents momentum (deps.dev)',
            description: `${axis3Estimand(snap.methodology_version)} ${AXIS3_ATTRIBUTION}`,
            measurementTechnique: `${methodologyPath(snap.methodology_version)}#dependents`,
          }] : []),
        ],
        // Verification bundle: frozen hash-pinned artifacts (F8 / WP-H).
        distribution: (() => {
          const base = `${SITE}/snapshots/${snap.snapshot_date}`;
          const downloads: { '@type': string; name: string; contentUrl: string; encodingFormat: string }[] = [
            { '@type': 'DataDownload', name: 'Full snapshot (JSON)', contentUrl: `${base}/snapshot.json`, encodingFormat: 'application/json' },
            { '@type': 'DataDownload', name: 'Input manifest (JSON)', contentUrl: `${base}/manifest.json`, encodingFormat: 'application/json' },
            { '@type': 'DataDownload', name: 'Provenance (JSON)', contentUrl: `${base}/provenance.json`, encodingFormat: 'application/json' },
            { '@type': 'DataDownload', name: 'SHA256 checksums', contentUrl: `${base}/SHA256SUMS`, encodingFormat: 'text/plain' },
          ];
          if (hasSnapshotArtifact(snap.snapshot_date, 'dropped.json')) {
            downloads.push({
              '@type': 'DataDownload',
              name: 'Dropped entities (JSON)',
              contentUrl: `${base}/dropped.json`,
              encodingFormat: 'application/json',
            });
          }
          return downloads;
        })(),
      },
    ],
  };
}

export function breadcrumb(items: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem', position: i + 1, name: it.name, item: SITE + it.path,
    })),
  };
}

// Resolve a methodology version to its immutable publish date. Each version is frozen
// the day it went effective; the registry is the single source of truth
// (METHODOLOGY-VERSIONING.md). Unknown version -> throw (fail the build LOUDLY), never
// silently stamp a wrong date: a reader MUST be able to resolve every published version.
const methodologyDate = (version: string): string => {
  const entry = registry.versions.find((v) => v.version === version) as any;
  if (!entry) throw new Error(`methodology ${version} not in registry; add it before publishing its page`);
  return entry.effective_at;
};

export function methodologyGraph(version: string, canonicalVersionPath: string) {
  const frozen = methodologyDate(version);
  const termsId = `${SITE}${canonicalVersionPath}#terms`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      orgRef(),
      {
        '@type': ['TechArticle', 'CreativeWork'],
        '@id': `${SITE}${canonicalVersionPath}#doc`,
        name: `Evidaxis Methodology ${version}`,
        headline: 'How Evidaxis measures momentum',
        description: 'The complete, versioned definition of how Evidaxis collects signals, normalizes them within cohorts, and decides which systems are rising.',
        url: SITE + canonicalVersionPath,
        version: version.replace(/^m/, ''),
        datePublished: frozen,
        dateModified: frozen,
        license: 'https://creativecommons.org/licenses/by/4.0/',
        creator: { '@id': ORG_ID },
        publisher: { '@id': ORG_ID },
        inLanguage: 'en',
        // hasDefinedTerm belongs on DefinedTermSet, not TechArticle  -  link via about/mentions.
        about: { '@id': termsId },
        mentions: { '@id': termsId },
      },
      {
        '@type': 'DefinedTermSet',
        '@id': termsId,
        name: 'Evidaxis scoring terms',
        hasDefinedTerm: [
          { '@type': 'DefinedTerm', name: 'Momentum Score', description: 'A 0–100 composite of an entity’s within-cohort axis z-scores, measuring rate-of-change relative to peers.', inDefinedTermSet: termsId },
          { '@type': 'DefinedTerm', name: 'Convergence Gate', description: 'A system is "Rising" only when at least two independent axes are simultaneously rising. Positive-only.', inDefinedTermSet: termsId },
        ],
      },
    ],
  };
}
