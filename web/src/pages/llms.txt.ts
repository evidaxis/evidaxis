import type { APIRoute } from 'astro';
import { indexText } from '../lib/llms_txt';

export const GET: APIRoute = () => {
  return new Response(indexText(), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
