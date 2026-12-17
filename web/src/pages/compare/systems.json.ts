import type { APIRoute } from 'astro';
import { SNAP_DATE } from '../../lib/data';
import { toolSystems } from '../../lib/compare-tool';

// Compact readings for the /compare/ tool, fetched on demand. A row is
// [id, name, commits, citations, dependents, dependents partition, stars, snapshot date];
// the snapshot date is left out when it equals `date`, the latest snapshot.
export const GET: APIRoute = () => new Response(JSON.stringify({
  date: SNAP_DATE,
  fields: ['id', 'name', 'commits', 'citations', 'dependents', 'dependents_partition', 'stars', 'snapshot_date'],
  systems: toolSystems().map(({ id, name, readings: [c, o, d, s] }) => {
    const row = [id, name, c.value, o.value, d.value, d.date, s.value];
    return c.date === SNAP_DATE ? row : [...row, c.date];
  }),
}), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
