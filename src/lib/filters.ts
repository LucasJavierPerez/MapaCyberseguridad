import type { Arc, Cluster, FilterResult, FilterState, Incident, Tier } from '../types/incidents';
import { SECTOR_EN, VECTOR_EN } from './i18n';

export const ALL_TIERS: readonly Tier[] = [1, 2, 3, 4];

export const DEFAULT_FILTERS: FilterState = {
  tiers: ALL_TIERS,
  onlyCascades: false,
  collapseCascades: false,
  ciaFilter: 'all',
  searchQuery: '',
};

/** Lowercases and strips diacritics so "Córdoba" matches "cordoba". */
export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/** An incident is a cascade if it was triggered by a third party or belongs to a cluster. */
export function isCascade(incident: Incident): boolean {
  return incident.origin === 'cascade' || incident.clusterId !== null;
}

/** Every whitespace-separated term of the query must appear in the searchable text. */
export function matchesSearch(incident: Incident, query: string): boolean {
  const terms = normalizeText(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = normalizeText(
    [
      incident.org,
      incident.country,
      incident.location,
      incident.title,
      ...incident.sectors,
      ...incident.sectors.map((s) => SECTOR_EN[s] ?? ''),
      ...incident.vectors,
      ...incident.vectors.map((v) => VECTOR_EN[v] ?? ''),
    ].join(' | '),
  );
  return terms.every((term) => haystack.includes(term));
}

/**
 * Pure filtering pipeline.
 * 1. tier / cascade / CIA / search predicates
 * 2. optional cascade collapsing: victims of a cluster are hidden while the
 *    cluster's root incident (`rootIncidentId`) is itself visible, and the
 *    hidden amount is reported per cluster.
 */
export function filterIncidents(incidents: readonly Incident[], filters: FilterState, clusters: readonly Cluster[]): FilterResult {
  const tiers = new Set<Tier>(filters.tiers);
  const base = incidents.filter((incident) => {
    if (!tiers.has(incident.tier)) return false;
    if (filters.onlyCascades && !isCascade(incident)) return false;
    if (filters.ciaFilter !== 'all' && !incident.cia.includes(filters.ciaFilter)) return false;
    return matchesSearch(incident, filters.searchQuery);
  });

  if (!filters.collapseCascades) {
    return { incidents: base, collapsedCount: 0, collapsedByCluster: {} };
  }

  const rootByCluster = new Map(clusters.map((cluster) => [cluster.id, cluster.rootIncidentId]));
  const visibleIds = new Set(base.map((incident) => incident.id));
  const collapsedByCluster: Record<string, number> = {};
  let collapsedCount = 0;

  const kept = base.filter((incident) => {
    if (incident.clusterId === null) return true;
    const rootId = rootByCluster.get(incident.clusterId);
    if (rootId === undefined || incident.id === rootId) return true;
    if (!visibleIds.has(rootId)) return true;
    collapsedByCluster[incident.clusterId] = (collapsedByCluster[incident.clusterId] ?? 0) + 1;
    collapsedCount += 1;
    return false;
  });

  return { incidents: kept, collapsedCount, collapsedByCluster };
}

/** Arcs are drawn only while their Tier is active. */
export function filterArcs(arcs: readonly Arc[], tiers: readonly Tier[]): Arc[] {
  const active = new Set<Tier>(tiers);
  return arcs.filter((arc) => active.has(arc.tier));
}

/** Tier 1 incidents ordered by severity (score desc), then most recent, then id for stability. */
export function criticalQueue(incidents: readonly Incident[]): Incident[] {
  return incidents
    .filter((incident) => incident.tier === 1)
    .sort((a, b) => b.score - a.score || b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

/**
 * Next critical (Tier 1) incident after `currentId`, wrapping around.
 * Returns the first critical one when the current incident is not in the queue; null when there are none.
 */
export function nextCritical(incidents: readonly Incident[], currentId: string | null): Incident | null {
  const queue = criticalQueue(incidents);
  if (queue.length === 0) return null;
  const index = queue.findIndex((incident) => incident.id === currentId);
  if (index === -1) return queue[0];
  const next = queue[(index + 1) % queue.length];
  return next.id === currentId ? null : next;
}

/** Share (0–1) of incidents whose month is in the given set of month numbers (1–12). */
export function monthShare(incidents: readonly Incident[], months: readonly number[]): number {
  if (incidents.length === 0) return 0;
  const set = new Set(months);
  const hits = incidents.filter((incident) => set.has(Number(incident.date.slice(5, 7)))).length;
  return hits / incidents.length;
}
