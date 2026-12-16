import type { APIRoute } from 'astro';
import { fullCatalogText } from '../lib/llms_txt';

export const GET: APIRoute = () => {
  return new Response(fullCatalogText(), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
