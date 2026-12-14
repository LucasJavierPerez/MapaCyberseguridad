import { describe, expect, it } from 'vitest';
import type { Arc, Cluster, FilterState, Incident, Tier } from '../../types/incidents';
import {
  DEFAULT_FILTERS,
  criticalQueue,
  filterArcs,
  filterIncidents,
  isCascade,
  matchesSearch,
  monthShare,
  nextCritical,
  normalizeText,
} from '../filters';

function makeIncident(overrides: Partial<Incident> & { id: string }): Incident {
  return {
    date: '2026-10',
    monthLabel: 'October 2026',
    country: 'Argentina',
    countryCode: 'AR',
    org: `Org ${overrides.id}`,
    location: 'Córdoba, Argentina',
    lat: 0,
    lon: 0,
    title: 'Ransomware attack',
    summary: 'summary',
    tier: 3,
    score: 2,
    signals: [],
    sectors: ['Gobierno'],
    vectors: ['Ransomware'],
    cia: ['Disponibilidad'],
    origin: 'direct',
    confirmation: 'confirmed',
    clusterId: null,
    clusterRole: null,
    metrics: { recordsExposed: null, financialLossEur: null, downtime: false },
    sources: [],
    ...overrides,
  };
}

const cluster: Cluster = {
  id: 'ar-prog',
  name: 'Program Consultores',
  country: 'Argentina',
  date: '2026-10',
  tier: 1,
  rootLat: 0,
  rootLon: 0,
  description: 'desc',
  rootIncidentId: 'root',
  memberIds: ['root', 'v1', 'v2', 'v3'],
  affectedCount: 4,
  sampleOrgs: [],
};

const incidents: Incident[] = [
  makeIncident({ id: 'a1', tier: 1, score: 9, org: 'Hospital Central', country: 'France', location: 'Paris, France', cia: ['Disponibilidad', 'Confidencialidad'], sectors: ['Salud'] }),
  makeIncident({ id: 'a2', tier: 2, score: 5, org: 'Banco Sur', country: 'Chile', cia: ['Confidencialidad'], sectors: ['Finanzas'] }),
  makeIncident({ id: 'a3', tier: 3, score: 2, org: 'Municipalidad de Córdoba', cia: ['Integridad'] }),
  makeIncident({ id: 'a4', tier: 4, score: 0, org: 'Blog Local', cia: ['OT/Físico'] }),
  makeIncident({ id: 'root', tier: 2, score: 6, org: 'Program Consultores S.A.', clusterId: 'ar-prog', clusterRole: 'root' }),
  makeIncident({ id: 'v1', tier: 3, org: 'Municipalidad de Goya', clusterId: 'ar-prog', clusterRole: 'victim', origin: 'cascade' }),
  makeIncident({ id: 'v2', tier: 3, org: 'Municipalidad de Oncativo', clusterId: 'ar-prog', clusterRole: 'victim', origin: 'cascade' }),
  makeIncident({ id: 'v3', tier: 4, org: 'Municipalidad de Roldán', clusterId: 'ar-prog', clusterRole: 'victim', origin: 'cascade' }),
  makeIncident({ id: 'orphan', tier: 3, org: 'Ski resort', clusterId: 'unknown-cluster', clusterRole: 'victim', origin: 'cascade' }),
];

const run = (patch: Partial<FilterState>) => filterIncidents(incidents, { ...DEFAULT_FILTERS, ...patch }, [cluster]);
const ids = (patch: Partial<FilterState>) => run(patch).incidents.map((i) => i.id);

describe('filterIncidents · tiers', () => {
  it('keeps everything with the default filters', () => {
    const result = run({});
    expect(result.incidents).toHaveLength(incidents.length);
    expect(result.collapsedCount).toBe(0);
  });

  it('keeps only the active tiers', () => {
    expect(ids({ tiers: [1] })).toEqual(['a1']);
    expect(new Set(run({ tiers: [1, 2] }).incidents.map((i) => i.tier))).toEqual(new Set<Tier>([1, 2]));
  });

  it('returns nothing when no tier is active', () => {
    expect(ids({ tiers: [] })).toEqual([]);
  });

  it('does not mutate the input', () => {
    const snapshot = incidents.map((i) => i.id);
    run({ tiers: [1] });
    expect(incidents.map((i) => i.id)).toEqual(snapshot);
  });
});

