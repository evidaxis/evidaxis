import { dependencyHandleHits, decimalEntitiesDecoded, lenientDecoded, ownerComponentHits } from '../src/lib/personFree.mjs';

export function parseCSV(body) {
  const rows = []; let row = [], field = '', quoted = false;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === '"' && quoted && body[i + 1] === '"') { field += '"'; i++; }
    else if (c === '"') quoted = !quoted;
    else if (c === ',' && !quoted) { row.push(field); field = ''; }
    else if ((c === '\n' || c === '\r') && !quoted) {
      if (c === '\r' && body[i + 1] === '\n') i++;
      row.push(field); if (row.some(Boolean)) rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

// Only package columns and dependency sources have dependency token boundaries.
// `ownersFor(entity_id)` names the row's own personal owners: a package that
// repeats one is private whatever the login's length.
export function dependencyCSVHits([head, ...rows], index, ownersFor = () => []) {
  const hits = new Set();
  let owners = [];
  // Own owners are compared only with package values, never with a whole source
  // URL: a numeric login would otherwise match the date in a snapshot address.
  const scan = (value, own = false) => {
    for (const hit of dependencyHandleHits(value, index)) hits.add(hit);
    if (own) for (const hit of ownerComponentHits(value, owners)) hits.add(hit);
  };
  const metric = head?.indexOf('metric');
  const entity = head?.indexOf('entity_id') ?? -1;
  head?.forEach((key, column) => {
    const scope = /^(?:daily_|weekly_)?package_scope$/.test(key);
    if (!scope && !['source', 'daily_dependents_source', 'weekly_dependents_source'].includes(key)) return;
    for (const row of rows) {
      if (!row[column]) continue;
      owners = entity >= 0 ? ownersFor(row[entity]) : [];
      const value = row[column];
      const decoded = lenientDecoded(decimalEntitiesDecoded(value));
      if (key === 'source' && !['daily', 'dependents', 'dependents_series'].includes(row[metric])
          && !/deps\.dev\//i.test(decoded)) continue;
      scan(value, scope);
      // An exact short system or package is still private inside a composite field.
      const parts = scope ? /^([^/]+)\/(.+)$/.exec(decoded)
        : /\/systems\/([^/]+)\/packages\/(.+)$/i.exec(decoded);
      if (parts) { scan(parts[1], true); scan(parts[2], true); }
    }
  });
  return [...hits];
}
