import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from '../path-policy.mjs';

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

// Pinned independently of the inventory: 210,284 b1 files and 79,421 dated badges.
const baseline = 'e593d16c29cf4be17ce28c78b4c82972f4bd6858e4847099af7f60dc7afab4d8';
export function parseManifest(bytes, fixture = false) {
  if (!fixture && sha256(bytes) !== baseline) throw new Error('immutable manifest digest mismatch');
  const files = new Map();
  for (const line of bytes.toString().trimEnd().split('\n')) {
    const match = /^([a-f0-9]{64})  ((?:(?:ai\/cohorts\/[a-z0-9-]+|e\/e_\w+)\/(?:values|history)-[a-f0-9]{12}-b1\.csv|charts\/e\/e_\w+\/[a-z]+-[a-f0-9]{12}-b1\.svg|badge\/e_\w+\/\d{4}-w\d{2}\.svg))$/.exec(line);
    if (!match) throw new Error('malformed immutable manifest entry');
    if (files.has(match[2])) throw new Error('duplicate immutable manifest entry');
    files.set(match[2], match[1]);
  }
  return files;
}

export function unitHarness(env = process.env) {
  const unit = env.EVIDAXIS_UNIT_TEST === '1';
  if (unit && readFileSync[Symbol.for('evidaxis.unit-guard')] !== true) throw new Error('missing hermetic unit harness');
  return unit;
}

export function productionManifest(env = process.env) {
  const unit = unitHarness(env);
  if (!unit && env.EVIDAXIS_B1_MANIFEST !== undefined) throw new Error('immutable manifest override forbidden');
  const path = env.EVIDAXIS_B1_MANIFEST ?? join(REPO_ROOT, 'web/scripts/b1-immutable.sha256');
  if (!existsSync(path)) throw new Error('immutable manifest missing');
  const files = parseManifest(readFileSync(path), unit && !!env.EVIDAXIS_B1_MANIFEST);
  releases = new Map();
  baselineSystems = new Set();
  charts = new Set();
  for (const file of files.keys()) {
    if (file.startsWith('badge/')) baselineSystems.add(file.split('/')[1]);
    if (file.startsWith('charts/')) charts.add(file);
    const match = /^e\/(e_\w+)\/values-([a-f0-9]{12})-b1\.csv$/.exec(file);
    if (!match) continue;
    const [, id, sid] = match;
    if (!releases.has(id)) releases.set(id, new Set());
    releases.get(id).add(sid);
  }
  return files;
}

// A replay can replace a capture on the same Saturday. Only the actual
// system and snapshot pair in the reviewed inventory has a legacy URL.
let releases, baselineSystems, charts;
export function legacyReleases(id) {
  if (!releases) productionManifest();
  return releases.get(id);
}

// A published pair does not imply every block eligible today was published:
// a replay can add reconstructed or daily points after the release.
export function publishedChart(path) {
  if (!releases) productionManifest();
  return charts.has(path);
}

// A dated badge also exists for former A systems, which have no b1 CSV.
export function wasTemplateA(id) {
  if (!releases) productionManifest();
  return baselineSystems.has(id) && !releases.has(id);
}
