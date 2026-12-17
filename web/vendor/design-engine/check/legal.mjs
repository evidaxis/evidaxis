import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, join, extname } from 'node:path';

const engine = new URL('../', import.meta.url);
export const forbiddenColors = ['#1d70b8', '#5694ca', '#8eb8dc', '#ffdd00', '#1a65a6'];
export const DEFAULT_INDEPENDENCE = 'Independent site. Not affiliated with <department> or GOV.UK.';
export function independenceText(tokens) {
  const value = tokens?.legal?.independence;
  if (typeof value === 'string' && value.trim()) return value;
  if (!value || typeof value !== 'object') return null;
  for (const key of ['$value', '$description', 'value']) if (typeof value[key] === 'string' && value[key].trim()) return value[key];
  return null;
}
export async function independenceTemplate(slug) {
  if (!slug || !/^[a-z][a-z0-9-]*$/.test(slug)) return null;
  try {
    const tokens = JSON.parse(await readFile(new URL(`languages/${slug}/language.tokens.json`, engine), 'utf8'));
    const main = independenceText(tokens);
    // A bilingual site may state independence in each page language (civic-ua: uk + ru, 22.10.2026).
    const alternates = (tokens?.legal?.independence_alternates ?? []).map(value => independenceText({ legal: { independence: value } })).filter(Boolean);
    return main && alternates.length ? [main, ...alternates] : main;
  }
  catch { return null; }
}
function escapeRegExp(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
export function independenceIssue(visible, template) {
  if (Array.isArray(template)) {
    const issues = template.map(one => independenceIssue(visible, one));
    return issues.some(issue => issue === null) ? null : `Missing independence statement or empty department: ${template.join(' | ')}`;
  }
  if (!template) return null;
  const parts = template.split('<department>');
  const pattern = parts.length === 2
    ? escapeRegExp(parts[0].trimEnd()) + '\\s*(.*?)\\s*' + escapeRegExp(parts[1].trimStart())
    : escapeRegExp(template);
  const statements = [...visible.matchAll(new RegExp(pattern, 'g'))];
  if (!statements.length || (parts.length === 2 && statements.some(([, department]) => !/[\p{L}\p{N}]/u.test(department ?? '')))) {
    return `Missing independence statement or empty department: ${template}`;
  }
  return null;
}
const rgbColors = new Set(forbiddenColors.map(hex => hex.slice(1).match(/../g).map(n => parseInt(n, 16)).join(',')));
const normalizePath = value => value.replace(/[\s,]/g, '').toLowerCase();
// Also recognise the installed crown when its classes and accessible label were removed.
// Vendored copies keep the logo outside node_modules (see bin/sync.mjs).
const logo = await readFile(new URL('third_party/govuk-frontend/logo.njk', engine), 'utf8')
  .catch(() => readFile(new URL('node_modules/govuk-frontend/dist/govuk/macros/logo.njk', engine), 'utf8'));
const crown = logo.match(/set _tudorCrown %}([\s\S]*?)endset/)[1];
const crownPaths = [...crown.matchAll(/\bd="([^"]+)"/g)].map(([, path]) => normalizePath(path));

