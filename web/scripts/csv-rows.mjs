export function csvRows(body) {
  const rows = []; let row = [], field = '', quoted = false, closed = false;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (body[i + 1] === '"') { field += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === ',' || c === '\n' || c === '\r') {
      row.push(field); field = ''; closed = false;
      if (c === ',') continue;
      if (c === '\r' && body[i + 1] === '\n') i++;
      rows.push(row); row = [];
    } else if (closed) return [];
    else if (c === '"') {
      if (field) return [];
      quoted = true;
    } else field += c;
  }
  if (field || closed || row.length) { row.push(field); rows.push(row); }
  const [head, ...data] = rows;
  if (!head?.length || !head.includes('metric') && !head.includes('snapshot_date') || !data.length) return [];
  // A repeated heading would hide the first measurement. A truncated row
  // must not turn a missing column into a valid empty reading.
  if (quoted || new Set(head).size !== head.length || data.some(values => values.length !== head.length || !values.some(Boolean))) return [];
  return data.map(values => Object.fromEntries(head.map((key, i) => [key, values[i]])));
}
