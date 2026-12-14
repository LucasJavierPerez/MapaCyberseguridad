import type { Incident, Tier } from '../types/incidents';

const DEG = Math.PI / 180;

/** Great-circle angular distance in radians between two geographic coordinates. */
export function angularDistanceRad(latA: number, lonA: number, latB: number, lonB: number): number {
  const phi1 = latA * DEG;
  const phi2 = latB * DEG;
  const dPhi = (latB - latA) * DEG;
  const dLambda = (lonB - lonA) * DEG;
  const sinDPhi = Math.sin(dPhi / 2);
  const sinDLambda = Math.sin(dLambda / 2);
  const a = sinDPhi * sinDPhi + Math.cos(phi1) * Math.cos(phi2) * sinDLambda * sinDLambda;
  return 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

/**
 * Adaptive angular picking radius (in radians) based on camera distance from the globe center.
 * Farther out it groups nearby stacked pins (~4.5°); zoomed in closely it narrows (~0.6°)
 * so individual pins can be picked cleanly.
 */
export function pickRadiusForDistance(cameraDistance: number): number {
  const raw = (cameraDistance - 1.0) * 0.026;
  return Math.min(0.08, Math.max(0.011, raw));
}

/**
 * Adaptive visual scale factor for marker hit-targets based on camera distance.
 * Prevents markers from swallowing neighbors when zoomed in close.
 */
export function hitScaleForDistance(cameraDistance: number): number {
  const raw = (cameraDistance - 0.9) / 2.6;
  return Math.min(1.15, Math.max(0.24, raw));
}

/**
 * Adaptive 3D visual scale for pins/columns/halos as the camera zooms in.
 * Keeps markers crisp globally while shrinking them in world space up close so
 * neighboring points separate cleanly on screen.
 */
export function markerScaleForDistance(cameraDistance: number): number {
  const raw = (cameraDistance - 0.88) / 2.9;
  return Math.min(1.0, Math.max(0.24, raw));
}

/**
 * Finds incidents within `angularRadiusRad` of `anchor` (always including `anchor` itself),
 * sorted by severity (Tier 1 -> 4), then descending score, then proximity to `anchor`.
 */
export function findNearbyIncidents(
  anchor: Incident,
  candidates: readonly Incident[],
  angularRadiusRad: number,
  extraIds?: ReadonlySet<string>,
): Incident[] {
  const matches: Array<{ incident: Incident; dist: number }> = [];
  for (const incident of candidates) {
    const dist = incident.id === anchor.id ? 0 : angularDistanceRad(anchor.lat, anchor.lon, incident.lat, incident.lon);
    if (dist <= angularRadiusRad || extraIds?.has(incident.id)) {
      matches.push({ incident, dist });
    }
  }
  if (!matches.some((entry) => entry.incident.id === anchor.id)) {
    matches.push({ incident: anchor, dist: 0 });
  }
  matches.sort((a, b) => {
    if (a.incident.tier !== b.incident.tier) return a.incident.tier - b.incident.tier;
    if (a.incident.score !== b.incident.score) return b.incident.score - a.incident.score;
    if (Math.abs(a.dist - b.dist) > 1e-6) return a.dist - b.dist;
    return a.incident.org.localeCompare(b.incident.org);
  });
  return matches.map((entry) => entry.incident);
}

/** Summarizes the top countries present in a picked zone. */
export function zoneTitle(incidents: readonly Incident[]): string {
  const counts = new Map<string, number>();
  for (const incident of incidents) {
    counts.set(incident.country, (counts.get(incident.country) ?? 0) + 1);
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  if (ranked.length === 0) return 'Zona seleccionada';
  if (ranked.length === 1) return ranked[0][0];
  if (ranked.length === 2) return `${ranked[0][0]} · ${ranked[1][0]}`;
  return `${ranked[0][0]} · ${ranked[1][0]} +${ranked.length - 2}`;
}

/** Counts incidents per tier within a picked zone. */
export function countZoneTiers(incidents: readonly Incident[]): Record<Tier, number> {
  const counts: Record<Tier, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const incident of incidents) counts[incident.tier] += 1;
  return counts;
}
