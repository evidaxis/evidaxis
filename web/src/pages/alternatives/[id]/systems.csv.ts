import type { APIRoute } from 'astro';
import { alternativesPages, type AlternativesPageModel } from '../../../lib/alternatives-pages';

export function getStaticPaths() {
  return alternativesPages.map(page => ({ params: { id: page.id }, props: { page } }));
}
export const GET: APIRoute = ({ props }) => new Response((props as { page: AlternativesPageModel }).page.csv, {
  headers: { 'Content-Type': 'text/csv; charset=utf-8' },
});
