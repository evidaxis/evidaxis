import { releaseDate } from './presentation.mjs';

// External SVGs keep the HTML small; the inline path preserves the same tables.
export const CHARTS_INLINE = false;
export const TEMPLATE_VERSION = 'b1';
// New presentation. The date is part of the key so 2026-07-03 and 2026-07-04 do not share a release.
export const PRESENTATION_VERSION = 'b2';

export function legacyReleaseId(snapshotId: string): string {
  return `${snapshotId}-${TEMPLATE_VERSION}`;
}

export function presentationReleaseId(snapshotDate: string, snapshotId: string, entityId?: string): string {
  return `${releaseDate(entityId, snapshotDate)}-${snapshotId}-${PRESENTATION_VERSION}`;
}

// Date, system, presentation version. snapshot_id stays so two ids on one date stay distinct.
export function modelCacheKey(entityId: string, snapshotDate: string, snapshotId: string, version = TEMPLATE_VERSION): string {
  return `${snapshotDate}:${entityId}:${version}:${snapshotId}`;
}
