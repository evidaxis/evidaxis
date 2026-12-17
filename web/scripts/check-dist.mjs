#!/usr/bin/env node
/**
 * Build-output guardrails for the Evidaxis site. Run after `astro build` against
 * dist/. Encodes the non-negotiable invariants so a regression fails CI loudly
 * instead of shipping. No dependencies; pure Node.
 *
 *   node scripts/check-dist.mjs
 *
 * HARD failures (exit 1):
 *   1. em-dash (U+2014) in any rendered HTML        (anti-AI-slop brand rule)
 *   2. client-injected chart placeholders (data-ev) (GEO: charts must be SSR)
 *   3. a <script type=application/ld+json> that does not parse / lacks @context
 *   4. a page missing <title>, meta description, or canonical
 *   5. more than one <h1> on a page
 *   6. entity robots, JSON decision, sitemap membership or lastmod disagree
 * SOFT warnings (reported, exit 0): meta description length, pages with 0 SSR charts.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { assertProductionPaths, guardRegistryDir } from '../src/lib/path-policy.mjs';
import { controlShellHash } from './canary-shell.mjs';
import { dependencyCSVHits, parseCSV } from './csv.mjs';
import masks from '../src/data/archive-name-masks.json' with { type: 'json' };
import { relative, resolve } from 'node:path';
import { join } from 'node:path';
import { entityLexiconAllowed, scanEntityLexicon, scanEntityPageWide } from './entity-lexicon.mjs';
import { cardIndexability, presentsTemplateB } from '../src/lib/cardB/policy.mjs';
import { cardLastmod } from '../src/lib/cardB/presentation.mjs';
import { parseHTML, elements, cardArticle, hasClass, plainText } from './card-b-html.mjs';
import { FLOOR_HANDLES, classifyRegistry, validOwnerEntry, privacyDiagnostic, buildHandleIndex, handleHitsDecoded, dependencyFieldHits, lenientDecoded, decimalEntitiesDecoded, staleSlugHits, neutralName, identityMatcher, registryIdentities, revealsIdentity, personalOwners, revealsPackage } from '../src/lib/personFree.mjs';
import { immutableAudit, productionManifest, datedAudit, unitHarness } from './presentation-checks.mjs';

assertProductionPaths();

const DIST = process.env.EVIDAXIS_DIST
  ? `${resolve(process.env.EVIDAXIS_DIST)}/`
  : new URL('../dist/', import.meta.url).pathname;
const htmlFiles = [];
const distFiles = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else if (st.isFile()) {
      distFiles.push(p);
      if (name.endsWith('.html')) htmlFiles.push(p);
    }
  }
})(DIST);

const errors = [];
const warns = [];
const rel = (p) => p.replace(DIST, '');

// The live handle index may no longer contain an owner whose release was corrected.
// A corrected record publishes both the neutral name and the entity-id slug.
function restoredName(snapshotId, id, name, slug) {
  return masks[snapshotId]?.includes(id)
    && (name !== neutralName(id) || (typeof slug === 'string' && slug !== String(id).toLowerCase()));
}

function hasOwnDeep(value, key) {
  if (!value || typeof value !== 'object') return false;
  if (Object.prototype.hasOwnProperty.call(value, key)) return true;
  for (const child of Object.values(value)) {
    if (hasOwnDeep(child, key)) return true;
  }
  return false;
}

// Positive-only entity language: every built entity HTML page and JSON twin is
// checked in a +/-120 character window around every occurrence of its system
// name. Terminology pages are explicitly allowlisted by the shared scanner.
const entityRecords = [];
for (const file of distFiles) {
  const r = rel(file);
  if (!/^e\/e_[^/]+\.json$/.test(r)) continue;
  try {
    const body = JSON.parse(readFileSync(file, 'utf8'));
    const name = body?.entity?.name;
    const id = body?.entity?.entity_id;
    if (typeof name === 'string' && typeof id === 'string') entityRecords.push({ id, name });
  } catch (e) {
    errors.push(`${r}: entity JSON twin does not parse (${e.message})`);
  }
}
for (const { id, name } of entityRecords) {
  for (const path of [join(DIST, 'e', id, 'index.html'), join(DIST, 'e', `${id}.json`)]) {
    if (!existsSync(path)) continue;
    const r = rel(path);
    if (entityLexiconAllowed(r)) continue;
    const content = readFileSync(path, 'utf8');
    const findings = scanEntityLexicon(content, name);
    for (const finding of findings) {
      errors.push(`${r}: forbidden entity-adjacent term "${finding.term}" near ${name}`);
    }
    for (const finding of scanEntityPageWide(content, [name])) {
      errors.push(`${r}: forbidden verdict-class term "${finding.term}" on entity surface (…${finding.context}…)`);
    }
  }
}

// Matched-control isolation: controls retain the baseline title and receive no
// treatment-only answer block, citation UI, feed head links, or analytics tags.
const CANARY = JSON.parse(readFileSync(new URL('../src/data/canary-assignment.json', import.meta.url), 'utf8'));
const { default: CONTROL_BASELINE } = await import('./control-baselines.mjs');
if (CANARY.pairs?.length !== 24) errors.push('canary assignment must contain exactly 24 pairs');
if (existsSync(new URL('../../canary-assignment.input.json', import.meta.url))) {
  errors.push('root canary-assignment.input.json must be removed after the permanent data move');
}
const decodeTitle = (value) => value
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const canaryId = (url) => new URL(url).pathname.match(/^\/e\/(e_[A-Z0-9]+)\/$/)?.[1];
for (const pair of CANARY.pairs ?? []) {
  for (const group of ['treatment', 'control']) {
    const id = canaryId(pair[group]);
    if (!id) {
      errors.push(`canary pair ${pair.pair}: invalid ${group} URL`);
      continue;
    }
    const htmlPath = join(DIST, 'e', id, 'index.html');
    const jsonPath = join(DIST, 'e', `${id}.json`);
    if (!existsSync(htmlPath) || !existsSync(jsonPath)) continue;
    const html = readFileSync(htmlPath, 'utf8');
    const record = JSON.parse(readFileSync(jsonPath, 'utf8'));
    const name = record.entity.name;
    const title = decodeTitle(html.match(/<title>([^<]+)<\/title>/)?.[1] ?? '');
    if (group === 'control') {
      if (title !== `${name}, Evidaxis measurement`) errors.push(`e/${id}/index.html: control title changed`);
      if (controlShellHash(html) !== CONTROL_BASELINE.versions?.[record.score_receipt?.methodology_version]?.controls?.[id]) {
        errors.push(`e/${id}/index.html: control byte shell changed from pre-canary baseline`);
      }
      for (const marker of ['data-canary-treatment', 'data-canary-citation', 'data-canary-event', 'weekly open data', '/feed.atom']) {
        if (html.includes(marker)) errors.push(`e/${id}/index.html: control contains treatment marker ${marker}`);
      }
    } else {
      const citationMeasured = record.measurement_state?.axis_coverage?.axes?.openalex_citation_momentum === 'measurable';
      const expected = citationMeasured
        ? `${name} momentum: development velocity & citation signals — weekly open data`
        : `${name} momentum: development velocity signals — weekly open data`;
      if (title !== expected) errors.push(`e/${id}/index.html: treatment title does not match measured axes`);
      for (const marker of ['data-canary-treatment="answer-first"', 'data-canary-citation', 'Download record (JSON)']) {
        if (!html.includes(marker)) errors.push(`e/${id}/index.html: treatment missing ${marker}`);
      }
    }
  }
}

// FR-1: the same content evidence drives Base robots, the JSON export and sitemap generation.
// The image sitemap lists only indexable cards, but its <loc> does not count as HTML membership.
const sitemapFiles = distFiles.filter((file) => /(^|\/)sitemap-.*\.xml$/.test(rel(file)));
// Page <loc> and <lastmod> of every <url> entry, whatever the formatting or comments; <image:loc> is not a page.
const sitemapEntries = (files) => {
  const entries = new Map();
  for (const file of files) for (const [, entry] of readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '').matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = entry.match(/<loc>\s*([^<]*?)\s*<\/loc>/)?.[1];
    if (loc) entries.set(loc, entry.match(/<lastmod>\s*([^<]*?)\s*<\/lastmod>/)?.[1] ?? null);
  }
  return entries;
};
const isImageSitemap = (path) => /sitemap-card-b-images\.xml$/.test(path);
const contentLastmod = sitemapEntries(sitemapFiles.filter((path) => !isImageSitemap(path)));
const imageLocs = sitemapEntries(sitemapFiles.filter(isImageSitemap));
for (const htmlPath of htmlFiles.filter((file) => /\/e\/e_[^/]+\/index\.html$/.test(file))) {
  const id = htmlPath.match(/\/e\/(e_[^/]+)\/index\.html$/)?.[1];
  if (!id) continue;
  const jsonPath = join(DIST, 'e', `${id}.json`);
  if (!existsSync(jsonPath)) continue;

  let record;
  try {
    record = JSON.parse(readFileSync(jsonPath, 'utf8'));
  } catch {
    // The entity JSON scan above reports the parse failure.
    continue;
  }
  const html = readFileSync(htmlPath, 'utf8');
  const robots = html.match(/<meta\s+name="robots"\s+content="([^"]*)"/)?.[1] ?? '';
  const directives = new Set(robots.split(',').map((value) => value.trim()));
  const canonical = `https://evidaxis.org/e/${id}/`;
  const inSitemap = contentLastmod.has(canonical);
  const inImageSitemap = imageLocs.has(canonical);
  const decision = cardIndexability(record);
  const indexable = decision.indexable;
  const served = presentsTemplateB(id);
  // Converted A cards carry the release date; every other card its last measured date.
  const lastmod = cardLastmod(id, record.last_seen_snapshot);

  if (!html.includes(`<link rel="canonical" href="${canonical}">`) || record.canonical !== canonical) {
    errors.push(`e/${id}/: HTML and JSON canonical must be the card's own URL`);
  }
  if (served && (record.indexability?.indexable !== indexable || record.indexability?.reason !== decision.reason
    || record.indexability?.lastmod !== lastmod)) {
    errors.push(`e/${id}.json: published indexability disagrees with the card decision`);
  }
  if (!served && 'indexability' in record) errors.push(`e/${id}.json: protected record contains a B publication field`);
  if (!indexable) {
    if (!directives.has('noindex') || !directives.has('follow')) errors.push(`e/${id}/index.html: non-indexable record must set robots noindex, follow`);
    if (inSitemap || inImageSitemap) errors.push(`e/${id}/: non-indexable record must be absent from every sitemap`);
  } else {
    if (!directives.has('index') || !directives.has('follow') || directives.has('noindex')) { // boldness-ok: detects unintended index suppression, does not impose it.
      errors.push(`e/${id}/index.html: indexable record must set robots index, follow`);
    }
    if (!inSitemap) {
      errors.push(`e/${id}/: indexable entity must be present in a sitemap`);
    } else if (contentLastmod.get(canonical)?.slice(0, 10) !== lastmod) {
      errors.push(`e/${id}/: sitemap lastmod ${contentLastmod.get(canonical)} differs from ${lastmod}`);
    }
  }
  if (served) {
    if (record.display?.template !== 'B' || !html.includes('data-card-b')) errors.push(`e/${id}/: B assignment missing its projection`);
    if (!/data-b-citation/.test(html)) errors.push(`e/${id}/: B citation block missing`);
    const answer = html.match(/<p[^>]*data-b-answer[^>]*>([\s\S]*?)<\/p>/)?.[1]?.replace(/<[^>]+>/g, '') ?? '';
    const nicheAssigned = record.display?.niche_assigned !== false;
    // A card without enough measurements stays published with noindex; only an
    // admitted card must carry a measured number and, in a niche, its median.
    if (indexable && !/\d/.test(answer)) errors.push(`e/${id}/: B answer needs a measured number`);
    if (indexable && nicheAssigned && !/\bmedian\b/.test(answer)) errors.push(`e/${id}/: assigned-niche B answer needs a median comparator`);
    if (!nicheAssigned && /\bniche median\b/i.test(answer)) errors.push(`e/${id}/: unassigned B answer contains a niche comparator`);
    const words = answer.trim().split(/\s+/).length;
    if (words < 40 || words > 60) errors.push(`e/${id}/: B answer has ${words} words, expected 40-60`);
    if (/\bn\/a\b/i.test(html)) errors.push(`e/${id}/: B contains n/a`);
    if (/\u2014/.test(html)) errors.push(`e/${id}/: B contains U+2014`);
    if (/\b(?:dead|abandoned|dormant|stale|unmaintained|declining|suspended)\b/i.test(html.replace(/<script[\s\S]*?<\/script>/g, ''))) errors.push(`e/${id}/: B contains a forbidden system judgement`);
    const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).filter(s => s.includes("querySelector('[data-card-b]')"));
    if (scripts.length !== 1 || Buffer.byteLength(scripts[0]) > 1024) errors.push(`e/${id}/: B interaction script missing or over 1 KB`);
    for (const match of html.matchAll(/(?:href|src)="(\/(?:charts\/e\/[^"<]+\.svg|e\/[^"<]+\.(?:csv|atom)|ai\/cohorts\/[^"<]+\.csv))"/g)) {
      if (!existsSync(join(DIST, match[1]))) errors.push(`e/${id}/: missing B artifact ${match[1]}`);
    }
    const tree = parseHTML(html), card = cardArticle(tree);
    if (card) {
      if (!nicheAssigned) {
        const cardText = plainText(card);
        if ((cardText.match(/Niche: not yet assigned\./g) ?? []).length !== 1) errors.push(`e/${id}/: unassigned B needs exactly one niche status line`);
        if (/niche median/i.test(cardText) || elements(card, node => hasClass(node, 'card-b-neighbours')).length > 0 || /\/niche-[^"<]+\.svg/.test(html) || cardText.includes('Peer signals')) {
          errors.push(`e/${id}/: unassigned B contains niche comparison output`);
        }
        if (record.display?.answer_comparison !== null || record.display?.tiles?.some(tile => tile.median !== null || tile.n !== 0)) {
          errors.push(`e/${id}/: unassigned B JSON contains niche comparison output`);
        }
      }
      for (const table of elements(card, node => hasClass(node, 'card-b-neighbours'))) {
        const body = elements(table, node => node.tag === 'tbody')[0];
        if (body && elements(body, node => node.tag === 'tr').length > 50) errors.push(`e/${id}/: B peer table exceeds 50 rows`);
      }
      for (const caption of elements(card, node => node.tag === 'figcaption')) {
        const content = plainText(caption);
        if (!/\d/.test(content) || !/\b\d{4}-\d{2}-\d{2}\b/.test(content)) errors.push(`e/${id}/: chart caption needs a number and date`);
      }
      for (const figure of elements(card, node => hasClass(node, 'card-b-chart'))) {
        const image = elements(figure, node => node.tag === 'img')[0];
        const caption = elements(figure, node => node.tag === 'figcaption')[0];
        if (image?.attrs.alt?.includes('vs niche median') && (!caption || !/\bmedian\b/i.test(plainText(caption)))) {
          errors.push(`e/${id}/: chart with niche comparator needs median in figcaption`);
        }
      }
      for (const image of elements(card, node => node.tag === 'img' && /^\/charts\/e\//.test(node.attrs.src ?? ''))) {
        const alt = image.attrs.alt ?? '';
        const prefix = alt.match(/^(line|heatmap|bar|dot plot|slope|sparkline) chart: /)?.[0] ?? '';
        const rest = prefix && alt.startsWith(`${prefix}${record.entity.name}, `) ? alt.slice(prefix.length + record.entity.name.length + 2) : '';
        const firstComma = rest.indexOf(', '), lastComma = rest.lastIndexOf(', ');
        const metric = firstComma > 0 ? rest.slice(0, firstComma) : '';
        const period = lastComma > firstComma ? rest.slice(lastComma + 2) : '';
        if (!prefix || !metric || !/\b\d{4}\b/.test(period) || !/\d/.test(rest)) errors.push(`e/${id}/: chart alt needs type, system, metric, value and period`);
      }
      for (const provenance of elements(card, node => hasClass(node, 'provenance'))) {
        const fields = elements(provenance, node => 'data-provenance' in node.attrs).map(node => node.attrs['data-provenance']);
        if (fields.join(',') !== 'source,period,n,method,updated,version') errors.push(`e/${id}/: provenance needs source, period, n, method, updated, version`);
      }
    }
    const graphScripts = elements(tree, node => node.tag === 'script' && node.attrs.type === 'application/ld+json');
    const graphNodes = graphScripts.flatMap(script => { try { const value = JSON.parse(script.children.join('')); return Array.isArray(value) ? value : [value]; } catch { return []; } })
      .flatMap(value => Array.isArray(value['@graph']) ? value['@graph'] : [value]);
    if (!graphNodes.some(node => node['@type'] === 'Dataset' && (Array.isArray(node.distribution) ? node.distribution : [node.distribution]).some(d => d?.['@type'] === 'DataDownload' && d.encodingFormat === 'text/csv')))
      errors.push(`e/${id}/: Dataset CSV DataDownload missing`);
    if (!graphNodes.some(node => node['@type'] === 'WebPage' && node.primaryImageOfPage?.['@type'] === 'ImageObject')) errors.push(`e/${id}/: WebPage primaryImageOfPage missing`);
  } else if (record.display || record.facets || record.readings || record.changes || html.includes('data-card-b')) {
    errors.push(`e/${id}/: A/protected record contains B additions`);
  }
}

// Both canary arms require mature history throughout the experiment. Otherwise
// an indexability transition would become a treatment confound.
for (const pair of CANARY.pairs ?? []) {
  for (const group of ['treatment', 'control']) {
    const id = canaryId(pair[group]);
    if (!id) continue;
    const jsonPath = join(DIST, 'e', `${id}.json`);
    if (!existsSync(jsonPath)) {
      errors.push(`e/${id}.json: canary ${group} is missing its JSON twin`);
      continue;
    }
    try {
      const record = JSON.parse(readFileSync(jsonPath, 'utf8'));
      if (record?.measurement_state?.history_sufficiency?.state !== 'sufficient') {
        errors.push(`e/${id}.json: canary ${group} must have sufficient history`);
      }
    } catch (e) {
      errors.push(`e/${id}.json: canary ${group} JSON twin does not parse (${e.message})`);
    }
  }
}

const DATA_DIR = process.env.EVIDAXIS_DATA_DIR ? resolve(process.env.EVIDAXIS_DATA_DIR) : new URL('../../data/', import.meta.url).pathname;
const SNAPSHOTS = join(DATA_DIR, 'snapshots');
const archiveSnapshots = readdirSync(SNAPSHOTS, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && /^\d{4}-\d{2}-\d{2}$/.test(entry.name))
  .map((entry) => ({
    date: entry.name,
    snapshot: JSON.parse(readFileSync(join(SNAPSHOTS, entry.name, 'snapshot.json'), 'utf8')),
  }))
  .sort((a, b) => a.date.localeCompare(b.date));
const latestDate = JSON.parse(readFileSync(join(DATA_DIR, 'latest.json'), 'utf8')).snapshot_date;
const latestSnapshot = archiveSnapshots.find((entry) => entry.date === latestDate)?.snapshot;
if (!latestSnapshot) errors.push(`data/latest.json points to missing snapshot ${latestDate}`);

let immutable, dated;
try {
  const unit = unitHarness();
  if (!unit || process.env.EVIDAXIS_B1_MANIFEST) {
    immutable = immutableAudit(productionManifest());
  }
  if (!unit) dated = datedAudit(archiveSnapshots, DATA_DIR, DIST);
} catch (error) {
  errors.push('presentation: ' + error.message);
}

// 0. Person-free repository publication is fail-closed. The internal id-map key
// remains stable, while public output uses the canonical repository identity.
// Only the hermetic unit harness may point this guard at a fictional registry;
// a release run always validates against the repository etl/ (guardRegistryDir).
let ETL_DIR;
try {
  ETL_DIR = guardRegistryDir();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
const ID_MAP = JSON.parse(readFileSync(join(ETL_DIR, 'id_map.json'), 'utf8'));
const OWNER_TYPES = JSON.parse(readFileSync(join(ETL_DIR, 'owner_types.json'), 'utf8'));
const registry = OWNER_TYPES?.repos;
if (OWNER_TYPES?.schema_version !== 'owner_types_1'
  || JSON.stringify(Object.keys(OWNER_TYPES).sort()) !== JSON.stringify(['repos', 'schema_version'])
  || !registry || Array.isArray(registry) || typeof registry !== 'object') {
  errors.push('etl/owner_types.json: expected owner_types_1 repository registry');
} else {
  const internalRepos = Object.keys(ID_MAP).sort();
  const classifiedRepos = Object.keys(registry).sort();
  // Every current repository must be classified; an extra key is allowed only for a
  // departed seed whose card an archived snapshot still publishes (owner_classify.py
  // carries it over; 2026-10-03, a repository deleted on GitHub).
  const classifiedSet = new Set(classifiedRepos);
  if (internalRepos.some(r => !classifiedSet.has(r))) {
    errors.push('etl/owner_types.json: every repository in etl/id_map.json must be classified');
  }
  const internalSet = new Set(internalRepos);
  const extraRepos = classifiedRepos.filter(r => !internalSet.has(r));
  if (extraRepos.length) {
    const snapRoot = new URL('../../data/snapshots/', import.meta.url);
    const archived = new Set();
    for (const d of readdirSync(snapRoot)) {
      const f = new URL(`${d}/snapshot.json`, snapRoot);
      if (existsSync(f)) for (const e of JSON.parse(readFileSync(f, 'utf8')).entities) archived.add(e.github_repo);
    }
    const unpublished = extraRepos.filter(r => !archived.has(r));
    for (const repo of unpublished) errors.push(privacyDiagnostic('etl/owner_types.json', 'unpublished', repo));
  }

  // Key check stays on the file: project accounts become Organization only in memory.
  const accountsPath = join(ETL_DIR, 'project_accounts.json');
  const accountDoc = existsSync(accountsPath) ? JSON.parse(readFileSync(accountsPath, 'utf8')) : {};
  const accounts = accountDoc && typeof accountDoc.accounts === 'object' && !Array.isArray(accountDoc.accounts)
    ? (accountDoc.accounts ?? {})
    : {};
  const diskShape = new Map(Object.entries(registry).map(([repo, entry]) =>
    [repo, entry && typeof entry === 'object' ? JSON.stringify(Object.keys(entry).sort()) : '']));
  for (const storedRepo of classifiedRepos) {
    if (!validOwnerEntry(registry[storedRepo])
      || diskShape.get(storedRepo) !== JSON.stringify(['full_name', 'owner_type', 'repo_id'])) {
      errors.push(privacyDiagnostic('etl/owner_types.json', 'classification', storedRepo));
    }
  }
  const classified = classifyRegistry(registry, accounts, FLOOR_HANDLES);
  const userIndex = buildHandleIndex(classified.handles);
  const staleSlugs = classified.stalePaths;
  const canonicalPaths = classified.canonicalPaths;
  // Compound repository names that repeat a distinctive personal owner, on every
  // text surface; a short owner's name is checked on the entity records below.
  const matchIdentity = identityMatcher(registryIdentities(registry, userIndex, classified));
  // etl/id_map.json maps each repository to its entity id; CSV rows name the entity.
  const storedByEntity = new Map(Object.entries(ID_MAP).map(([stored, id]) => [id, stored]));
  const ownersFor = id => personalOwners(storedByEntity.get(id), registry, classified);
  // A package label hidden by its own owner's rule (person_free.ts publicPackageLabel)
  // must not reach rendered pages: anywhere when every system that pins it hides it,
  // otherwise on the pages of the system that hides it.
  const pinsPath = join(process.env.EVIDAXIS_DATA_DIR ? resolve(process.env.EVIDAXIS_DATA_DIR)
    : new URL('../../data/', import.meta.url).pathname, 'deps_id_map.json');
  const pins = existsSync(pinsPath) ? JSON.parse(readFileSync(pinsPath, 'utf8')).pins ?? {} : {};
  const labelUse = new Map();
  for (const [stored, pin] of Object.entries(pins)) {
    if (typeof pin?.system !== 'string' || typeof pin?.package !== 'string') continue;
    const hidden = revealsPackage(pin.system, pin.package, userIndex, classified, stored, registry);
    for (const form of [`${pin.system}/${pin.package}`, `systems/${pin.system}/packages/${pin.package}`]) {
      const use = labelUse.get(form.toLowerCase()) ?? { ids: new Set(), shown: false };
      if (hidden) use.ids.add(ID_MAP[stored]); else use.shown = true;
      labelUse.set(form.toLowerCase(), use);
    }
  }
  const matchHiddenLabel = identityMatcher([...labelUse].filter(([, use]) => use.ids.size && !use.shown).map(([form]) => form));
  const ownLabels = new Map();
  for (const [form, use] of labelUse) if (use.shown) for (const id of use.ids) ownLabels.set(id, [...(ownLabels.get(id) ?? []), form]);
  const matchOwnLabel = new Map([...ownLabels].map(([id, forms]) => [id, identityMatcher(forms)]));
  const storedByRef = new Map();
  for (const [stored, entry] of Object.entries(registry)) {
    if (!validOwnerEntry(entry)) continue;
    storedByRef.set(`gh:${entry.repo_id}`, stored);
    storedByRef.set(entry.full_name.toLowerCase(), stored);
    storedByRef.set(stored.toLowerCase(), stored);
  }
  const entityIdentityLeaks = e => {
    if (!e || typeof e !== 'object') return [];
    const stored = storedByRef.get(e.repository?.repo_ref) ?? storedByRef.get(String(e.github_repo ?? '').toLowerCase());
    if (!stored) return [];
    return [e.name, e.slug, e.repository?.repo_name].filter(value => typeof value === 'string'
      && revealsIdentity(value, stored, registry, userIndex, classified));
  };
  for (const file of distFiles) {
    const r = rel(file);
    // Binary assets (fonts, images) are not text: their bytes decoded as UTF-8 produce
    // accidental matches such as "@f"; they carry no repository metadata.
    if (/\.(woff2?|ttf|otf|png|jpe?g|gif|webp|avif|ico|pdf|zip|gz)$/i.test(r)) continue;
    // Public provenance and dropped lists are projected for every date.
    // manifest.json and SHA256SUMS keep their raw-byte exemption.
    if (/(^|\/)(SHA256SUMS|manifest\.json)(\/|$)/.test(r)) {
      continue;
    }
    const bytes = readFileSync(file);
    immutable?.inspect(r, bytes);
    const raw = bytes.toString('utf8');
    dated?.inspect(r, raw);
    if (/(^|\/)dropped\.json$/.test(r)) {
      try {
        const doc = JSON.parse(raw);
        if (doc?.projection !== 'person_free_dropped_1') {
          errors.push(`${r}: missing projection person_free_dropped_1`);
        }
        if (hasOwnDeep(doc, 'github_repo')) errors.push(`${r}: contains github_repo`);
      } catch (e) {
        errors.push(`${r}: dropped.json does not parse (${e.message})`);
      }
    }
    // Review 2026-07-10: scan decoded variants too (percent / \uXXXX / HTML-entity)
    // and the file's own relative path - an encoded handle is still a handle.
    const variants = [raw.toLowerCase(), relative(DIST, file).toLowerCase()];
    try { variants.push(decodeURIComponent(raw).toLowerCase()); } catch {}
    variants.push(raw.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).toLowerCase());
    variants.push(decimalEntitiesDecoded(raw).toLowerCase());
    const body = variants.join('\n');
    for (const owner of handleHitsDecoded(body, userIndex)) {
      errors.push(`${privacyDiagnostic(r, 'f', owner, userIndex, classified)} contains private repository owner`);
    }
    // Lenient decoding per sequence: one bare "%" must not drop the decoded copy.
    const decodedBody = lenientDecoded(body).toLowerCase();
    for (const identity of new Set([...matchIdentity(body), ...matchIdentity(decodedBody)])) {
      errors.push(`${privacyDiagnostic(r, 'i', identity, userIndex, classified)} contains private compound name`);
    }
    const pageEntity = /(?:^|\/)(e_[0-9A-Za-z]+)(?:[/.]|$)/.exec(r)?.[1];
    const matchOwn = matchOwnLabel.get(pageEntity) ?? (() => []);
    for (const label of new Set([...matchHiddenLabel(body), ...matchHiddenLabel(decodedBody), ...matchOwn(body), ...matchOwn(decodedBody)])) {
      errors.push(`${privacyDiagnostic(r, 'g', label, userIndex, classified)} contains private package label`);
    }
    if (r.endsWith('.json') || r.endsWith('.csv')) {
      let hits, restored;
      if (r.endsWith('.json')) {
        let document;
        try { document = JSON.parse(raw); } catch { /* General byte scan still applies. */ }
        hits = dependencyFieldHits(document, userIndex);
        restored = (Array.isArray(document?.entities) && document.entities.some(e =>
          restoredName(document.snapshot_id, e?.entity_id, e?.name, e?.slug)))
          || restoredName(document?.score_receipt?.snapshot_id, document?.entity?.entity_id, document?.entity?.name, document?.entity?.slug);
        const records = [...(Array.isArray(document?.entities) ? document.entities : []), document?.entity, document];
        for (const value of new Set(records.flatMap(entityIdentityLeaks))) {
          errors.push(`${privacyDiagnostic(r, 'i', value, userIndex, classified)} contains private compound name`);
        }
      } else {
        const rows = parseCSV(raw);
        hits = dependencyCSVHits(rows, userIndex, ownersFor);
        const [head = []] = rows;
        const name = head.indexOf('name'), id = head.indexOf('entity_id'), release = head.indexOf('snapshot_id');
        restored = name >= 0 && rows.some(row => restoredName(row[release], row[id], row[name]));
      }
      if (restored) errors.push(`${r}: archive name correction missing`);
      for (const owner of hits) {
        errors.push(`${privacyDiagnostic(r, 'g', owner, userIndex, classified)} contains private dependency owner`);
      }
    }
    for (const slug of staleSlugHits(`${body}\n${decodedBody}`, staleSlugs, canonicalPaths)) {
      errors.push(`${privacyDiagnostic(r, 'd', slug, userIndex, classified)} contains stale repository path`);
    }
  }
}

