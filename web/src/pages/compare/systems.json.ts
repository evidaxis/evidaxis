import type { APIRoute } from 'astro';
import { SNAP_DATE, snapshot } from '../../lib/data';
import { captureDate } from '../../lib/compare';
import { toolSystems } from '../../lib/compare-tool';

// Compact readings for the /compare/ tool, fetched on demand. A row is
// [id, name, commits, citations, dependents, dependents partition, stars, snapshot label, capture day];
// the last two are left out when they equal `date` and `captured` of the latest snapshot.
// Commits, citations and stars are dated by the capture day, dependents by their partition.
const captured = captureDate(snapshot);
export const GET: APIRoute = () => new Response(JSON.stringify({
  date: SNAP_DATE, captured,
  fields: ['id', 'name', 'commits', 'citations', 'dependents', 'dependents_partition', 'stars', 'snapshot_date', 'captured_date'],
  systems: toolSystems().map(({ id, name, snapshot: label, readings: [c, o, d, s] }) => {
    const row = [id, name, c.value, o.value, d.value, d.date, s.value];
    return label === SNAP_DATE && c.date === captured ? row : [...row, label, c.date];
  }),
}), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
