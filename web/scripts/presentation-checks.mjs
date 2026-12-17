import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { elements, parseHTML, plainText } from './card-b-html.mjs';
import { csvRows } from './csv-rows.mjs';
import { assetVersion, collisionId, baselineDate, readingValues, releaseDate, transitionOf } from '../src/lib/cardB/presentation.mjs';
import { ambiguousSnapshotIds } from '../src/lib/snapshot-ids.mjs';
import { presentsTemplateB } from '../src/lib/cardB/policy.mjs';
import { legacyReleases, sha256 } from '../src/lib/cardB/published.mjs';
export { parseManifest, productionManifest, unitHarness } from '../src/lib/cardB/published.mjs';

export function immutableAudit(pending) {
  let changed = 0, unexpected = 0;
  return {
    inspect(path, bytes) {
      const expected = pending.get(path);
      if (!expected) {
        if (/-b1\.(csv|svg)$/.test(path)) unexpected++;
        return;
      }
      pending.delete(path);
      if (sha256(bytes) !== expected) changed++;
    },
    finish() {
      const errors = [], warnings = [];
      if (unexpected) errors.push(`presentation: ${unexpected} unexpected b1 assets`);
      if (changed || pending.size) warnings.push(`presentation probation: ${changed} changed, ${pending.size} missing against b1 and dated badge hashes`);
      return { errors, warnings };
    },
  };
}

