// A system may be absent on one of the dates. Resolve collisions archive-wide.
export function ambiguousSnapshotIds(snapshots) {
  const dates = new Map();
  for (const { snapshot_id, snapshot_date } of snapshots) {
    const list = dates.get(snapshot_id) ?? [];
    if (!list.includes(snapshot_date)) list.push(snapshot_date);
    dates.set(snapshot_id, list);
  }
  return new Map([...dates].filter(([, list]) => list.length > 1).map(([id, list]) => [id, list.sort()]));
}
