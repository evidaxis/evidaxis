#!/usr/bin/env node
// Run only against the reviewed pre-transition build, never the candidate.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const dist = resolve(process.env.EVIDAXIS_DIST ?? fileURLToPath(new URL('../dist/', import.meta.url)));
const output = resolve(process.argv[2] ?? fileURLToPath(new URL('./b1-immutable.sha256', import.meta.url)));
const assets = [], badges = [];
function walk(dir) {
  for (const entry of readdirSync(join(dist, dir), { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (/-b1\.(csv|svg)$/.test(path)) assets.push(path);
    else if (/^badge\/e_\w+\/\d{4}-w\d{2}\.svg$/.test(path)) badges.push(path);
  }
}
walk('');
const lines = [...assets.sort(), ...badges.sort()].map(path => {
  const hash = createHash('sha256').update(readFileSync(join(dist, path))).digest('hex');
  return hash + '  ' + path + '\n';
});
writeFileSync(output, lines.join(''));
console.log(`${assets.length} b1 files, ${badges.length} dated badges -> ${output}`);
