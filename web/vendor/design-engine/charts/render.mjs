import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { compile } from 'vega-lite';
import { parse, View } from 'vega';
import { loadTheme } from './theme.mjs';
import { pointScale } from './point-scale.mjs';

export const WIDTHS = [358, 680];
const escape = value => String(value).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
})[c]);

// payload.datasets supplies every named dataset declared by the template.
export function prepareSpec(template, payload, width, config = loadTheme()) {
  if (!WIDTHS.includes(width)) throw new Error('Chart width must be 358 or 680');
  if (!payload.title || !payload.description) throw new Error('Chart title and description are required');
  const spec = structuredClone(template);
  const required = new Set();
  function visit(value) {
    if (!value || typeof value !== 'object') return;
    if (value.data?.name) required.add(value.data.name);
    for (const child of Object.values(value)) visit(child);
  }
  visit(spec);
  for (const name of required) {
    if (!Array.isArray(payload.datasets?.[name]) || !payload.datasets[name].length) {
      throw new Error(`Missing nonempty dataset: ${name}`);
    }
  }
  spec.datasets = structuredClone(payload.datasets);
  spec.config = structuredClone(config);
  // A semantic two-role scale must not depend on a multi-category palette.
  function semanticColours(value) {
    if (!value || typeof value !== 'object') return;
    const colour = value.encoding?.color;
    if (colour?.scale?.domain?.join(',') === 'focus,peer') colour.scale.range = [config.mark.color, config.style.peer.fill];
    for (const child of Object.values(value)) semanticColours(child);
  }
  semanticColours(spec);
  if (spec.usermeta?.pointScale) {
    for (const channel of ['x', 'y']) {
      const encodings = [];
      function axes(value, dataset = spec.data?.name) {
        if (!value || typeof value !== 'object') return;
        dataset = value.data?.name ?? dataset;
        for (const key of [channel, channel + '2']) {
          const encoding = value.encoding?.[key];
          if (encoding?.field && (encoding.type === 'quantitative' || key.endsWith('2'))) encodings.push({ encoding, dataset });
        }
        for (const [key, child] of Object.entries(value)) if (!['datasets', 'encoding'].includes(key)) axes(child, dataset);
      }
      axes(spec);
      if (!encodings.length) continue;
      const scale = pointScale(encodings.flatMap(({ encoding, dataset }) => payload.datasets[dataset].map(row => row[encoding.field])));
      for (const { encoding } of encodings) {
        if (encoding.type !== 'quantitative') continue;
        encoding.scale = { ...encoding.scale, zero: false, nice: false, domain: scale.domain };
        if (encoding.axis !== null) encoding.axis = { ...encoding.axis, values: scale.ticks };
      }
    }
  }
  spec.width = width;
  spec.autosize = { type: 'fit-x', contains: 'padding', resize: false };
  spec.padding = { left: 8, right: 48, top: 26, bottom: 8 };
  spec.description = payload.description;
  // Fixed row spacing instead of shrinking labels when the entity count changes.
  if (spec.usermeta?.rowHeight) {
    const count = new Set(payload.datasets.table.map(row => row[spec.usermeta.rowField ?? 'label'])).size;
    spec.height = Math.max(1, count) * spec.usermeta.rowHeight;
  }
  if (spec.usermeta?.ranking) {
    const small = width === 358;
    spec.padding.left = small ? 8 : 170;
    spec.padding.right = 84;
    if (small) spec.height = new Set(payload.datasets.table.map(row => row.label)).size * 54;
    const [, , median, point, values, names] = spec.layer;
    median.mark.color = config.rule.color;
    if (small) {
      names.mark.align = 'left';
      names.mark.dy = -14;
      names.encoding.x.value = 0;
      point.mark.dy = 8;
      values.mark.dy = 8;
    }
  }
  return spec;
}