export function checkFeedLinks(dist, body, label, history, requiredEvents = [], ambiguous) {
  const errors = [];
  const origin = 'https://evidaxis.org';
  const base = new URL(label, origin);
  const id = label.split('/')[1];
  const ids = new Set();
  const home = origin + '/e/' + id + '/';
  const readings = new Map();
  const published = legacyReleases(id);
  function item(key, href, title, payload) {
    if (!key || ids.has(key)) errors.push('presentation: missing or duplicate feed ID ' + label);
    ids.add(key);
    if (key?.includes('#reading-')) {
      const reading = key.match(/#reading-(?:(\d{4}-\d\d-\d\d)-)?([a-f0-9]{12})-(b[12])$/);
      const [, explicit, sid, suffix] = reading ?? [];
      const date = title?.match(/(\d{4}-\d\d-\d\d)$/)?.[1] ?? explicit ?? history?.find(row => row.sid === sid)?.date;
      const version = assetVersion(id, date, sid, ambiguous);
      const release = version === 'b1' ? sid + '-b1' : date + '-' + sid + '-b2';
      if (!readings.has(sid)) readings.set(sid, []);
      readings.get(sid).push({ date, key, release });
      const target = version ? home + 'values-' + release + '.csv' : origin + '/snapshots/' + date + '/snapshot.json';
      const row = history?.find(row => row.date === date && row.sid === sid);
      if (!date || !suffix || href !== target || (history && !row)) {
        errors.push('presentation: wrong reading destination ' + label);
      }
      // The JSON item carries the reading itself. A retained event ID says
      // nothing about it, so compare the payload with the archived row.
      if (payload && row && (payload._evidaxis?.release_id !== release || payload.date_published !== row.captured
        || JSON.stringify(payload._evidaxis?.values) !== JSON.stringify(row.values))) {
        errors.push('presentation: wrong reading payload ' + label);
      }
    } else if ((key?.includes('#observation-') && href !== home) || (key?.startsWith(origin + '/signals/') && key !== href)) {
      errors.push('presentation: wrong event destination ' + label);
    }
  }
  function link(href) {
    try {
      if (typeof href === 'string' && href.trim()) {
        const url = new URL(href, base);
        const path = resolve(dist, decodeURIComponent(url.pathname.slice(1)));
        if (url.origin === origin && (path === resolve(dist) || path.startsWith(resolve(dist) + sep))) {
          const stat = statSync(path, { throwIfNoEntry: false });
          if (stat?.isFile() && !url.pathname.endsWith('/')) return;
          if (stat?.isDirectory() && statSync(join(path, 'index.html'), { throwIfNoEntry: false })?.isFile()) return;
        }
      }
    } catch { /* Invalid encoding is a broken destination too. */ }
    errors.push('presentation: feed link missing ' + label);
  }
  try {
    if (label.endsWith('.json')) {
      const feed = JSON.parse(body);
      for (const entry of feed.items) { item(entry.id, entry.url, entry.title, entry); link(entry.url); }
    } else {
      const doc = parseHTML(body);
      const tags = (node, tag) => elements(node, n => n.tag === tag);
      if (tags(doc, 'feed').length !== 1) throw new Error();
      for (const entry of tags(doc, 'entry')) {
        const links = tags(entry, 'link');
        const title = tags(entry, 'title')[0];
        item(plainText(tags(entry, 'id')[0]), links[0]?.attrs.href, title && plainText(title));
        if (links.length !== 1) link(null);
      }
      for (const node of tags(doc, 'link')) link(node.attrs.href);
    }
    for (const [sid, items] of readings) {
      items.sort((a, b) => a.date.localeCompare(b.date));
      for (const [i, { date, key, release }] of items.entries()) {
        const event = i === 0 && published?.has(sid) ? sid + '-b1' : release;
        if (key !== home + '#reading-' + event || items[i - 1]?.date === date) {
          errors.push('presentation: wrong reading destination ' + label);
        }
      }
    }
    let previous;
    for (const row of history ?? []) {
      const signature = JSON.stringify(row.values);
      if (signature === previous) continue;
      previous = signature;
      if (!readings.get(row.sid)?.some(item => item.date === row.date)) {
        errors.push('presentation: published reading ID missing ' + label);
        break;
      }
    }
    if (requiredEvents.some(url => !ids.has(url))) errors.push('presentation: published event ID missing ' + label);
  } catch {
    errors.push('presentation: invalid feed ' + label);
  }
  return errors;
}

// Derive chart eligibility from the archived series, independently of the routes.
// A missing SVG must fail even if its link disappeared from the HTML too.
function chartBlocks(entity, snapshot, weekly, peers, history, observationRows, dailyCount) {
  const id = entity.entity_id;
  const blocks = ['changes'];
  if (weekly[id]?.length) blocks.push('commits', 'heatmap');
  if (Object.keys(entity.axes?.openalex_citation_momentum?.by_year ?? {})
    .some(year => +year < +snapshot.snapshot_date.slice(0, 4))) blocks.push('citations');
  if (entity.cohort !== 'unassigned-v1' && peers.has(entity.cohort)) blocks.push('niche');
  if (history.some(row => row.partition && Number.isFinite(row.values.dependents))) blocks.push('dependents');
  const reconstructed = observationRows('backfill/' + id + '.backfill.jsonl')
    .filter(r => r.reconstructable === true && r.signal === 'github_commit_velocity_weekly' && r.period && r.period <= snapshot.period);
  if (reconstructed.length >= 2) blocks.push('backfill');
  if (dailyCount >= 2) blocks.push('daily');
  return blocks;
}

// Compare emitted numbers with the snapshot itself, independently of the
// card cache. In July the system row was right and its comparison was wrong.
function snapshotMetrics(entity) {
  const gh = entity.axes?.github_commit_velocity, oa = entity.axes?.openalex_citation_momentum;
  const dd = entity.axes?.deps_direct_dependents_momentum;
  return {
    commits: gh?.recent_weekly_commits ?? null,
    citations: oa?.status !== 'absent' && entity.openalex_work_ids?.length ? oa?.total_citations ?? null : null,
    dependents: dd?.status !== 'out_of_panel' ? dd?.latest ?? null : null,
    stars: gh?.stars_not_scored ?? null,
  };
}

// The card's interpolation and the collector's one-decimal rounding; the
// inputs below come from the dated provenance and history, not the card.
function quantile(values, q) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b), i = (sorted.length - 1) * q;
  return sorted[Math.floor(i)] + (sorted[Math.ceil(i)] - sorted[Math.floor(i)]) * (i % 1);
}
function roundedAverage(values) {
  const scaled = values.reduce((a, b) => a + b, 0) / values.length * 10;
  return (scaled % 1 === .5 ? Math.round(scaled / 2) * 2 : Math.round(scaled)) / 10;
}
const weeksBefore = (date, weeks) => new Date(Date.parse(date + 'T00:00:00Z') - weeks * 604800000).toISOString().slice(0, 10);
const span = values => values.length ? [Math.min(...values), Math.max(...values)] : null;
const difference = (a, b) => a === null || b === null ? null : a - b;

function weeklyBand(snapshot, cohort, weekly) {
  if (cohort === 'unassigned-v1') return [];
  const series = snapshot.entities.filter(e => e.cohort === cohort).map(e => weekly[e.entity_id] ?? []);
  return Array.from({ length: Math.max(0, ...series.map(s => s.length)) }, (_, i) => {
    const values = series.map(s => s[i]).filter(Number.isFinite);
    return { median: quantile(values, .5), n: values.length, p25: quantile(values, .25), p75: quantile(values, .75) };
  });
}

