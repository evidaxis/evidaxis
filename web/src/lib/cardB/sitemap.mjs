import { isIndexable } from './policy.mjs';

// Sitemap entry of a card from its JSON twin, the record its HTML renders.
// Membership is the robots decision recomputed from the published evidence;
// lastmod is the twin's own (P8a release date for converted cards). A twin
// without that field, a protected shell, keeps its last measured date.
export function cardSitemapEntry(twin) {
  if (!isIndexable(twin)) return null;
  return { lastmod: twin.indexability?.lastmod ?? twin.last_seen_snapshot };
}
