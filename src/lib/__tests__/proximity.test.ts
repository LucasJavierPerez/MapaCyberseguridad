import { describe, expect, it } from 'vitest';
import type { Incident, Tier } from '../../types/incidents';
import {
  angularDistanceRad,
  countZoneTiers,
  findNearbyIncidents,
  hitScaleForDistance,
  markerScaleForDistance,
  pickRadiusForDistance,
  zoneTitle,
} from '../proximity';

function makeIncident(overrides: Partial<Incident> & { id: string; lat: number; lon: number; tier: Tier }): Incident {
  return {
    date: '2026-11',
    monthLabel: 'November 2026',
    country: 'Germany',
    countryCode: 'DE',
    org: `Org ${overrides.id}`,
    location: 'Berlin, Germany',
    title: 'Cyberattack',
    summary: 'Summary',
    score: overrides.tier === 1 ? 8 : 3,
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

describe('proximity helpers', () => {
  it('computes zero angular distance for identical points and pi/2 for 90 degrees apart', () => {
    expect(angularDistanceRad(48.85, 2.35, 48.85, 2.35)).toBeCloseTo(0, 6);
    expect(angularDistanceRad(0, 0, 0, 90)).toBeCloseTo(Math.PI / 2, 5);
  });

  it('scales pick radius, hit scale, and marker scale smoothly with camera distance', () => {
    expect(pickRadiusForDistance(4.2)).toBeGreaterThan(pickRadiusForDistance(2.0));
    expect(pickRadiusForDistance(1.12)).toBeLessThan(pickRadiusForDistance(2.0));
    expect(hitScaleForDistance(1.15)).toBeLessThan(hitScaleForDistance(4.0));
    expect(markerScaleForDistance(1.06)).toBeLessThan(markerScaleForDistance(2.4));
    expect(markerScaleForDistance(4.2)).toBe(1);
  });

  it('finds nearby stacked incidents and sorts by tier then score then distance', () => {
    const anchor = makeIncident({ id: 'a', lat: 52.52, lon: 13.4, tier: 3, score: 2 });
    const criticalNear = makeIncident({ id: 'b', lat: 52.7, lon: 13.5, tier: 1, score: 9 });
    const mediumNear = makeIncident({ id: 'c', lat: 52.6, lon: 13.45, tier: 2, score: 5 });
    const farAway = makeIncident({ id: 'd', lat: -34.6, lon: -58.38, tier: 1, score: 10, country: 'Argentina' });

    const nearby = findNearbyIncidents(anchor, [anchor, criticalNear, mediumNear, farAway], 0.04);
    expect(nearby.map((i) => i.id)).toEqual(['b', 'c', 'a']);
  });

  it('includes ray-hit extraIds even if slightly outside angular threshold', () => {
    const anchor = makeIncident({ id: 'a', lat: 50, lon: 10, tier: 2 });
    const extra = makeIncident({ id: 'e', lat: 53, lon: 10, tier: 1 });
    const nearby = findNearbyIncidents(anchor, [anchor, extra], 0.01, new Set(['e']));
    expect(nearby.map((i) => i.id)).toEqual(['e', 'a']);
  });

  it('builds readable zone titles and tier counts', () => {
    const list = [
      makeIncident({ id: '1', lat: 50, lon: 10, tier: 1, country: 'Germany' }),
      makeIncident({ id: '2', lat: 50, lon: 10, tier: 2, country: 'Germany' }),
      makeIncident({ id: '3', lat: 50, lon: 10, tier: 2, country: 'France' }),
      makeIncident({ id: '4', lat: 50, lon: 10, tier: 4, country: 'Belgium' }),
    ];
    expect(zoneTitle(list)).toBe('Germany · France +1');
    expect(zoneTitle([list[0]])).toBe('Germany');
    expect(countZoneTiers(list)).toEqual({ 1: 1, 2: 2, 3: 0, 4: 1 });
  });
});
