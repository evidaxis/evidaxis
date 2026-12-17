import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import coreTokens from './core.tokens.json' with { type: 'json' };
const root = new URL('../', import.meta.url);
export const tokens = coreTokens;
export function flattenTokens(document) {
  const leaves = new Map();
  function visit(group, path = [], type) {
    for (const [key, value] of Object.entries(group)) {
      if (key.startsWith('$')) continue;
      const name = [...path, key];
      if ('$value' in value) leaves.set(name.join('.'), { ...value, $type: value.$type ?? group.$type ?? type });
      else visit(value, name, group.$type ?? type);
    }
  }
  visit(document);
  return leaves;
}
export function mergeTokens(base, overrides) {
  const result = structuredClone(base);
  for (const [key, value] of Object.entries(overrides)) {
    result[key] = value && typeof value === 'object' && !Array.isArray(value) && !('$value' in value)
      ? mergeTokens(result[key] ?? {}, value) : structuredClone(value);
  }
  return result;
}
export function resolveToken(leaves, name, seen = new Set()) {
  if (seen.has(name)) throw new Error(`Circular token: ${name}`);
  const token = leaves.get(name);
  if (!token) throw new Error(`Unknown token: ${name}`);
  const value = token.$value;
  if (typeof value === 'string' && /^\{.+\}$/.test(value)) return resolveToken(leaves, value.slice(1, -1), new Set([...seen, name]));
  return value;
}
function color(value) {
  if (value.hex && (value.alpha ?? 1) === 1) return value.hex;
  return `rgb(${value.components.map(n => Math.round(n * 255)).join(' ')} / ${value.alpha ?? 1})`;
}
const dimension = value => `${value.value}${value.unit}`;
function serialize(name, token, leaves) {
  if (token.$extensions?.['org.design-engine.css']) return token.$extensions['org.design-engine.css'];
  const value = token.$value;
  if (typeof value === 'string' && /^\{.+\}$/.test(value)) {
    resolveToken(leaves, name); // Validate the reference, retaining the live CSS alias.
    return `var(--${value.slice(1, -1).replaceAll('.', '-')})`;
  }
  switch (token.$type) {
    case 'color': return color(value);
    case 'fontFamily': return (Array.isArray(value) ? value : [value]).map(f => f.includes(' ') ? JSON.stringify(f) : f).join(', ');
    case 'dimension': case 'duration': return dimension(value);
    case 'cubicBezier': return `cubic-bezier(${value.join(', ')})`;
    case 'shadow': return [value.offsetX, value.offsetY, value.blur, value.spread].map(dimension).join(' ') + ' ' + color(value.color);
    case 'number': return String(value);
    default: throw new Error(`Unsupported token type: ${token.$type} (${name})`);
  }
}
export function tokenCss(document, layer = 'tokens', overrides = document) {
  const leaves = flattenTokens(document);
  return `@layer ${layer} {\n  :root {\n` + [...flattenTokens(overrides)].map(([name]) => `    --${name.replaceAll('.', '-')}: ${serialize(name, leaves.get(name), leaves)};`).join('\n') + '\n  }\n}\n';
}
const leaves = flattenTokens(tokens);
export const resolve = name => resolveToken(leaves, name);
export const css = tokenCss(tokens);
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await mkdir(new URL('dist/', root), { recursive: true });
  await writeFile(new URL('dist/core-tokens.css', root), css);
  // Sass needs concrete colours for its contrast and shading functions.
  await writeFile(new URL('scss/_tokens.scss', root), [...leaves].filter(([, t]) => t.$type === 'color').map(([name]) => `$${name.replaceAll('.', '-')}: ${color(resolve(name))};`).join('\n') + '\n');
  console.log(`Built ${leaves.size} core tokens`);
}
