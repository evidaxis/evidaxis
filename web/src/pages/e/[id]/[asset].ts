import type { APIRoute } from 'astro';
import { assetReleases, bRecords, cardBFor } from '../../../lib/cardB/context';
import { valuesCSV, historyCSV, systemFeed, systemAtom } from '../../../lib/cardB/exports';

export function getStaticPaths() {
  return [
    ...assetReleases().flatMap(({ record, version, release }) => ['values', 'history'].map(kind => ({
      params: { id: record.entity.entity_id, asset: `${kind}-${release}.csv` }, props: { record, version, kind },
    }))),
    ...bRecords.flatMap(record => ['atom', 'json'].map(kind => ({ params: { id: record.entity.entity_id, asset: `feed.${kind}` }, props: { record, kind } }))),
  ];
}
export const GET: APIRoute = ({ props }) => {
  const { record, kind, version } = props;
  const m = cardBFor(record, version);
  const content = kind === 'values' ? valuesCSV(m) : kind === 'history' ? historyCSV(m) : kind === 'atom' ? systemAtom(m) : JSON.stringify(systemFeed(m), null, 2);
  return new Response(content, { headers: {
    'Content-Type': kind === 'atom' ? 'application/atom+xml; charset=utf-8' : kind === 'json' ? 'application/feed+json; charset=utf-8' : 'text/csv; charset=utf-8',
    ...(kind === 'atom' || kind === 'json' ? { 'X-Robots-Tag': 'noindex' } : {}), // boldness-ok: feed headers explicitly required by the Card B contract.
  } });
};
