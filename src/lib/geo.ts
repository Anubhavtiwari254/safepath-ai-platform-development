import type { Coordinate } from "./types";

const EARTH_RADIUS = 6371008.8;
const rad = (value: number) => (value * Math.PI) / 180;

export function haversineMeters(a: Coordinate, b: Coordinate): number {
  const dLat = rad(b[0] - a[0]);
  const dLon = rad(b[1] - a[1]);
  const lat1 = rad(a[0]);
  const lat2 = rad(b[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Local equirectangular projection: accurate enough for short route corridors. */
function project(point: Coordinate, origin: Coordinate): [number, number] {
  const latScale = Math.cos(rad(origin[0]));
  return [rad(point[1] - origin[1]) * EARTH_RADIUS * latScale, rad(point[0] - origin[0]) * EARTH_RADIUS];
}

export function distanceToRoute(
  point: Coordinate,
  route: Coordinate[],
): { distance: number; segmentIndex: number; progress: number } {
  if (route.length === 0) return { distance: Infinity, segmentIndex: -1, progress: 0 };
  if (route.length === 1) return { distance: haversineMeters(point, route[0]), segmentIndex: 0, progress: 0 };

  let best = { distance: Infinity, segmentIndex: 0, progress: 0 };
  let traversed = 0;
  const lengths = route.slice(1).map((p, i) => haversineMeters(route[i], p));
  const total = lengths.reduce((sum, n) => sum + n, 0) || 1;

  for (let i = 0; i < route.length - 1; i += 1) {
    const origin = route[i];
    const a = project(origin, origin);
    const b = project(route[i + 1], origin);
    const p = project(point, origin);
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const lengthSquared = dx * dx + dy * dy;
    const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lengthSquared));
    const nearest: [number, number] = [a[0] + t * dx, a[1] + t * dy];
    const distance = Math.hypot(p[0] - nearest[0], p[1] - nearest[1]);
    if (distance < best.distance) {
      best = {
        distance,
        segmentIndex: i,
        progress: Math.max(0, Math.min(1, (traversed + lengths[i] * t) / total)),
      };
    }
    traversed += lengths[i];
  }
  return best;
}

export function routeBounds(route: Coordinate[], paddingMeters = 1000) {
  if (!route.length) return { south: -90, north: 90, west: -180, east: 180 };
  const lats = route.map((p) => p[0]);
  const lngs = route.map((p) => p[1]);
  const latPad = paddingMeters / 111320;
  const middleLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const lonPad = latPad / Math.max(0.1, Math.cos(rad(middleLat)));
  return {
    south: Math.max(-90, Math.min(...lats) - latPad),
    north: Math.min(90, Math.max(...lats) + latPad),
    west: Math.max(-180, Math.min(...lngs) - lonPad),
    east: Math.min(180, Math.max(...lngs) + lonPad),
  };
}

export function decodePolyline(str: string, precision = 6): Coordinate[] {
  let index = 0;
  let lat = 0;
  let lng = 0;
  const coordinates: Coordinate[] = [];
  const factor = 10 ** precision;
  while (index < str.length) {
    let result = 0;
    let shift = 0;
    let byte: number;
    do {
      byte = str.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;
    result = 0;
    shift = 0;
    do {
      byte = str.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;
    coordinates.push([lat / factor, lng / factor]);
  }
  return coordinates;
}

export function approximateCoordinate(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function validCoordinate(latitude: number, longitude: number): boolean {
  return Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
}
