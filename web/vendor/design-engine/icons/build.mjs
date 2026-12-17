import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

export const names = ['arrow-left', 'arrow-right', 'arrow-up', 'arrow-down', 'external-link', 'download', 'info', 'triangle-alert', 'check', 'x', 'chevron-left', 'chevron-right', 'chevron-up', 'chevron-down', 'search', 'filter', 'arrow-up-down', 'arrow-down-wide-narrow', 'calendar', 'map-pin', 'file-text', 'car', 'house', 'scale', 'pound-sterling', 'dollar-sign', 'clock', 'copy', 'menu', 'circle-help',
  // Care and local-service directories: contact, care profile, provider type, verification state.
  'phone', 'bed', 'wallet', 'badge-check', 'door-open', 'hospital', 'ambulance', 'heart-handshake', 'users', 'building-2', 'house-heart', 'stethoscope', 'clipboard-list', 'circle-check', 'circle-alert', 'list-checks', 'route', 'hand-heart', 'send', 'message-circle-question',
  // Consumer help (aimultipass.com 01.12.2026): where the money went, reviews, fast access.
  'globe', 'smartphone', 'store', 'zap', 'quote', 'shield-check', 'receipt', 'messages-square', 'banknote'];
const root = new URL('../', import.meta.url);
export const articleNames = ['thumbs-up', 'thumbs-down', 'share-2', 'link', 'list', 'arrow-up', 'chevron-down'];
export const socialNames = ['telegram', 'facebook', 'x', 'viber'];
export function iconName(name) {
  if (!names.includes(name)) throw new Error(`Unknown icon: ${name}`);
  return name;
}
async function lucideSymbol(name) {
  const svg = await readFile(new URL(`node_modules/lucide-static/icons/${name}.svg`, root), 'utf8');
  const body = svg.match(/<svg\b[^>]*>([\s\S]*?)<\/svg>/)?.[1];
  if (!body || /<script|<foreignObject|\bon\w+=/i.test(body)) throw new Error(`Invalid Lucide SVG: ${name}`);
  return `<symbol id="${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body.trim()}</symbol>`;
}
export async function buildIcons() {
  const symbols = [];
  for (const name of names) symbols.push(await lucideSymbol(name));
  await mkdir(new URL('dist/', root), { recursive: true });
  await writeFile(new URL('dist/icons.svg', root), `<svg xmlns="http://www.w3.org/2000/svg">\n${symbols.join('\n')}\n</svg>\n`);
  const article = [];
  for (const name of articleNames) article.push(await lucideSymbol(name));
  for (const name of socialNames) {
    const svg = await readFile(new URL(`icons/simple-icons/${name}.svg`, root), 'utf8');
    const path = svg.match(/<path d="[^"]+"\s*\/>/)?.[0];
    if (!path) throw new Error(`Invalid Simple Icons SVG: ${name}`);
    article.push(`<symbol id="brand-${name}" viewBox="0 0 24 24" fill="currentColor">${path}</symbol>`);
  }
  await writeFile(new URL('dist/article-icons.svg', root), `<svg xmlns="http://www.w3.org/2000/svg">\n${article.join('\n')}\n</svg>\n`);
  await copyFile(new URL('icons/LICENSE-simple-icons.md', root), new URL('dist/LICENSE-simple-icons.md', root));
  // Includes ISC for Lucide and MIT for its Feather-derived icons.
  await copyFile(new URL('node_modules/lucide-static/LICENSE', root), new URL('icons/LICENSE-lucide.txt', root));
  await copyFile(new URL('icons/LICENSE-lucide.txt', root), new URL('dist/LICENSE-lucide.txt', root));
  console.log(`Built ${symbols.length} Lucide symbols; ${article.length} article symbols`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await buildIcons();
