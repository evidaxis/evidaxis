import { shelves, shelfCsv } from '../../../lib/shelves-data';
export function getStaticPaths() { return shelves.topics.map(shelf => ({ params: { topic: shelf.id }, props: { shelf } })); }
export const GET = ({ props }: any) => new Response(shelfCsv(props.shelf.systems), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
