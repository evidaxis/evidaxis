import { metrics, type CardBModel } from './build';
import { ambiguousSnapshotIds, observationEvidence, observationStatus, recordAvailability, snapshotByDate } from '../archive';
import { entityFeedEntries } from '../feed';
import { neutralName } from '../person_free';
import { legacyReleaseId, presentationReleaseId } from './config';
import { assetVersion, baselineDate, readingValues, transitionOf } from './presentation.mjs';
import { legacyReleases } from './published.mjs';
import { baselineAvailability } from './context';

const csvCell = (v: unknown) => {
  const text = v === null || v === undefined ? '' : String(v);
  // Spreadsheet formula prefixes are escaped only in textual cells; a negative
  // measured number must retain its numeric meaning in a CC0 download.
  const safe = typeof v === 'string' && /^[=+@-]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};
export const csv = (rows: unknown[][]) => rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
export const xml = (v: string) => v.replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]!));

// The card and feeds report today's availability. A dated download describes
// the observation at its own cutoff, including a last-known transition release.
function csvAvailability(m: CardBModel) {
  const availability = m.version === 'b1' && m.availability.latest_snapshot > baselineDate
    ? baselineAvailability(m.entity.id) : m.availability;
  return m.version === 'b2' ? ['measured', m.date, m.date]
    : [availability.state, availability.latest_snapshot, availability.last_measured];
}
export function valuesCSV(m: CardBModel) {
  const availability = csvAvailability(m);
  return csv([
    ['entity_id', 'release_id', 'metric', 'period', 'value', 'unit', 'source', 'captured_date', 'definition', 'niche_median', 'n', 'delta_4w', 'delta_26w', 'range_52w_min', 'range_52w_max', 'previous_reading', 'niche_p25', 'niche_p75', 'role', 'package_scope', 'verification'],
    ...m.readings.filter(r => !Array.isArray(r.value)).map(r => [m.entity.id, m.release, r.key, r.date, r.value, r.unit, r.source, r.key === 'daily' ? r.date : m.date, r.definition, r.median, r.n, r.delta4, r.delta26, r.range?.[0], r.range?.[1], r.previous, '', '', r.role, r.package_scope, r.verification]),
    ...m.ruler.weeks.map((p, i) => [m.entity.id, m.release, 'weekly_commits', p.date, p.value, 'commits', m.readings.find(r => r.key === 'commit_series')!.source, m.date, 'Week start reconstructed from capture Sunday; original timestamps not retained', m.commitBand[i]?.median, m.commitBand[i]?.n, '', '', '', '', '', m.commitBand[i]?.p25, m.commitBand[i]?.p75]),
    ...m.years.map(p => [m.entity.id, m.release, 'yearly_citing_works', p.year, p.value, 'citing works', m.readings.find(r => r.key === 'citation_series')!.source, m.date, 'Completed calendar year', '', '', '', '', '', '', '', '', '']),
  ].map((row, i) => [...row.slice(0, 21), ...Array(Math.max(0, 21 - row.length)).fill(''),
    ...(i === 0 ? ['record_status', 'latest_snapshot', 'last_measured'] : availability)]));
}
export function historyCSV(m: CardBModel) {
  const availability = csvAvailability(m);
  return csv([['entity_id', 'snapshot_id', 'snapshot_date', 'captured_at', 'commits_per_week', 'citing_works', 'direct_dependents', 'dependents_partition', 'daily_dependents_unscored', 'stars',
    'weekly_dependents_source', 'weekly_dependents_role', 'weekly_package_scope', 'weekly_verification', 'daily_dependents_date', 'daily_dependents_source', 'daily_dependents_role', 'daily_package_scope', 'daily_verification', 'record_status', 'latest_snapshot', 'last_measured'],
    ...m.history.map(p => { const v = metrics(p.entity), d = m.historyDependents(p); return [m.entity.id, p.snapshot.snapshot_id, p.snapshot.snapshot_date, p.snapshot.captured_at,
      v.commits, v.citations, v.dependents, p.entity.axes.deps_direct_dependents_momentum?.as_of_partition ?? null, p.daily?.value ?? null, v.stars,
      d.weekly.source, d.weekly.role, d.weekly.package_scope, d.weekly.verification, d.daily.date, d.daily.source, d.daily.role, d.daily.package_scope, d.daily.verification,
      ...availability]; }),
  ]);
}
export function cohortCSV(m: CardBModel) {
  return csv([['entity_id', 'name', 'commits_per_week', 'citing_works', 'direct_dependents', 'stars', 'snapshot_id', 'snapshot_date', 'momentum', 'percentile'],
    ...m.peers.map(p => [p.id, p.name, p.commits, p.citations, p.dependents, p.stars, m.snapshot_id, m.date, p.momentum, p.percentile]),
  ]);
}