describe('filterIncidents · cascades', () => {
  it('onlyCascades keeps roots, victims and orphan cascades', () => {
    expect(ids({ onlyCascades: true }).sort()).toEqual(['orphan', 'root', 'v1', 'v2', 'v3']);
  });

  it('isCascade detects both origin and cluster membership', () => {
    expect(isCascade(incidents.find((i) => i.id === 'root')!)).toBe(true);
    expect(isCascade(incidents.find((i) => i.id === 'v1')!)).toBe(true);
    expect(isCascade(incidents.find((i) => i.id === 'a1')!)).toBe(false);
  });

  it('collapseCascades hides victims represented by their root and reports the count', () => {
    const result = run({ collapseCascades: true });
    const resultIds = result.incidents.map((i) => i.id);
    expect(resultIds).toContain('root');
    expect(resultIds).not.toContain('v1');
    expect(resultIds).not.toContain('v2');
    expect(resultIds).not.toContain('v3');
    expect(result.collapsedCount).toBe(3);
    expect(result.collapsedByCluster).toEqual({ 'ar-prog': 3 });
  });

  it('collapseCascades never hides victims of clusters without a known root (orphans)', () => {
    expect(ids({ collapseCascades: true })).toContain('orphan');
  });

  it('keeps victims visible when their root is filtered out', () => {
    const result = run({ collapseCascades: true, tiers: [3, 4] });
    const resultIds = result.incidents.map((i) => i.id);
    expect(resultIds).toEqual(expect.arrayContaining(['v1', 'v2', 'v3']));
    expect(result.collapsedCount).toBe(0);
  });

  it('counts only victims that passed the other filters', () => {
    const result = run({ collapseCascades: true, tiers: [2, 3] });
    expect(result.collapsedCount).toBe(2); // v1 and v2 (v3 is tier 4 and already filtered out)
  });

  it('combines onlyCascades + collapseCascades', () => {
    expect(ids({ onlyCascades: true, collapseCascades: true }).sort()).toEqual(['orphan', 'root']);
  });
});

describe('filterIncidents · CIA and search', () => {
  it('filters by CIA tag', () => {
    expect(ids({ ciaFilter: 'Confidencialidad' }).sort()).toEqual(['a1', 'a2']);
    expect(ids({ ciaFilter: 'OT/Físico' })).toEqual(['a4']);
  });

  it('searches accent-insensitively across org, country and sector', () => {
    expect(ids({ searchQuery: 'cordoba' })).toContain('a3');
    expect(ids({ searchQuery: 'HOSPITAL' })).toEqual(['a1']);
    expect(ids({ searchQuery: 'chile' })).toEqual(['a2']);
    expect(ids({ searchQuery: 'finanzas' })).toEqual(['a2']);
  });

  it('requires every term of the query to match', () => {
    expect(ids({ searchQuery: 'municipalidad goya' })).toEqual(['v1']);
    expect(ids({ searchQuery: 'municipalidad zzz' })).toEqual([]);
  });

  it('treats a blank query as no filter', () => {
    expect(ids({ searchQuery: '   ' })).toHaveLength(incidents.length);
  });

  it('combines every predicate', () => {
    expect(ids({ tiers: [1, 2], ciaFilter: 'Confidencialidad', searchQuery: 'banco' })).toEqual(['a2']);
  });
});

describe('helpers', () => {
  it('normalizeText strips accents and case', () => {
    expect(normalizeText('  Cañada de GÓMEZ ')).toBe('canada de gomez');
  });

  it('matchesSearch works on a single incident', () => {
    expect(matchesSearch(incidents[0], 'paris')).toBe(true);
    expect(matchesSearch(incidents[0], 'tokyo')).toBe(false);
  });

  it('filterArcs keeps only arcs of active tiers', () => {
    const arcs: Arc[] = [1, 2].map((tier) => ({
      id: `arc-${tier}`,
      clusterId: 'c',
      tier: tier as Tier,
      startLat: 0,
      startLon: 0,
      endLat: 1,
      endLon: 1,
      label: '',
    }));
    expect(filterArcs(arcs, [2]).map((a) => a.id)).toEqual(['arc-2']);
    expect(filterArcs(arcs, [])).toEqual([]);
  });

  it('monthShare computes the share of selected months', () => {
    const sample = [makeIncident({ id: 'x', date: '2026-10' }), makeIncident({ id: 'y', date: '2026-02' }), makeIncident({ id: 'z', date: '2026-12' }), makeIncident({ id: 'w', date: '2026-11' })];
    expect(monthShare(sample, [10, 11, 12])).toBeCloseTo(0.75);
    expect(monthShare([], [10])).toBe(0);
  });
});

describe('nextCritical', () => {
  const critical = [
    makeIncident({ id: 'c1', tier: 1, score: 8 }),
    makeIncident({ id: 'c2', tier: 1, score: 10 }),
    makeIncident({ id: 'c3', tier: 1, score: 8, date: '2026-12' }),
    makeIncident({ id: 'x', tier: 2, score: 5 }),
  ];

  it('orders the queue by score then recency', () => {
    expect(criticalQueue(critical).map((i) => i.id)).toEqual(['c2', 'c3', 'c1']);
  });

  it('advances through the queue and wraps around', () => {
    expect(nextCritical(critical, 'c2')?.id).toBe('c3');
    expect(nextCritical(critical, 'c3')?.id).toBe('c1');
    expect(nextCritical(critical, 'c1')?.id).toBe('c2');
  });

  it('starts at the top from a non-critical or empty selection', () => {
    expect(nextCritical(critical, 'x')?.id).toBe('c2');
    expect(nextCritical(critical, null)?.id).toBe('c2');
  });

  it('returns null when there is nothing else to jump to', () => {
    expect(nextCritical([critical[3]], null)).toBeNull();
    expect(nextCritical([critical[0]], 'c1')).toBeNull();
  });
});
