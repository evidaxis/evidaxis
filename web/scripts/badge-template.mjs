import { createHash } from 'node:crypto';

// All published dated SVGs reduce to two byte patterns. The route prints RISING
// only when the measurement gate publishes the raw flag (measurementStateFor),
// so a raw `rising` system can still show the weekly template, never the reverse.
export const BADGE_TEMPLATES = Object.freeze({
  weekly: 'b26b600ece8475214af4973ddf1699a7d747ad6403df2c75cb639c1b9522d439',
  rising: '7237607b3450ca0f715ac3e52224fe071b8b4ff4526632f56b4de4cfbce0f2d5',
});
export const acceptedTemplates = rising => rising === true
  ? [BADGE_TEMPLATES.weekly, BADGE_TEMPLATES.rising] : [BADGE_TEMPLATES.weekly];

export const sha256 = value => createHash('sha256').update(value).digest('hex');
const escapeXml = name => name.replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
export function replaceName(svg, from, to) {
  return svg.replace(`, ${from}">`, () => `, ${to}">`)
    .replace(`>${escapeXml(from)}</text>`, () => `>${escapeXml(to)}</text>`);
}
// Substitute only exact expected values, including both occurrences of the projected name.
export function templateHash(svg, name, momentum, period) {
  const score = momentum == null ? '-' : momentum.toFixed(1);
  if (!svg.includes(`, ${name}">`) || !svg.includes(`>${escapeXml(name)}</text>`)
      || !svg.includes(`>${score}</text>`) || !svg.includes(` · ${period}</text>`)) return null;
  return sha256(replaceName(svg, name, '{name}')
    .replace(`>${score}</text>`, '>{score}</text>')
    .replace(` · ${period}</text>`, ' · {period}</text>'));
}