const gapEvidence = new Map<string, ReturnType<typeof observationEvidence>>();
export function systemFeed(m: CardBModel) {
  const ambiguous = ambiguousSnapshotIds();
  const published = legacyReleases(m.entity.id);
  const emitted = new Set<string>();
  let previous: string | null = null;
  const items: { id: string; url: string; title: string; date_published: string; content_text: string; _evidaxis: object }[] = [];
  for (const p of m.history) {
    const values = readingValues(metrics(p.entity), p.entity, p.commits, p.daily?.value);
    const signature = JSON.stringify(values);
    const { snapshot_date: date, snapshot_id: sid } = p.snapshot;
    if (signature === previous) continue;
    previous = signature;
    const version = assetVersion(m.entity.id, date, sid, ambiguous);
    const release = version === 'b1' ? legacyReleaseId(sid) : presentationReleaseId(date, sid);
    // The first changed reading kept the legacy ID even when its CSV
    // represented the other July date.
    const eventId = published?.has(sid) && !emitted.has(sid) ? legacyReleaseId(sid) : release;
    emitted.add(sid);
    const url = version ? `${m.url}values-${release}.csv` : `https://evidaxis.org/snapshots/${date}/snapshot.json`;
    const dependents = m.historyDependents(p);
    // Either release can supply the stricter privacy decision.
    const name = p.entity.name === neutralName(m.entity.id) ? p.entity.name : m.entity.name;
    items.push({ id: `${m.url}#reading-${eventId}`, url,
      title: `${name}: published readings, ${p.snapshot.snapshot_date}`, date_published: p.snapshot.captured_at,
      content_text: `${name}, snapshot ${p.snapshot.snapshot_date}: ${Object.entries(metrics(p.entity)).filter(([k, v]) => k !== 'dependents' && v !== null).map(([k, v]) => `${k} ${v}`).join('; ')}. `
        + `${dependents.weekly.label}: ${dependents.weekly.value ?? 'no reading'}; partition ${dependents.weekly.date ?? 'not captured'}; weekly axis input; source ${dependents.weekly.source}. ${dependents.weekly.definition} `
        + `${dependents.daily.label}: ${dependents.daily.value ?? 'no reading'}; captured ${dependents.daily.date ?? 'not captured'}; package ${dependents.daily.package_scope ?? 'not captured'}; source ${dependents.daily.source || 'not linked'}. ${dependents.daily.definition}`,
      _evidaxis: { entity_id: m.entity.id, release_id: release, values,
        dependent_readings: dependents, observation: m.availability },
    });
  }
  for (const entry of entityFeedEntries(m.entity.id).filter(e => e.event_kind === 'axis_threshold_lost' && e.snapshot_date <= m.date)) {
    items.push({ id: entry.url, url: entry.url, title: entry.title, date_published: entry.date_published,
      content_text: entry.summary, _evidaxis: entry });
  }
  const observations = new Map<string, typeof m.availability>();
  if (m.availability.state !== 'measured') observations.set(m.availability.latest_snapshot, m.availability);
  // A gap published by the reference build (legacy B) or by the transition
  // build (former A) keeps its event after the next snapshot.
  const gap = published ? baselineDate : transitionOf(m.entity.id);
  if (gap && gap < m.availability.latest_snapshot && snapshotByDate.has(gap)) {
    const prior = m.history.findLast(p => p.snapshot.snapshot_date <= gap);
    if (prior && prior.snapshot.snapshot_date < gap) {
      const lastSeenSnapshot = prior.snapshot.snapshot_date;
      if (!gapEvidence.has(gap)) gapEvidence.set(gap, observationEvidence(gap));
      observations.set(gap, recordAvailability({
        recordStatus: observationStatus(prior.entity, lastSeenSnapshot, gap, gapEvidence.get(gap)!),
        latestSnapshot: gap, lastSeenSnapshot,
      }));
    }
  }
  for (const [date, observation] of observations) items.push({
    id: `${m.url}#observation-${date}`, url: m.url,
    title: `${m.entity.name}: observation status, ${date}`,
    date_published: `${date}T00:00:00Z`, content_text: observation.message,
    _evidaxis: { observation },
  });
  return { version: 'https://jsonfeed.org/version/1.1', title: `${m.entity.name}: Evidaxis readings`,
    home_page_url: m.url, feed_url: `${m.url}feed.json`, authors: [{ name: 'Evidaxis' }], items: items.sort((a, b) => b.date_published.localeCompare(a.date_published)) };
}
export function systemAtom(m: CardBModel) {
  const feed = systemFeed(m);
  const entries = feed.items.map(i => `<entry><id>${xml(i.id)}</id><title>${xml(i.title)}</title><link href="${xml(i.url)}"/><updated>${xml(i.date_published)}</updated><content type="text">${xml(i.content_text)}</content></entry>`).join('');
  return `<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom"><id>${xml(m.url)}feed.atom</id><title>${xml(feed.title)}</title><author><name>Evidaxis</name></author><updated>${xml(feed.items[0]?.date_published ?? `${m.date}T00:00:00Z`)}</updated><link rel="self" href="${xml(m.url)}feed.atom"/><link rel="alternate" href="${xml(m.url)}"/>${entries}</feed>\n`;
}
