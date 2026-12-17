// Visitor-facing labels for internal codes. Status codes map only on an exact match;
// inside sentences only snake_case codes are replaced, so ordinary words stay intact.
export const STATUS_LABELS: Record<string, string> = {
  below_floor: 'Not enough dependent data yet',
  out_of_panel: 'Outside the dependents panel',
  no_data: 'No dependent data yet',
  scored: 'Measured',
  held: 'Measurement on hold',
  stale: 'Outside the freshness window',
};
// Codes a visitor must never see in card text.
export const HIDDEN_CODES = ['below_floor', 'out_of_panel', 'no_data', 'commit_activity', '(no_link)'];
const INLINE: [RegExp, string][] = [
  [/\bcommit_activity\b/g, 'commit activity'],
  [/packages with no repository metadata \(no_link\)/g, 'packages without a repository link'],
  [/\(no_link\)/g, '(no repository link)'],
  [/\bbelow_floor\b/g, 'not enough data yet'],
  [/\bout_of_panel\b/g, 'outside the panel'],
];

export function publicLabel(text: string): string {
  if (Object.hasOwn(STATUS_LABELS, text)) return STATUS_LABELS[text];
  for (const [re, label] of INLINE) text = text.replace(re, label);
  return text;
}
