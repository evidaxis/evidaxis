import { ownerTypes, publicPackageLabel, type DepsSignal, type Entity, type Snapshot } from './data';
import { registryClassification, userHandleIndex, type OwnerTypes } from './person_free';
import { dependencyHandleHits, depsPackageUrl, ownerComponentHits, personalOwners } from './personFree.mjs';
import { axis3OwnPackages, axis3ReadingDefinition } from './methodology';
import recordedPackageMasks from '../data/archive-package-masks.json';

/** Describe the two captured quantities without substituting or recomputing either. */
export function dependentReadings(entity: Entity, snapshot: Snapshot, daily: DepsSignal | null, index = userHandleIndex(ownerTypes),
  packageMasks: Record<string, string[]> = recordedPackageMasks, registry: OwnerTypes = ownerTypes) {
  const axis = entity.axes.deps_direct_dependents_momentum;
  const ownPackages = axis3OwnPackages(snapshot.methodology_version);
  const verification = ownPackages
    ? 'Package linkage is not uniformly verified: packages with no repository metadata (no_link) are unverified and remain admitted.'
    : '';
  const packageLabel = daily ? publicPackageLabel(entity, daily.system, daily.package) : null;
  const url = daily ? depsPackageUrl(daily.system, daily.package) : '';
  // A package hidden in a release stays hidden there after its owner becomes
  // public again (web/scripts/archive-name-masks.mjs records the coordinates).
  // Check components separately too: joining them hides exact short handles.
  // A package that repeats the repository's own personal owner is hidden whatever
  // the login's length; the general splitter only knows distinctive logins.
  const owners = personalOwners(entity.github_repo, registry.repos, registryClassification(registry));
  const hidden = daily && (packageMasks[snapshot.snapshot_id]?.includes(entity.entity_id) || packageLabel === 'package not shown'
    || [daily.system, daily.package, url].some(value => dependencyHandleHits(value, index).length)
    || [daily.system, daily.package].some(value => ownerComponentHits(value, owners).length));
  return {
    weekly: {
      label: 'Weekly direct dependents', value: axis?.status === 'out_of_panel' ? null : axis?.latest ?? null,
      date: axis?.as_of_partition ?? null, source: `https://evidaxis.org/snapshots/${snapshot.snapshot_date}/snapshot.json`,
      role: 'weekly_axis_input', scoring_status: axis?.status ?? 'not_measured',
      package_scope: ownPackages ? 'admitted_own_package_union' : 'frozen_m3_package_union',
      verification: ownPackages ? 'may_include_unverified' : 'verified_at_selection',
      definition: axis3ReadingDefinition(snapshot.methodology_version) + (verification ? ` ${verification}` : ''),
    },
    daily: {
      label: 'Daily package dependents (unscored)', value: daily?.value ?? null,
      date: daily?.captured_at?.slice(0, 10) ?? null, period: daily?.period ?? null,
      captured_at: daily?.captured_at ?? null,
      source: hidden ? '' : url,
      role: 'unscored_context', package_scope: hidden ? 'package not shown' : packageLabel, verification: daily ? 'identity_verified_pin' : 'not_measured',
      definition: 'deps.dev REST count for one identity-verified pinned package, captured daily and never scored. Its package scope differs from the weekly package union; neither value replaces the other.',
    },
  };
}