for (const file of htmlFiles) {
  const html = readFileSync(file, 'utf8');
  const r = rel(file);

  // 1. em-dash. Two controlled instrument phrases use the punctuation as part
  // of their canonical schema copy: canary titles and gate non-computability.
  const htmlWithoutCanonicalDashes = html
    .replace(/ momentum: development velocity(?: &(?:amp;|#38;) citation)? signals — weekly open data/g, '')
    .replace(/Gate: not computable — (?:history \d+ of \d+ weekly observations|\d+ of [23] axes measurable(?: \((?:coverage|unmeasured|missing|cohort comparison unavailable|source returned too few observations|axis was not declared measurable)\))?|cohort below comparison floor|reference measurement)/g, '');
  const emdash = (htmlWithoutCanonicalDashes.match(/—/g) || []).length;
  if (emdash > 0) errors.push(`${r}: ${emdash} em-dash (U+2014) in rendered HTML`);

  // 2. client-injected chart placeholders
  const dataEv = (html.match(/data-ev=/g) || []).length;
  if (dataEv > 0) errors.push(`${r}: ${dataEv} data-ev placeholder(s) — charts must be server-rendered`);

  // 3. JSON-LD validity
  const ld = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
  for (const [, body] of ld) {
    try {
      const obj = JSON.parse(body);
      const blocks = Array.isArray(obj) ? obj : [obj];
      for (const b of blocks) {
        if (!b['@context'] && !b['@graph']) errors.push(`${r}: ld+json block missing @context`);
        if (!b['@type'] && !b['@graph']) errors.push(`${r}: ld+json block missing @type`);
      }
    } catch (e) {
      errors.push(`${r}: ld+json does not parse (${e.message})`);
    }
  }

  // 3b. person-free invariant on the GEO surface: no Person node and no byline/author
  // person field may appear in any rendered structured data (systems, never people).
  if (/"@type"\s*:\s*"Person"/.test(html)) errors.push(`${r}: JSON-LD contains a Person node (person-free invariant)`);
  if (/"(author|founder)"\s*:\s*\{[^}]*"@type"\s*:\s*"Person"/.test(html)) errors.push(`${r}: author/founder Person field (person-free invariant)`);

  // 4. head essentials
  if (!/<title>[^<]+<\/title>/.test(html)) errors.push(`${r}: missing non-empty <title>`);
  const descM = html.match(/<meta\s+name="description"\s+content="([^"]*)"/);
  if (!descM) errors.push(`${r}: missing meta description`);
  else {
    const len = descM[1].length;
    if (len < 40 || len > 170) warns.push(`${r}: meta description length ${len} (aim 50-160)`);
  }
  if (!/<link\s+rel="canonical"/.test(html)) errors.push(`${r}: missing canonical link`);

  // 4b. every entity page must carry a durable claim-URN (cite-as signpost + JSON-LD)
  if (/^e\/e_[^/]+\/index\.html$/.test(r)) {
    if (!/<link\s+rel="cite-as"\s+href="urn:evidaxis:claim:/.test(html))
      errors.push(`${r}: entity page missing rel="cite-as" claim-URN link`);
    if (!/urn:evidaxis:claim:/.test(html.match(/type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)?.[1] ?? ''))
      warns.push(`${r}: claim-URN not found in first JSON-LD block`);
  }

  // 4c. reconstructed (backfill) data must ALWAYS carry the "reconstructed / not
  // point-in-time capture" honesty label. Presenting it as captured would break the moat.
  if (/data-backfill=/.test(html)) {
    if (!/reconstructed/i.test(html) || !/not a point-in-time capture/i.test(html))
      errors.push(`${r}: backfill/reconstructed data shown without the "reconstructed, not point-in-time" label`);
  }

  // 5. single h1
  const h1 = (html.match(/<h1[\s>]/g) || []).length;
  if (h1 > 1) errors.push(`${r}: ${h1} <h1> elements (expected 1)`);
  if (h1 === 0) warns.push(`${r}: no <h1>`);

  // 5b. heading order: no skipped levels (h2 -> h4 without an h3)
  const levels = [...html.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
  let prev = 0;
  for (const lvl of levels) {
    if (prev !== 0 && lvl > prev + 1) {
      errors.push(`${r}: heading level skip h${prev} -> h${lvl} (no intermediate h${prev + 1})`);
      break;
    }
    prev = lvl;
  }

  // GEO soft: chart-bearing pages should carry real numeric text
  const svgImg = (html.match(/role="img"/g) || []).length;
  const dataVals = (html.match(/<data value=/g) || []).length;
  if (svgImg > 0 && dataVals === 0) warns.push(`${r}: ${svgImg} role=img charts but 0 <data value> nodes`);
}

// 6. Archive permanence: every published snapshot and every entity ever present
// must retain both its human and machine-readable static routes.
for (const { date } of archiveSnapshots) {
  const snapshotPage = join(DIST, 'snapshots', date, 'index.html');
  if (!existsSync(snapshotPage)) errors.push(`snapshots/${date}/index.html: missing frozen snapshot route`);
  else if (!readFileSync(snapshotPage, 'utf8').includes(`href="/snapshots/${date}/SHA256SUMS/"`)) {
    errors.push(`snapshots/${date}/index.html: checksum link must use its terminal trailing-slash URL`);
  }
  if (!existsSync(join(DIST, 'snapshots', date, 'snapshot.json'))) errors.push(`snapshots/${date}/snapshot.json: missing frozen snapshot JSON twin`);
  // WP-H / F8: verification bundle must ship with every built snapshot.
  for (const artifact of ['manifest.json', 'provenance.json', 'SHA256SUMS']) {
    if (!existsSync(join(DIST, 'snapshots', date, artifact))) {
      errors.push(`snapshots/${date}/${artifact}: missing verification-bundle artifact`);
    }
  }
  // dropped.json is optional (genesis has none); if present on disk it must be built.
  const srcDropped = join(SNAPSHOTS, date, 'dropped.json');
  if (existsSync(srcDropped) && !existsSync(join(DIST, 'snapshots', date, 'dropped.json'))) {
    errors.push(`snapshots/${date}/dropped.json: source present but dist missing`);
  }
}
if (!existsSync(join(DIST, 'snapshots', 'index.html'))) errors.push('snapshots/index.html: missing snapshot archive index');
if (!existsSync(join(DIST, 'snapshots', '2026-06-27', 'index.html'))) errors.push('snapshots/2026-06-27/index.html: missing genesis route');

// Wave-1 generated surfaces: power denominator, typed feeds, immutable signal
// records, and source-traceable cohort minutes.
if (!existsSync(join(DIST, 'coverage', 'power', 'index.html'))) errors.push('coverage/power/index.html: missing power funnel');
const feedJsonPath = join(DIST, 'feed.json');
const feedAtomPath = join(DIST, 'feed.atom');
if (!existsSync(feedJsonPath)) errors.push('feed.json: missing typed JSON Feed');
if (!existsSync(feedAtomPath)) errors.push('feed.atom: missing typed Atom feed');
if (existsSync(feedJsonPath)) {
  try {
    const feed = JSON.parse(readFileSync(feedJsonPath, 'utf8'));
    if (feed.version !== 'https://jsonfeed.org/version/1.1') errors.push('feed.json: expected JSON Feed 1.1');
    if (!Array.isArray(feed.items) || feed.items.length === 0) errors.push('feed.json: expected at least one latest-diff entry');
    if (Array.isArray(feed.items) && feed.items.length > 100) errors.push('feed.json: site-wide feed exceeds 100 entries');
    const ids = new Set();
    for (const item of feed.items ?? []) {
      const entry = item?._evidaxis;
      if (!entry || !['observation', 'moment_signal'].includes(entry.type)) errors.push('feed.json: entry has invalid typed payload');
      const canonicalGate = entry?.state?.phrases?.gate;
      const canonicalGateSentence = typeof canonicalGate === 'string'
        ? `${canonicalGate}${canonicalGate.endsWith('.') ? '' : '.'}`
        : null;
      if (canonicalGateSentence && !String(item.content_text ?? '').endsWith(canonicalGateSentence)) {
        errors.push(`feed.json: entry ${item.id} does not serialize its canonical gate phrase`);
      }
      if (ids.has(item.id)) errors.push(`feed.json: duplicate immutable id ${item.id}`);
      ids.add(item.id);
      const match = String(item.id ?? '').match(/^https:\/\/evidaxis\.org\/signals\/([^/]+)\/$/);
      if (!match || !existsSync(join(DIST, 'signals', match[1], 'index.html'))) errors.push(`feed.json: signal page missing for ${item.id}`);
      if (entry?.type === 'moment_signal') {
        if (entry.state?.positive_signal?.state !== 'published'
          || entry.state?.axis_coverage?.measurable_axis_count < 2) {
          errors.push(`feed.json: moment_signal ${item.id} lacks published two-axis convergence`);
        }
      }
    }
  } catch (e) {
    errors.push(`feed.json: does not parse (${e.message})`);
  }
}
if (existsSync(feedAtomPath)) {
  const atom = readFileSync(feedAtomPath, 'utf8');
  if (!/^<\?xml version="1\.0"/.test(atom) || !/<feed xmlns="http:\/\/www\.w3\.org\/2005\/Atom">/.test(atom) || !/<\/feed>\s*$/.test(atom)) {
    errors.push('feed.atom: invalid Atom document shell');
  }
}
for (const file of htmlFiles.filter((path) => /\/ai\/cohorts\/[^/]+\/minutes\/[^/]+\/index\.html$/.test(path))) {
  const html = readFileSync(file, 'utf8');
  const events = [...html.matchAll(/<li[^>]*data-event-kind="[^"]+"[^>]*data-source-field="([^"]*)"/g)];
  if (events.length === 0) errors.push(`${rel(file)}: cohort minutes has no newsworthy events`);
  for (const event of events) if (!event[1].trim()) errors.push(`${rel(file)}: minute sentence lacks a source field`);
}

// Every cohort minute must be reachable from its cohort hub in raw HTML. The
// link positions also pin reverse chronological ordering on the compact list.
const minutesByCohort = new Map();
for (const file of htmlFiles) {
  const match = rel(file).match(/^ai\/cohorts\/([^/]+)\/minutes\/([^/]+)\/index\.html$/);
  if (!match) continue;
  const weeks = minutesByCohort.get(match[1]) ?? [];
  weeks.push(match[2]);
  minutesByCohort.set(match[1], weeks);
}
for (const [cohort, weeks] of minutesByCohort) {
  const hubPath = join(DIST, 'ai', 'cohorts', cohort, 'index.html');
  if (!existsSync(hubPath)) {
    errors.push(`ai/cohorts/${cohort}/index.html: missing cohort hub for minutes history`);
    continue;
  }
  const hubHtml = readFileSync(hubPath, 'utf8');
  let previousPosition = -1;
  for (const week of weeks.sort((a, b) => b.localeCompare(a))) {
    const href = `href="/ai/cohorts/${cohort}/minutes/${week}/"`;
    const position = hubHtml.indexOf(href);
    if (position < 0) errors.push(`ai/cohorts/${cohort}/index.html: missing raw HTML link to minutes ${week}`);
    else if (position < previousPosition) errors.push(`ai/cohorts/${cohort}/index.html: minutes links are not reverse chronological`);
    previousPosition = position;
  }
}

// WP-J / V1: homepage HTML size budget (dist, not gzip). Hard assert.
const HOME_BUDGET = 250 * 1024; // 250 KB
const homePath = join(DIST, 'index.html');
if (existsSync(homePath)) {
  const homeBytes = statSync(homePath).size;
  if (homeBytes > HOME_BUDGET) {
    errors.push(`index.html: homepage dist HTML ${homeBytes} bytes exceeds ${HOME_BUDGET} byte budget (250KB)`);
  }
} else {
  errors.push('index.html: missing homepage');
}

// WP-K: _charttest must never ship in dist or the sitemap (build-only / private).
for (const bad of ['_charttest', 'charttest']) {
  if (existsSync(join(DIST, bad)) || existsSync(join(DIST, bad, 'index.html'))) {
    errors.push(`${bad}/: charttest route must not appear in dist`);
  }
}
const sitemapPath = join(DIST, 'sitemap-0.xml');
if (existsSync(sitemapPath)) {
  const sm = readFileSync(sitemapPath, 'utf8');
  if (/charttest/i.test(sm)) errors.push('sitemap-0.xml: charttest must not be listed');
  if (/\/signals\//i.test(sm)) errors.push('sitemap-0.xml: immutable signal records must not be listed');
}
for (const file of htmlFiles.filter((path) => /\/signals\/[^/]+\/index\.html$/.test(path))) {
  const html = readFileSync(file, 'utf8');
  if (!/<meta name="robots" content="noindex, follow"/.test(html)) {
    errors.push(`${rel(file)}: immutable signal record must be noindex, follow`);
  }
}

const lastSeen = new Map();
for (const { date, snapshot } of archiveSnapshots) {
  for (const entity of snapshot.entities) lastSeen.set(entity.entity_id, date);
}
for (const [id, date] of lastSeen) {
  const htmlPath = join(DIST, 'e', id, 'index.html');
  const jsonPath = join(DIST, 'e', `${id}.json`);
  if (!existsSync(htmlPath)) errors.push(`e/${id}/index.html: missing permanent entity route`);
  if (!existsSync(jsonPath)) errors.push(`e/${id}.json: missing permanent entity JSON twin`);
  if (!existsSync(htmlPath) || !existsSync(jsonPath)) continue;
  const record = JSON.parse(readFileSync(jsonPath, 'utf8'));
  const observation = record.observation;
  const states = ['measured', 'observation_skipped', 'departure_confirmed', 'absence_unexplained'];
  // The sitemap lastmod derives from this date; it must be the archive's.
  if (record.last_seen_snapshot !== date) errors.push(`e/${id}.json: last_seen_snapshot disagrees with the archive`);
  if (!states.includes(record.record_status) || observation?.state !== record.record_status
    || observation?.last_measured !== date || observation?.latest_snapshot !== latestDate
    || (record.record_status === 'measured') !== (date === latestDate)) {
    errors.push(`e/${id}.json: observation state disagrees with the dated archive record`);
  }
  const html = readFileSync(htmlPath, 'utf8');
  if (presentsTemplateB(id)) {
    if (date !== latestDate && (typeof observation?.message !== 'string' || !html.includes(observation.message))) {
      errors.push(`e/${id}/index.html: missing dated observation explanation`);
    }
    if (/record status: superseded/i.test(html) !== (record.record_status === 'departure_confirmed')) {
      errors.push(`e/${id}/index.html: superseded label requires a confirmed departure`);
    }
  // The 48 protected shells keep the byte-frozen A absence shell; their JSON
  // already carries the evidence-based state. Canary shell checks stay intact.
  } else if (date !== latestDate && !/superseded/i.test(html)) {
    errors.push(`e/${id}/index.html: frozen A historical record shell changed`);
  }
}

if (immutable) {
  const { warnings, errors: violations } = immutable.finish();
  warns.push(...warnings);
  errors.push(...violations);
}
if (dated) for (const error of dated.finish()) errors.push(error);

console.log(`checked ${htmlFiles.length} HTML pages`);
if (warns.length) {
  console.log(`\n${warns.length} warning(s):`);
  for (const w of warns) console.log(`  ⚠ ${w}`);
}
if (errors.length) {
  console.error(`\n${errors.length} HARD failure(s):`);
  for (const e of errors) console.error(`  ✗ ${e}`);
  console.error('\ncheck-dist: FAIL');
  process.exit(1);
}
console.log('\ncheck-dist: PASS — all invariants hold');