// `history` ends with the row of `date`; later rows must not leak in.
function readingContext(history, date, weekly) {
  const previous = history.at(-2), current = history.at(-1).values;
  const averages = weekly.slice(11).map((_, i) => roundedAverage(weekly.slice(i, i + 12)));
  const trailing = offset => {
    const end = weekly.length - offset;
    return end >= 12 ? roundedAverage(weekly.slice(end - 12, end)) : null;
  };
  const result = {};
  for (const key of ['commits', 'citations', 'dependents', 'stars']) {
    const prior = weeks => key === 'commits' ? trailing(weeks)
      : history.find(row => row.date === weeksBefore(date, weeks))?.values[key] ?? null;
    result[key] = {
      previous: previous ? previous.values[key] : null,
      range: key === 'commits' ? span(averages)
        : span(history.filter(row => row.date >= weeksBefore(date, 52)).map(row => row.values[key]).filter(Number.isFinite)),
      delta4: difference(current[key], prior(4)), delta26: difference(current[key], prior(26)),
    };
  }
  return result;
}

function comparisons(snapshot, cohort) {
  const members = cohort === 'unassigned-v1' ? [] : snapshot.entities.filter(e => e.cohort === cohort).map(snapshotMetrics);
  const result = {};
  for (const key of ['commits', 'citations', 'dependents', 'stars']) {
    const values = members.map(row => row[key]).filter(Number.isFinite).sort((a, b) => a - b);
    const n = values.length, mid = Math.floor(n / 2);
    result[key] = { n, median: !n ? null : n % 2 ? values[mid] : values[mid - 1] + (values[mid] - values[mid - 1]) / 2 };
  }
  return result;
}

// Read the pinned observation independently of the card. The day's file can
// postdate the snapshot, even when its directory has the right date.
function dailyReadings(snapshot, pins, observationRows) {
  const cutoff = Date.parse(snapshot.captured_at);
  function eligible(row) {
    const pin = pins.get(row.entity_id), signal = row.signals?.deps_dev_dependents;
    return pin && signal && signal.source_system === pin.system && signal.package === pin.package
      && row.status !== 'retracted' && Date.parse(row.captured_at) <= cutoff;
  }
  const day = new Map();
  for (const row of observationRows(snapshot.snapshot_date + '/deps.jsonl')) {
    if (eligible(row) && row.coverage === 'matched' && Number.isFinite(row.signals.deps_dev_dependents.value)) {
      day.set(row.entity_id, row);
    }
  }
  return id => {
    const periods = new Map();
    let fallback;
    if (pins.get(id)) for (const row of observationRows('history/' + id + '.deps.jsonl')) {
      if (row.entity_id !== id || !row.period || !eligible(row)) continue;
      const value = row.signals.deps_dev_dependents.value;
      const captured = row.captured_at.replace(/\+00:00$/, 'Z');
      if (Number.isFinite(value) && captured >= (periods.get(row.period)?.captured ?? '')) {
        periods.set(row.period, { captured, value });
      }
      if (row.coverage === 'matched' && (!fallback || row.period > fallback.period
        || (row.period === fallback.period && captured >= fallback.captured))) {
        fallback = { period: row.period, captured, row };
      }
    }
    const row = day.get(id) ?? fallback?.row;
    const value = row?.signals.deps_dev_dependents.value;
    const series = [...periods.values()].map(p => p.value);
    return { value: Number.isFinite(value) ? value : null, date: Number.isFinite(value) ? row.captured_at.slice(0, 10) : null,
      n: series.length, min: series.length ? Math.min(...series) : null, max: series.length ? Math.max(...series) : null };
  };
}

