// Design B ("Clean lab", approved 16.12.2026): the vendored laboratory language plus the
// site layer, served as one stylesheet whose name carries its content hash. Only pages
// rendered with Base `lab` link it, so no other page gains a byte.
// Fonts come from the site's own faces (global.css and @fontsource imports in Base), so the
// language's @font-face blocks, which point at files this site does not serve, are left out.
// Read from disk with the same repository root the data loaders use (vitest returns '' for ?raw CSS).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from './path-policy.mjs';

const language = readFileSync(join(REPO_ROOT, 'web', 'vendor', 'design-engine', 'dist', 'languages', 'evidaxis-lab.css'), 'utf8');
const site = readFileSync(join(REPO_ROOT, 'web', 'src', 'styles', 'lab.css'), 'utf8');

const compact = (css: string) => css
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/@font-face\s*\{[^{}]*\}/g, '')
  .replace(/\n\s*\n+/g, '\n');

export const LAB_CSS = `${compact(language).trim()}\n${compact(site).trim()}\n`;
export const LAB_CSS_FILE = `evidaxis-lab.${createHash('sha256').update(LAB_CSS).digest('hex').slice(0, 12)}`;
// The build writes /styles/<file>.css. The dev server applies trailingSlash 'always' to dynamic
// endpoints (the chart SVGs share this), so only there the address ends in a slash.
export const LAB_CSS_HREF = `/styles/${LAB_CSS_FILE}.css${import.meta.env.DEV ? '/' : ''}`;