export function accessibleSvg(svg, payload) {
  // Renderers can insert their own metadata; use one explicit accessible pair.
  svg = svg.replace(/<(title|desc)\b[^>]*>[\s\S]*?<\/\1>/g, '');
  return svg.replace(/<svg\b([^>]*)>/, (_, attrs) =>
    `<svg${attrs} role="img" aria-labelledby="chart-title chart-desc">` +
    `<title id="chart-title">${escape(payload.title)}</title>` +
    `<desc id="chart-desc">${escape(payload.description)}</desc>` +
    '<style>text{font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1}</style>');
}

// Inline copies keep every ID and reference unique and use the page's live tokens.
// Only SVG produced by this build renderer is accepted by the components.
export function inlineSvg(svg, prefix, config = loadTheme()) {
  if (!/^[A-Za-z][\w-]*$/.test(prefix)) throw new Error('Invalid inline SVG prefix');
  const ids = new Map([...svg.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => [id, `${prefix}-${id}`]));
  const colours = new Map([
    [config.background, '--color-bg'], [config.axis.labelColor, '--color-text'],
    [config.axis.gridColor, '--color-surface'], [config.axis.domainColor, '--color-line'],
    [config.mark.color, '--color-accent'], [config.style.peer.fill, '--color-chart-peer'],
    [config.rule.color, '--color-reference']
  ]);
  return svg.replace(/\bid="([^"]+)"/g, (_, id) => `id="${ids.get(id)}"`)
    .replace(/\b(aria-labelledby|aria-describedby)="([^"]+)"/g, (_, attr, references) => `${attr}="${references.split(' ').map(id => ids.get(id) ?? id).join(' ')}"`)
    .replace(/url\(#([^)]+)\)/g, (_, id) => `url(#${ids.get(id) ?? id})`)
    .replace(/\b(href|xlink:href)="#([^"]+)"/g, (_, attr, id) => `${attr}="#${ids.get(id) ?? id}"`)
    .replace(/\b(fill|stroke)="([^"]+)"/g, (_, attr, colour) => `${attr}="${colours.has(colour) ? `var(${colours.get(colour)}, ${colour})` : colour}"`)
    .replace(/(<text\b[^>]*?)\sfont-family="([^"]+)"/g, (_, start, family) => {
      const font = family.replaceAll('&quot;', '"');
      const token = font === config.title.font && font !== config.font ? '--font-heading' : '--font-body';
      return `${start} style="font-family:var(${token})"`;
    })
    .replace('<style>text{font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1}</style>', '');
}

export async function renderSvg(template, payload, width, config = loadTheme()) {
  const warnings = [];
  const spec = prepareSpec(template, payload, width, config);
  const { spec: vegaSpec } = compile(spec, { logger: {
    warn: (...args) => warnings.push(args.join(' ')), info() {}, debug() {},
    error: (...args) => { throw new Error(args.join(' ')); }
  } });
  if (warnings.length) throw new Error(warnings.join('\n'));
  const view = new View(parse(vegaSpec), { renderer: 'none' });
  try {
    await view.runAsync();
    const svg = accessibleSvg(await view.toSVG(), payload);
    if (Buffer.byteLength(svg, 'utf8') > 30_000) throw new Error('SVG exceeds 30 KB; reduce the chart or use the HTML table');
    return svg;
  } finally { view.finalize(); }
}

export async function renderPair(template, payload, prefix, config = loadTheme()) {
  await mkdir(dirname(prefix), { recursive: true });
  const files = [];
  for (const width of WIDTHS) {
    const path = `${prefix}-${width}.svg`;
    await writeFile(path, await renderSvg(template, payload, width, config));
    files.push(path);
  }
  return files;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [specPath, dataPath, prefix] = process.argv.slice(2);
  if (!prefix) throw new Error('Usage: node render.mjs spec.vl.json data.json output-prefix');
  await renderPair(JSON.parse(await readFile(specPath, 'utf8')),
    JSON.parse(await readFile(dataPath, 'utf8')), prefix);
}
