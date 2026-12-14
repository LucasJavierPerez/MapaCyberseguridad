/** Strict types for the incident dataset (public/data/incidents.json) and the UI filters. */

export type Tier = 1 | 2 | 3 | 4;

export type CiaTag = 'Confidencialidad' | 'Integridad' | 'Disponibilidad' | 'OT/Físico';

export type Origin = 'direct' | 'cascade';

export type Confirmation = 'confirmed' | 'investigating' | 'precautionary';

export type ClusterRole = 'root' | 'victim';

export interface IncidentMetrics {
  recordsExposed: number | null;
  financialLossEur: number | null;
  downtime: boolean;
}

export interface IncidentSource {
  label: string;
  url: string;
}

export interface Incident {
  id: string;
  /** ISO year-month, e.g. "2026-10". */
  date: string;
  monthLabel: string;
  country: string;
  countryCode: string;
  org: string;
  location: string;
  lat: number;
  lon: number;
  title: string;
  summary: string;
  tier: Tier;
  score: number;
  signals: string[];
  sectors: string[];
  vectors: string[];
  cia: CiaTag[];
  origin: Origin;
  confirmation: Confirmation;
  clusterId: string | null;
  clusterRole: ClusterRole | null;
  metrics: IncidentMetrics;
  sources: IncidentSource[];
}

export interface Cluster {
  id: string;
  name: string;
  country: string;
  date: string;
  tier: Tier;
  rootLat: number;
  rootLon: number;
  description: string;
  rootIncidentId: string;
  memberIds: string[];
  affectedCount: number;
  sampleOrgs: string[];
}

export interface Arc {
  id: string;
  clusterId: string;
  tier: Tier;
  startLat: number;
  startLon: number;
  endLat: number;
  endLon: number;
  label: string;
}

export interface DatasetMeta {
  source: string;
  generatedAt: string;
  totalIncidents: number;
  countriesCount: number;
  tierCounts: Record<'1' | '2' | '3' | '4', number>;
  featuredIds: string[];
}

export interface Dataset {
  meta: DatasetMeta;
  clusters: Cluster[];
  arcs: Arc[];
  incidents: Incident[];
}

/** Natural Earth land geometry (public/data/world-land.json). */
export interface WorldLand {
  /** Closed flat polygons: [lon, lat, lon, lat, ...]. */
  polys: number[][];
  /** Fibonacci dots on land: [lon, lat]. */
  dots: [number, number][];
}

export type CiaFilter = 'all' | CiaTag;

export interface FilterState {
  /** Tiers currently visible. */
  tiers: readonly Tier[];
  /** Keep only incidents that belong to a cascade (domino effect). */
  onlyCascades: boolean;
  /** Hide victims of clusters whose root incident is already visible. */
  collapseCascades: boolean;
  ciaFilter: CiaFilter;
  searchQuery: string;
}

export interface FilterResult {
  incidents: Incident[];
  /** Total number of victims hidden by `collapseCascades`. */
  collapsedCount: number;
  /** Hidden victims grouped by cluster id. */
  collapsedByCluster: Record<string, number>;
}
