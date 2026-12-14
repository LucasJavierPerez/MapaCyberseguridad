import { Vector3 } from 'three';

export const GLOBE_RADIUS = 1;

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export interface LatLon {
  lat: number;
  lon: number;
}

/**
 * Converts geographic coordinates to a point on a sphere.
 * Convention: (lat 0, lon 0) → +X, north pole → +Y, east is to the right
 * when looking at the globe from outside.
 */
export function latLonToVector3(lat: number, lon: number, radius: number = GLOBE_RADIUS, target: Vector3 = new Vector3()): Vector3 {
  const phi = (90 - lat) * DEG2RAD;
  const theta = (lon + 180) * DEG2RAD;
  const sinPhi = Math.sin(phi);
  return target.set(-radius * sinPhi * Math.cos(theta), radius * Math.cos(phi), radius * sinPhi * Math.sin(theta));
}

/** Inverse of {@link latLonToVector3}; the vector does not need to be normalized. */
export function vector3ToLatLon(v: Vector3): LatLon {
  const r = v.length();
  if (r === 0) return { lat: 0, lon: 0 };
  const lat = 90 - Math.acos(Math.min(1, Math.max(-1, v.y / r))) * RAD2DEG;
  let lon = Math.atan2(v.z, -v.x) * RAD2DEG - 180;
  if (lon < -180) lon += 360;
  if (lon > 180) lon -= 360;
  return { lat, lon };
}

/** Angle (radians) between two vectors seen from the origin. */
export function angularDistance(a: Vector3, b: Vector3): number {
  const dot = a.clone().normalize().dot(b.clone().normalize());
  return Math.acos(Math.min(1, Math.max(-1, dot)));
}

/**
 * Spherical interpolation between two directions. Returns a unit vector.
 * Handles identical directions (no NaN) and antipodal ones (picks a stable perpendicular path).
 */
export function slerpDirection(from: Vector3, to: Vector3, t: number, target: Vector3 = new Vector3()): Vector3 {
  const a = from.clone().normalize();
  const b = to.clone().normalize();
  const dot = Math.min(1, Math.max(-1, a.dot(b)));
  const omega = Math.acos(dot);
  const sinOmega = Math.sin(omega);

  if (sinOmega < 1e-6) {
    if (dot > 0) return target.copy(a).lerp(b, t).normalize();
    // Antipodal: rotate around any axis perpendicular to `a`.
    const axis = Math.abs(a.y) < 0.99 ? new Vector3(0, 1, 0).cross(a).normalize() : new Vector3(1, 0, 0).cross(a).normalize();
    return target.copy(a).applyAxisAngle(axis, Math.PI * t).normalize();
  }

  const wa = Math.sin((1 - t) * omega) / sinOmega;
  const wb = Math.sin(t * omega) / sinOmega;
  return target.set(a.x * wa + b.x * wb, a.y * wa + b.y * wb, a.z * wa + b.z * wb).normalize();
}

/** Peak altitude (above the unit sphere) of a geodesic arc, proportional to its length. */
export function arcPeakAltitude(angle: number): number {
  return 0.05 + 0.32 * (angle / Math.PI);
}

/**
 * Points of an elevated geodesic arc between two coordinates.
 * The arc follows the great circle and rises with a sine profile, so both
 * ends sit exactly on the surface.
 */
export function geodesicArcPoints(
  start: LatLon,
  end: LatLon,
  segments = 64,
  peakAltitude?: number,
  radius: number = GLOBE_RADIUS,
): Vector3[] {
  const a = latLonToVector3(start.lat, start.lon, 1);
  const b = latLonToVector3(end.lat, end.lon, 1);
  const angle = angularDistance(a, b);
  const peak = peakAltitude ?? arcPeakAltitude(angle);
  const count = Math.max(2, Math.floor(segments));
  const points: Vector3[] = [];
  for (let i = 0; i <= count; i += 1) {
    const t = i / count;
    const dir = slerpDirection(a, b, t);
    points.push(dir.multiplyScalar(radius * (1 + peak * Math.sin(Math.PI * t))));
  }
  return points;
}

/** Position along a polyline at normalized parameter t ∈ [0, 1] (by index, not by length). */
export function pointOnPolyline(points: readonly Vector3[], t: number, target: Vector3 = new Vector3()): Vector3 {
  const clamped = Math.min(1, Math.max(0, t));
  const f = clamped * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(f));
  return target.copy(points[i]).lerp(points[i + 1], f - i);
}

/**
 * Densifies a closed flat polygon [lon, lat, ...] into 3D segment pairs lying on the sphere.
 * Edges longer than `maxStepDeg` are split along the great circle so they do not cut through the globe.
 * Edges that run along the antimeridian (an artifact of cutting polygons at ±180°) are skipped.
 */
export function polygonToSegments(poly: readonly number[], radius: number, maxStepDeg = 1.5): number[] {
  const out: number[] = [];
  const n = Math.floor(poly.length / 2);
  const a = new Vector3();
  const b = new Vector3();
  const p = new Vector3();
  for (let i = 0; i < n - 1; i += 1) {
    const lon1 = poly[i * 2];
    const lat1 = poly[i * 2 + 1];
    const lon2 = poly[(i + 1) * 2];
    const lat2 = poly[(i + 1) * 2 + 1];
    if (Math.abs(lon1) >= 179.999 && Math.abs(lon2) >= 179.999 && lat1 !== lat2) continue;
    latLonToVector3(lat1, lon1, 1, a);
    latLonToVector3(lat2, lon2, 1, b);
    const steps = Math.max(1, Math.ceil((angularDistance(a, b) * RAD2DEG) / maxStepDeg));
    let prev = a.clone().multiplyScalar(radius);
    for (let s = 1; s <= steps; s += 1) {
      slerpDirection(a, b, s / steps, p).multiplyScalar(radius);
      out.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
      prev = p.clone();
    }
  }
  return out;
}

/** Lat/lon graticule as segment pairs (x1,y1,z1,x2,y2,z2,...). */
export function graticuleSegments(radius: number, stepDeg = 15, resolutionDeg = 3): number[] {
  const out: number[] = [];
  const a = new Vector3();
  const b = new Vector3();
  for (let lat = -90 + stepDeg; lat < 90; lat += stepDeg) {
    for (let lon = -180; lon < 180; lon += resolutionDeg) {
      latLonToVector3(lat, lon, radius, a);
      latLonToVector3(lat, lon + resolutionDeg, radius, b);
      out.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
  }
  for (let lon = -180; lon < 180; lon += stepDeg) {
    for (let lat = -90; lat < 90; lat += resolutionDeg) {
      latLonToVector3(lat, lon, radius, a);
      latLonToVector3(lat + resolutionDeg, lon, radius, b);
      out.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
  }
  return out;
}