export function datedAudit(archive, data, dist) {
  const pending = new Map(), histories = new Map(), errors = [];
  let unexpected = 0;
  const observations = new Map();
  function observationRows(name) {
    if (!observations.has(name)) {
      const file = join(data, 'observations', name);
      observations.set(name, existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(s => s.trim()).map(s => JSON.parse(s)) : []);
    }
    return observations.get(name);
  }
  const atTransition = new Map();
  const archiveDates = new Set(archive.map(a => a.date));
  for (const { date, snapshot } of archive) {
    for (const { entity_id: id } of snapshot.entities) {
      const start = transitionOf(id);
      if (start && date <= start) atTransition.set(id, date);
    }
  }
  const pinPath = join(data, 'deps_id_map.json');
  const pins = existsSync(pinPath) ? JSON.parse(readFileSync(pinPath, 'utf8')).pins : {};
  const byEntity = new Map();
  // The current verified pin applies to the entire history, including gaps.
  for (const { snapshot } of archive) {
    for (const entity of snapshot.entities) byEntity.set(entity.entity_id, pins[entity.github_repo]);
  }
  const ambiguous = ambiguousSnapshotIds(archive.map(a => a.snapshot));
  const collision = ambiguous.get(collisionId);
  if (!collision?.includes('2026-07-03') || !collision.includes('2026-07-04')) errors.push('presentation: July collision dates missing');
  for (const { date, snapshot } of archive) {
    const sid = snapshot.snapshot_id;
    const medians = new Map(), bands = new Map();
    const peers = new Set(snapshot.entities.filter(e => Number.isFinite(e.axes?.github_commit_velocity?.recent_weekly_commits)).map(e => e.cohort));
    const weekly = JSON.parse(readFileSync(join(data, 'snapshots', date, 'provenance.json'), 'utf8')).github_weekly_raw ?? {};
    const dailyFor = dailyReadings(snapshot, byEntity, observationRows);
    for (const entity of snapshot.entities) {
      const id = entity.entity_id;
      if (!presentsTemplateB(id)) continue;
      if (!histories.has(id)) {
        histories.set(id, []);
        for (const ext of ['json', 'atom']) pending.set(`e/${id}/feed.${ext}`, { kind: 'feed', history: histories.get(id) });
      }
      const history = histories.get(id);
      const axis = entity.axes?.deps_direct_dependents_momentum;
      const daily = dailyFor(id);
      const values = readingValues(snapshotMetrics(entity), entity, weekly[id] ?? [], daily.value);
      history.push({ date, sid, values, captured: snapshot.captured_at, dailyDate: daily.date, partition: axis?.as_of_partition });
      if (assetVersion(id, date, sid, ambiguous) !== 'b2' && atTransition.get(id) !== date) continue;
      const release = `${releaseDate(id, date)}-${sid}-b2`;
      const record = { id, date, sid, release };
      if (!medians.has(entity.cohort)) medians.set(entity.cohort, comparisons(snapshot, entity.cohort));
      if (!bands.has(entity.cohort)) bands.set(entity.cohort, weeklyBand(snapshot, entity.cohort, weekly));
      pending.set(`e/${id}/values-${release}.csv`, { ...record, kind: 'values', values, captured: snapshot.captured_at,
        daily, previousDaily: history.at(-2)?.values.daily_dependents, readings: readingContext(history, date, values.weekly_commits),
        comparisons: medians.get(entity.cohort), band: bands.get(entity.cohort), partition: axis?.as_of_partition, weekly: values.weekly_commits,
        years: Object.entries(entity.axes?.openalex_citation_momentum?.by_year ?? {}).filter(([year]) => +year < +date.slice(0, 4)),
        hasDependents: history.some(row => Number.isFinite(row.values.dependents)) });
      pending.set(`e/${id}/history-${release}.csv`, { ...record, kind: 'history', history, length: history.length });
      pending.set(`ai/cohorts/${entity.sub_niche}/values-${release}.csv`, { ...record, kind: 'cohort', cohort: entity.cohort, snapshot });
      for (const block of chartBlocks(entity, snapshot, weekly, peers, history, observationRows, daily.n)) {
        pending.set(`charts/e/${id}/${block}-${release}.svg`, { ...record, kind: 'chart', block });
      }
    }
  }
  return {
    inspect(path, body) {
      const entry = pending.get(path);
      if (!entry) {
        if (/-b2\.(csv|svg)$/.test(path)) unexpected++;
        return;
      }
      pending.delete(path);
      if (entry.kind === 'feed') {
        const id = path.split('/')[1];
        const twin = join(dist, 'e', id + '.json');
        const events = [];
        if (existsSync(twin)) {
          const { events: signals, observation } = JSON.parse(readFileSync(twin, 'utf8'));
          for (const signal of signals ?? []) {
            if (signal.event_kind === 'axis_threshold_lost' && signal.snapshot_date <= entry.history.at(-1).date) events.push(signal.url);
          }
          if (observation && observation.state !== 'measured') events.push(`https://evidaxis.org/e/${id}/#observation-${observation.latest_snapshot}`);
        }
        // Legacy B keeps the reference build's gap, former A the transition build's.
        const gap = legacyReleases(id) ? baselineDate : transitionOf(id);
        const prior = gap && entry.history.findLast(row => row.date <= gap);
        if (prior && prior.date < gap && archiveDates.has(gap)) {
          events.push(`https://evidaxis.org/e/${id}/#observation-${gap}`);
        }
        for (const error of checkFeedLinks(dist, body, path, entry.history, events, ambiguous)) errors.push(error);
      } else if (!matchesAsset(entry, body)) errors.push('presentation: wrong identity ' + path);
    },
    finish() {
      if (unexpected) errors.push(`presentation: ${unexpected} unexpected b2 assets`);
      for (const path of pending.keys()) errors.push('presentation: missing ' + path);
      return errors;
    },
  };
}

