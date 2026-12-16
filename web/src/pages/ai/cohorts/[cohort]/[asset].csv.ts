import type { APIRoute } from 'astro';
import { assetReleases, cardBFor } from '../../../../lib/cardB/context';
import { cohortCSV } from '../../../../lib/cardB/exports';

export function getStaticPaths() {
  const unique = new Map();
  for (const asset of assetReleases()) unique.set(`${asset.record.entity.sub_niche}:${asset.release}`, asset);
  return [...unique.values()].map(({ record, version, release }) => ({
    params: { cohort: record.entity.sub_niche, asset: `values-${release}` }, props: { record, version },
  }));
}
export const GET: APIRoute = ({ props }) => new Response(cohortCSV(cardBFor(props.record, props.version)),
  { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
