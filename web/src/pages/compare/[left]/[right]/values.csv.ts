import type { APIRoute } from 'astro';
import { comparisonPairs, type ComparisonPair } from '../../../../lib/compare-pairs';

export function getStaticPaths() {
  return comparisonPairs.map(pair => ({ params: { left: pair.ids[0], right: pair.ids[1] }, props: { pair } }));
}
export const GET: APIRoute = ({ props }) => new Response((props as { pair: ComparisonPair }).pair.csv, {
  headers: { 'Content-Type': 'text/csv; charset=utf-8' },
});