export function matchesAsset(entry, body) {
  const { id, release, sid, date, kind } = entry;
  if (kind === 'chart') {
    const svg = parseHTML(body).children[0];
    return svg?.tag === 'svg' && svg.attrs['data-entity'] === id && svg.attrs['data-release'] === release
      && svg.attrs['aria-labelledby'] === `${entry.block}-title ${entry.block}-desc`
      && body.includes('captured ' + date + '.');
  }
  const rows = csvRows(body);
  if (!rows.length) return false;
  const captured = row => row.record_status === 'measured' && row.latest_snapshot === date && row.last_measured === date;
  const cell = value => String(value ?? '');
  if (kind === 'history') return rows.length === entry.length && rows.every((row, i) => {
    const point = entry.history[i], v = point.values;
    return captured(row) && row.entity_id === id && row.snapshot_id === point.sid && row.snapshot_date === point.date
      && row.captured_at === point.captured && row.dependents_partition === cell(point.partition)
      && row.daily_dependents_unscored === cell(v.daily_dependents) && row.daily_dependents_date === cell(point.dailyDate)
      && row.commits_per_week === cell(v.commits) && row.citing_works === cell(v.citations)
      && row.direct_dependents === cell(v.dependents) && row.stars === cell(v.stars);
  });
  if (kind === 'cohort') {
    const members = new Map(entry.snapshot.entities.filter(e => e.cohort === entry.cohort).map(e => [e.entity_id, e]));
    return members.size === rows.length && rows.every(row => {
      const entity = members.get(row.entity_id);
      if (!entity || row.snapshot_date !== date || row.snapshot_id !== sid) return false;
      members.delete(row.entity_id);
      const v = snapshotMetrics(entity);
      return row.commits_per_week === cell(v.commits) && row.citing_works === cell(v.citations)
        && row.direct_dependents === cell(v.dependents) && row.stars === cell(v.stars)
        && row.momentum === cell(entity.momentum) && row.percentile === cell(entity.percentile);
    });
  }
  if (!entry.values || !entry.daily) return false;
  const dailyDate = entry.daily.date ?? 'not captured';
  if (!rows.every(row => captured(row) && row.entity_id === id && row.release_id === release
    && row.captured_date === (row.metric === 'daily' ? dailyDate : date))) return false;
  const required = new Set(['commits', 'citations', 'dependents', 'stars', 'daily']);
  if (!entry.weekly.length) required.add('commit_series');
  if (!entry.years.length) required.add('citation_series');
  if (!entry.hasDependents) required.add('dependents_series');
  let week = 0, year = 0;
  for (const row of rows) {
    const key = row.metric;
    if (key === 'weekly_commits') {
      const start = new Date(entry.captured.slice(0, 10));
      start.setUTCDate(start.getUTCDate() - start.getUTCDay() - 7 * (entry.weekly.length - week - 1));
      const band = entry.band[week];
      if (row.niche_median !== cell(band?.median) || row.n !== cell(band?.n)
        || row.niche_p25 !== cell(band?.p25) || row.niche_p75 !== cell(band?.p75)) return false;
      if (row.period !== start.toISOString().slice(0, 10) || row.value !== cell(entry.weekly[week++])) return false;
    } else if (key === 'yearly_citing_works') {
      const point = entry.years[year++];
      if (!point || row.period !== point[0] || row.value !== cell(point[1])) return false;
    } else {
      if (!required.delete(key)) return false;
      if (key === 'daily') {
        const { value, n, min, max } = entry.daily;
        if (row.period !== dailyDate || row.value !== cell(value) || row.n !== cell(n) || row.niche_median !== ''
          || row.range_52w_min !== cell(min) || row.range_52w_max !== cell(max) || row.previous_reading !== cell(entry.previousDaily)) return false;
        continue;
      }
      if (row.period !== (key === 'dependents' ? entry.partition ?? date : date) || row.value !== cell(entry.values[key])) return false;
      const comparison = entry.comparisons[key];
      if (row.niche_median !== cell(comparison?.median) || row.n !== cell(comparison?.n ?? 0)) return false;
      // Series rows appear only without a reading and carry no comparison.
      const context = entry.readings[key] ?? {};
      if (row.previous_reading !== cell(context.previous) || row.range_52w_min !== cell(context.range?.[0])
        || row.range_52w_max !== cell(context.range?.[1]) || row.delta_4w !== cell(context.delta4)
        || row.delta_26w !== cell(context.delta26)) return false;
    }
  }
  return !required.size && week === entry.weekly.length && year === entry.years.length;
}
