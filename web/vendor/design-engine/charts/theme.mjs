import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { interpolateColors } from 'vega';

const defaultPath = new URL('./default-tokens.json', import.meta.url);
export const corePath = fileURLToPath(new URL('../tokens/core.tokens.json', import.meta.url));

// Resolve DTCG aliases before using semantic roles. Partial core files keep defaults.
function tokens(document) {
  const flat = {};
  function visit(value, path = '') {
    if (value && typeof value === 'object' && '$value' in value) flat[path] = value.$value;
    else if (value && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) {
        if (!key.startsWith('$')) visit(child, path ? `${path}.${key}` : key);
      }
    }
  }
  visit(document);
  function get(path, seen = new Set()) {
    if (seen.has(path)) throw new Error(`Circular token alias: ${path}`);
    const value = flat[path];
    if (typeof value === 'string' && /^\{[^}]+\}$/.test(value)) {
      return get(value.slice(1, -1), new Set([...seen, path]));
    }
    // DTCG 2025 colour objects, as well as hex strings.
    if (value?.colorSpace === 'srgb') {
      const rgb = value.components.map(c => Math.round(c * 255));
      return (value.alpha ?? 1) === 1
        ? `#${rgb.map(c => c.toString(16).padStart(2, '0')).join('')}`
        : `rgba(${rgb.join(',')},${value.alpha})`;
    }
    return value;
  }
  return get;
}

export function loadTheme(path = corePath) {
  const defaults = tokens(JSON.parse(readFileSync(defaultPath, 'utf8')));
  const core = typeof path === 'object' ? tokens(path) : existsSync(path) ? tokens(JSON.parse(readFileSync(path, 'utf8'))) : () => undefined;
  const role = (name, paths) => paths.map(path => core(path)).find(v => v !== undefined) ?? defaults(name);
  const text = role('color.text', ['color.text.primary', 'color.text', 'color.ink']);
  const muted = role('color.muted', ['color.chart.peer', 'color.text.secondary', 'color.muted']);
  const accent = role('color.accent', ['color.chart.focus', 'color.accent', 'color.accent.primary']);
  const reference = role('color.reference', ['color.chart.reference', 'color.reference', 'color.warning']);
  const border = role('color.border', ['color.line', 'color.border.default', 'color.border']);
  const surface = role('color.surface', ['color.bg', 'color.surface.page', 'color.background']);
  const subtle = role('color.subtle', ['color.chart.band', 'color.surface.subtle', 'color.surface', 'color.subtle']);
  const family = role('font.body', ['font.family.body', 'font.body', 'typography.fontFamily.body']);
  const generic = ['system-ui', '-apple-system', 'Segoe UI', 'Arial', 'sans-serif'];
  const fontString = (family, fallback = generic) => {
    const families = (Array.isArray(family) ? family : family.split(',')).map(name => name.trim().replace(/^['"]|['"]$/g, ''));
    return [...families.filter(name => !fallback.includes(name)), ...fallback]
      .map(name => name.includes(' ') ? JSON.stringify(name) : name).join(', ');
  };
  const font = fontString(family);
  const heading = fontString(role('font.heading', ['font.heading']) ?? family);
  const shade = interpolateColors([subtle, accent]);
  const categorical = Array.from({ length: 8 }, (_, i) => core(`color.chart.category.${i + 1}`));
  const sequential = Array.from({ length: 5 }, (_, i) => core(`color.chart.sequential.${i + 1}`));
  return {
    background: surface, font,
    style: { peer: { fill: muted } },
    view: { stroke: null },
    axis: {
      labelFont: font, titleFont: font, labelFontSize: 12, titleFontSize: 12,
      labelColor: text, titleColor: text, labelPadding: 7, titlePadding: 12,
      domainColor: border, tickColor: border, gridColor: subtle,
      gridOpacity: 1, labelLimit: 185, titleFontWeight: 'normal', tickCount: 4
    },
    axisY: {
      domain: false, ticks: false, grid: false, labelLineHeight: 14,
      labelExpr: "isString(datum.label) && length(datum.label) > 16 && indexof(datum.label, ' ') >= 0 ? [join(slice(split(datum.label, ' '), 0, length(split(datum.label, ' ')) - 1), ' '), split(datum.label, ' ')[length(split(datum.label, ' ')) - 1]] : datum.label"
    },
    axisX: { labelFont: font },
    legend: { labelFont: font, titleFont: font, labelColor: text, labelFontSize: 12 },
    title: { font: heading, color: text, fontSize: 16, anchor: 'start' },
    text: { font, fontSize: 12, color: text },
    mark: { color: accent },
    // Neutral peer fills stay light; a dark edge keeps the marks legible on the page.
    bar: { color: accent, stroke: reference, strokeWidth: 1 },
    point: { color: accent, filled: true, size: 65, opacity: 1, stroke: reference, strokeWidth: 1 },
    line: { color: accent, strokeWidth: 2 },
    rule: { color: reference, strokeWidth: 1 },
    tick: { color: reference },
    area: { color: subtle, opacity: 1 },
    geoshape: { fill: subtle, stroke: surface },
    range: {
      category: categorical.every(Boolean) ? categorical : [accent, muted, reference,
        role('color.plot-3', ['color.plot-3']), role('color.plot-4', ['color.plot-4'])],
      // Discrete, colourblind-safe classes; never a continuous gradient.
      heatmap: sequential.every(Boolean) ? sequential : [0, 0.25, 0.5, 0.75, 1].map(shade)
    }
  };
}

export const theme = loadTheme();
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL('./theme.json', import.meta.url), `${JSON.stringify(theme, null, 2)}\n`);
}
