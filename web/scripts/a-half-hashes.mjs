#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';

// After P8a the A half outside the headline experiment renders template B, so
// only the 48 protected shells stay byte-frozen (CARD-PRESENTATION-POLICY-2026-12-16).
// The list is the fixed 48 IDs of the original assignment. Build before and after
// on identical data, hash both, and pass the earlier list with --compare: any
// changed or missing protected HTML page or JSON twin fails. An earlier list may
// also hold the former A half; only the 96 protected files are compared.
const args = process.argv.slice(2);
const at = args.indexOf('--compare');
const before = at >= 0 ? resolve(args.splice(at, 2)[1] ?? '') : null;
const dist = resolve(process.env.EVIDAXIS_DIST ?? new URL('../dist/', import.meta.url).pathname);
const output = resolve(args[0] ?? new URL('../.foundation-check/after.sha256', import.meta.url).pathname);
const assignment = JSON.parse(readFileSync(new URL('../src/data/canary-assignment.json', import.meta.url), 'utf8'));
const protectedIds = new Set(assignment.pairs.flatMap(p => [p.control, p.treatment]).map(url => new URL(url).pathname.split('/')[2]));
const ids = readdirSync(join(dist, 'e'), { withFileTypes: true }).filter(e => e.isDirectory() && protectedIds.has(e.name))
  .map(e => e.name).sort();
if (protectedIds.size !== 48 || ids.length !== 48) throw new Error('Missing protected experiment page');
// Read the baseline first; writing over it would compare the new build with itself.
// A link to the baseline is the same file: compare identities, not path strings.
const sameFile = (a, b) => { const x = statSync(a), y = statSync(b); return x.dev === y.dev && x.ino === y.ino; };
if (before && (before === output || (existsSync(output) && sameFile(before, output)))) {
  throw new Error('--compare must name the earlier list, not the output file');
}
const earlier = before && new Map(readFileSync(before, 'utf8').trimEnd().split('\n').map(line => [line.slice(66), line.slice(0, 64)]));
const paths = ids.flatMap(id => [`e/${id}/index.html`, `e/${id}.json`]);
const hashes = new Map(paths.map(path => [path, createHash('sha256').update(readFileSync(join(dist, path))).digest('hex')]));
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, paths.map(path => `${hashes.get(path)}  ${path}\n`).join(''));
console.log(`${ids.length} protected HTML pages and JSON twins -> ${output}`);
if (earlier) {
  const drift = paths.filter(path => earlier.get(path) !== hashes.get(path));
  for (const path of drift) console.error(`protected shell changed or missing: ${path}`);
  if (drift.length) process.exit(1);
  console.log(`all ${paths.length} protected files identical to ${before}`);
}
