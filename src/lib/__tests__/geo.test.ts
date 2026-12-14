import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import {
  angularDistance,
  geodesicArcPoints,
  graticuleSegments,
  latLonToVector3,
  pointOnPolyline,
  polygonToSegments,
  slerpDirection,
  vector3ToLatLon,
} from '../geo';

const close = (a: number, b: number, digits = 6) => expect(a).toBeCloseTo(b, digits);

describe('latLonToVector3', () => {
  it('maps the reference points to the expected axes', () => {
    const origin = latLonToVector3(0, 0);
    [origin.x, origin.y, origin.z].forEach((v, i) => close(v, [1, 0, 0][i]));

    const north = latLonToVector3(90, 0);
    [north.x, north.y, north.z].forEach((v, i) => close(v, [0, 1, 0][i]));

    const east = latLonToVector3(0, 90);
    [east.x, east.y, east.z].forEach((v, i) => close(v, [0, 0, -1][i]));
  });

  it('respects the radius and keeps points on the sphere', () => {
    const v = latLonToVector3(-34.6, -58.4, 2.5);
    close(v.length(), 2.5);
  });

  it('round-trips through vector3ToLatLon', () => {
    for (const [lat, lon] of [
      [-34.6, -58.4],
      [40.4, -3.7],
      [35.7, 139.7],
      [-33.9, 151.2],
      [64, -170],
      [10, 179.5],
    ]) {
      const back = vector3ToLatLon(latLonToVector3(lat, lon));
      close(back.lat, lat, 4);
      close(back.lon, lon, 4);
    }
  });

  it('writes into the provided target vector', () => {
    const target = new Vector3();
    const result = latLonToVector3(10, 20, 1, target);
    expect(result).toBe(target);
  });
});

describe('slerpDirection', () => {
  it('returns the endpoints at t = 0 and t = 1', () => {
    const a = latLonToVector3(0, 0);
    const b = latLonToVector3(0, 90);
    expect(slerpDirection(a, b, 0).distanceTo(a)).toBeLessThan(1e-9);
    expect(slerpDirection(a, b, 1).distanceTo(b)).toBeLessThan(1e-9);
  });

  it('bisects the equator between lon 0 and lon 90', () => {
    const mid = slerpDirection(latLonToVector3(0, 0), latLonToVector3(0, 90), 0.5);
    const { lat, lon } = vector3ToLatLon(mid);
    close(lat, 0, 4);
    close(lon, 45, 4);
    close(mid.length(), 1);
  });

  it('does not produce NaN for identical or antipodal directions', () => {
    const a = latLonToVector3(10, 10);
    const same = slerpDirection(a, a.clone(), 0.5);
    expect(Number.isNaN(same.x)).toBe(false);
    const anti = slerpDirection(a, a.clone().negate(), 0.5);
    expect([anti.x, anti.y, anti.z].some(Number.isNaN)).toBe(false);
    close(anti.length(), 1);
  });
});

describe('angularDistance', () => {
  it('is π/2 between a quarter of the equator', () => {
    close(angularDistance(latLonToVector3(0, 0), latLonToVector3(0, 90)), Math.PI / 2);
  });
});

describe('geodesicArcPoints', () => {
  const start = { lat: -31.42, lon: -64.18 };
  const end = { lat: 40.4, lon: -3.7 };

  it('starts and ends exactly on the surface at the requested coordinates', () => {
    const points = geodesicArcPoints(start, end, 32);
    expect(points).toHaveLength(33);
    expect(points[0].distanceTo(latLonToVector3(start.lat, start.lon))).toBeLessThan(1e-9);
    expect(points[32].distanceTo(latLonToVector3(end.lat, end.lon))).toBeLessThan(1e-9);
  });

  it('rises above the sphere in the middle and never dips below it', () => {
    const points = geodesicArcPoints(start, end, 32);
    expect(points[16].length()).toBeGreaterThan(1.05);
    for (const p of points) expect(p.length()).toBeGreaterThanOrEqual(1 - 1e-9);
  });

  it('honours an explicit peak altitude', () => {
    const points = geodesicArcPoints(start, end, 32, 0.5);
    close(points[16].length(), 1.5, 3);
  });

  it('degrades gracefully for a zero-length arc', () => {
    const points = geodesicArcPoints(start, start, 8);
    expect(points.every((p) => !Number.isNaN(p.x))).toBe(true);
  });
});

describe('pointOnPolyline', () => {
  it('interpolates between vertices and clamps t', () => {
    const line = [new Vector3(0, 0, 0), new Vector3(2, 0, 0), new Vector3(2, 2, 0)];
    close(pointOnPolyline(line, 0.25).x, 1);
    close(pointOnPolyline(line, 0.75).y, 1);
    close(pointOnPolyline(line, 5).y, 2);
    close(pointOnPolyline(line, -1).x, 0);
  });
});

describe('polygonToSegments', () => {
  it('densifies long edges and keeps every vertex on the sphere', () => {
    const square = [0, 0, 20, 0, 20, 20, 0, 20, 0, 0];
    const segments = polygonToSegments(square, 1.004, 2);
    expect(segments.length % 6).toBe(0);
    expect(segments.length / 6).toBeGreaterThan(4 * 9);
    for (let i = 0; i < segments.length; i += 3) {
      close(Math.hypot(segments[i], segments[i + 1], segments[i + 2]), 1.004, 5);
    }
  });

  it('skips edges that run along the antimeridian', () => {
    const poly = [180, 60, 180, 70, 170, 70, 180, 60];
    const withSkip = polygonToSegments(poly, 1, 5).length;
    const withoutSkip = polygonToSegments([170, 60, 170, 70, 160, 70, 170, 60], 1, 5).length;
    expect(withSkip).toBeLessThan(withoutSkip);
  });
});

describe('graticuleSegments', () => {
  it('produces segment pairs on the requested radius', () => {
    const g = graticuleSegments(1.001, 30, 10);
    expect(g.length % 6).toBe(0);
    close(Math.hypot(g[0], g[1], g[2]), 1.001, 5);
  });
});
