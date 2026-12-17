import type { APIRoute } from 'astro';
import { LAB_CSS, LAB_CSS_FILE } from '../../lib/lab-stylesheet';

// One immutable file per content hash (see vercel.json); the name changes when the CSS does.
export function getStaticPaths() {
  return [{ params: { file: LAB_CSS_FILE } }];
}

export const GET: APIRoute = () => new Response(LAB_CSS, { headers: { 'Content-Type': 'text/css; charset=utf-8' } });