function decode(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (_, entity) => {
    if (entity[0] === '#') return String.fromCodePoint(parseInt(entity.slice(entity[1].toLowerCase() === 'x' ? 2 : 1), entity[1].toLowerCase() === 'x' ? 16 : 10));
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[entity.toLowerCase()];
  });
}
function attributes(tag) {
  const result = {};
  for (const [, name, double, single, bare] of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) result[name.toLowerCase()] = decode(double ?? single ?? bare);
  return result;
}
function text(html) {
  return decode(html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1>/gi, '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

export function inspectSource(source, html = false, independence) {
  const issues = [];
  const content = source.replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g, '');
  for (const match of content.matchAll(/#[\da-f]{3,8}\b/gi)) {
    if (forbiddenColors.includes(match[0].slice(0, 7).toLowerCase())) issues.push(`Forbidden GOV.UK colour ${match[0]}`);
  }
  for (const match of content.matchAll(/\brgba?\(([^()]+)\)/gi)) {
    const channels = match[1].split('/')[0].trim().split(/[,\s]+/).slice(0, 3);
    if (channels.length === 3 && channels.every(n => /^\d*\.?\d+%?$/.test(n))) {
      const rgb = channels.map(n => Math.round(parseFloat(n) * (n.endsWith('%') ? 2.55 : 1))).join(',');
      if (rgbColors.has(rgb)) issues.push(`Forbidden GOV.UK colour ${match[0]}`);
    }
  }
  for (const match of content.matchAll(/(?:\bfont(?:-family)?|--[\w-]*font[\w-]*)\s*:\s*([^;{}]+)/gi)) {
    if (/\b(?:GDS\s+)?Transport\b/i.test(match[1])) issues.push('Forbidden font Transport / GDS Transport');
  }
  for (const [, , family] of content.matchAll(/\bfont-family\s*=\s*(["'])(.*?)\1/gi)) {
    if (/\b(?:GDS\s+)?Transport\b/i.test(family)) issues.push('Forbidden font Transport / GDS Transport');
  }
  if (/\bgovuk-logo(?:[\w-]*)?\b|\bgovuk-header__logotype\b/i.test(content)) issues.push('Forbidden GOV.UK logo markup or class');
  for (const [svg] of content.matchAll(/<svg\b[^>]*(?:\/>|>[\s\S]*?<\/svg>)/gi)) {
    const branded = [...svg.matchAll(/<[^>]+>/g)].some(([tag]) => {
      const attrs = attributes(tag);
      return ['class', 'id', 'href', 'xlink:href', 'aria-label'].some(key => /\bcrown\b|govuk-(?:crown|logotype)|GOV\.UK/i.test(attrs[key] ?? ''));
    });
    const paths = [...svg.matchAll(/\bd\s*=\s*["']([^"']+)["']/gi)].map(([, path]) => normalizePath(path));
    if (branded || /<title\b[^>]*>\s*(?:[^<]*\bcrown\b|GOV\.UK)\s*<\/title>/i.test(svg) || paths.some(path => crownPaths.includes(path))) issues.push('Forbidden crown SVG / GOV.UK logotype');
  }
  if (html) {
    const head = content.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? '';
    const identity = [['title', text(head.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '')]];
    for (const [tag] of head.matchAll(/<meta\b[^>]*>/gi)) {
      const attrs = attributes(tag);
      if (attrs.name?.toLowerCase() === 'description' || attrs.property?.toLowerCase() === 'og:description') identity.push(['meta description', attrs.content ?? '']);
    }
    for (const match of content.matchAll(/<(a|span|div|h[1-6])\b[^>]*>/gi)) {
      const values = attributes(match[0]);
      if (/(?:^|\s)(?:site-header__name|wordmark|site-wordmark)(?:\s|$)/i.test(values.class ?? '') || Object.hasOwn(values, 'data-wordmark')) {
        const rest = content.slice(match.index + match[0].length);
        identity.push(['wordmark', text(rest.slice(0, rest.search(new RegExp(`</${match[1]}>`, 'i'))))]);
      }
    }
    for (const [where, value] of identity) {
      if (/\b(?:official|government|gov)\b/i.test(value)) issues.push(`Forbidden official identity in ${where}: ${value}`);
    }
    const visible = text(content.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? content);
    const template = independence === undefined ? DEFAULT_INDEPENDENCE : independence;
    const issue = independenceIssue(visible, template);
    if (issue) issues.push(issue);
  }
  return [...new Set(issues)];
}

export async function checkLegal(directories, options = {}) {
  const template = 'language' in options ? await independenceTemplate(options.language) : undefined;
  const issues = [];
  let pages = 0, files = 0;
  for (const directory of directories) {
    let localPages = 0;
    async function visit(path) {
      for (const entry of await readdir(path, { withFileTypes: true })) {
        const file = join(path, entry.name);
        if (entry.isDirectory()) await visit(file);
        else if (['.html', '.css', '.svg'].includes(extname(file).toLowerCase())) {
          const html = extname(file).toLowerCase() === '.html';
          files++;
          if (html) { pages++; localPages++; }
          for (const issue of inspectSource(await readFile(file, 'utf8'), html, template)) issues.push(`${file}: ${issue}`);
        }
      }
    }
    await visit(directory);
    if (!localPages) issues.push(`${directory}: no built HTML pages to check`);
  }
  return { pages, files, issues };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const directories = process.argv.slice(2);
    const result = await checkLegal(directories.length ? directories : [fileURLToPath(new URL('stand/dist/civic-uk/', engine))]);
    if (result.issues.length) { console.error(result.issues.join('\n')); process.exitCode = 1; }
    else console.log(`Legal boundary passed: ${result.pages} pages, ${result.files} HTML/CSS/SVG files`);
  } catch (error) { console.error(`Legal check failed: ${error.message}`); process.exitCode = 1; }
}
