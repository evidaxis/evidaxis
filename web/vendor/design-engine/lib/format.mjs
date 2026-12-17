import copy from './copy.json' with { type: 'json' };
export function t(language, key, values = {}) {
  if (!copy[language]) throw new Error(`Unsupported language: ${language}`);
  return copy[language][key].replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
}
export function number(value, language = 'en-GB') {
  if (!['en-GB', 'en-US'].includes(language)) throw new Error(`Unsupported language: ${language}`);
  return new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(Number(value));
}
export function human(value) {
  const text = String(value ?? '');
  if (/^No data: .*\btime_to_hearing\b/i.test(text)) return 'No data: the source does not give a time to hearing';
  if (/^No data: .*\b[a-z]+_[a-z_]+\b/i.test(text)) return 'No data: this information is not provided by the source';
  return text;
}
export function display(value, language = 'en-GB', label = '') {
  if (value == null || value === '') return t(language, 'unverified');
  const text = human(value);
  if (/^-?\d+(\.\d+)?$/.test(text)) return /year|number|postcode|code/i.test(label) ? text : number(text, language);
  return text.replace(/([$£])(\d[\d,]*(?:\.\d{1,2})?)/g, (_, symbol, amount) => symbol + number(amount.replaceAll(',', ''), language))
    .replace(/(?<![\w.:-])\d{5,}(?![\w.:-])/g, amount => number(amount, language));  // a digit run inside an id (claude-sonnet-4-5-20250929) is not a number
}
export function metric(m, language, joinMultiplier = false) {
  const parts = metricParts(m, language);
  return parts.value + (parts.unit === '%' || joinMultiplier && parts.unit === 'x' ? '' : parts.unit ? ' ' : '') + parts.unit;
}
export function metricParts(m, language) {
  const prefix = m.approximate ? '≈ ' : '';
  const value = number(m.value, language);
  if (['$', '£', 'USD', 'GBP'].includes(m.unit)) return { value: prefix + (language === 'en-US' ? '$' : '£') + value, unit: '' };
  return { value: prefix + value, unit: m.unit ?? '' };
}
export function metricScope(item, provenance = {}, language = 'en-GB') {
  if (item.scope) return item.scope;
  return [periodLabel(item.period ?? provenance.period), item.base, provenance.counted,
    `${t(language, 'sample')}: ${display(item.n ?? provenance.n, language)}`].filter(Boolean).join(' · ');
}
export const periodLabel = value => String(value ?? '').replace(/^checked /i, 'local snapshot ');
export const sourceName = data => data.short_source ?? data.department ?? (/^DVSA\b/.test(data.source ?? '') ? 'DVSA' : data.source);
export function metricWarning(item) {
  const issues = [];
  if (!item.meaning) issues.push('add what this number means for the reader');
  else if (item.meaning.trim().split(/\s+/).length > 12) issues.push('meaning must be at most 12 words');
  if (!item.scope) issues.push('add the period and what was counted; data stamp used as fallback');
  return issues.length ? `${item.label}: ${issues.join('; ')}` : undefined;
}
export function peerWarning(data) {
  const chart = data.chart ?? data.plot;
  const points = chart?.points ?? [];
  if (chart?.reference == null || !points.length) return undefined;
  if (points.every(p => p.value < chart.reference) || points.every(p => p.value > chart.reference))
    return 'Selected models are all on one side of the class median. Show the full class distribution or choose peers on both sides.';
}
export function tableParts(data) {
  const rows = data.rows ?? [];
  const focus = rows.filter(row => data.focus_label && (row[0]?.text ?? row[0]) === data.focus_label);
  const ordered = [...focus, ...rows.filter(row => !focus.includes(row))];
  return { first: ordered.slice(0, 5), rest: ordered.slice(5) };
}
export const placeName = value => String(value).replaceAll('-', '\u2011');
export function captionText(value, title, fallback) {
  let text = String(value ?? '').trim();
  if (title && text.startsWith(`${title}.`)) text = text.slice(title.length + 1).trim();
  return text && text !== title ? text : fallback;
}
export function url(value) {
  const href = String(value ?? '');
  if (/^(https?:\/\/|\/(?!\/)|#|[\w.-]+(?:\/|\.(?:html|csv|png|jpe?g|webp|avif|gif|svg)))/.test(href) && !/[\u0000-\u0020]/.test(href)) return href;
  throw new Error(`Unsupported link: ${href}`);
}
export const isNumeric = value => typeof value === 'number' || typeof value === 'string' && /^-?\d+(\.\d+)?%?$/.test(value);
export function validateRaster(image) {
  if (!image.src || !image.alt || !Number.isInteger(image.width) || image.width <= 0 || !Number.isInteger(image.height) || image.height <= 0)
    throw new Error('graphic image needs src, alt and positive integer width/height');
  return '';
}
export function mobileLabel(header) {
  if (/expected/i.test(header)) return 'Expected';
  if (/per 100/i.test(header)) return 'Per 100';
  return header;
}
export function disclosure(value) {
  if (!['open', 'summary', 'link'].includes(value)) throw new Error(`Unknown disclosure: ${value}`);
  return value;
}
export function relatedGroups(data) {
  const seen = new Set();
  return (data.groups ?? []).map(group => ({ ...group, items: group.items.filter(item => {
    if (seen.has(item.href)) return false;
    seen.add(item.href); return true;
  }) })).filter(group => group.items.length);
}
