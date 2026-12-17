export function heading(data, block) {
  const level = data.level ?? 2;
  if (![1, 2, 3, 4, 5, 6].includes(level)) throw new Error(`${block}: invalid heading level`);
  return `h${level}`;
}
export function status(item) {
  if (!item || !['yes', 'no', 'partial'].includes(item.status) || typeof item.label !== 'string' || !item.label.trim()) throw new Error('commerce: status needs yes, no or partial and a label');
  return { yes: '✓', no: '✗', partial: '!' }[item.status];
}
export function pair(item) {
  if (typeof item.illustrative !== 'boolean' || !Array.isArray(item.images) || item.images.length !== 2) throw new Error('problem_pairs: pair needs two images and a boolean illustrative');
}
