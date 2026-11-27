import { createHash } from "crypto";
import { decodePolyline } from "./geo";
import { fetchWithTimeout } from "./server";
import type { Coordinate, Place, TravelMode } from "./types";

export interface RawRoute {
  provider: string;
  distanceMeters: number;
  durationSeconds: number;
  geometry: Coordinate[];
}

const globalRouting = globalThis as typeof globalThis & { __safepathCircuits?: Map<string, { failures: number; openUntil: number }> };
const circuits = globalRouting.__safepathCircuits ?? new Map<string, { failures: number; openUntil: number }>();
globalRouting.__safepathCircuits = circuits;

async function resilient(provider: string, operation: () => Promise<RawRoute[]>): Promise<RawRoute[]> {
  const circuit = circuits.get(provider);
  if (circuit && circuit.openUntil > Date.now()) throw new Error(`${provider} circuit is open after repeated failures; retry later`);
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const result = await operation();
      circuits.delete(provider);
      return result;
    } catch (error) {
      lastError = error;
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt));
    }
  }
  const previous = circuits.get(provider)?.failures || 0;
  const failures = previous + 1;
  circuits.set(provider, { failures, openUntil: failures >= 2 ? Date.now() + 60000 : 0 });
  throw lastError instanceof Error ? lastError : new Error(`${provider} request failed`);
}

async function osrm(origin: Place, destination: Place, mode: TravelMode): Promise<RawRoute[]> {
  if (mode !== "driving") throw new Error("The public OSRM demonstration server only provides its driving profile; walking and cycling are not substituted with car routes.");
  const coordinates = `${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}`;
  const response = await fetchWithTimeout(`https://router.project-osrm.org/route/v1/driving/${coordinates}?overview=full&geometries=geojson&alternatives=3&continue_straight=true`, {}, 9000);
  const data = await response.json() as { code?: string; message?: string; routes?: Array<{ distance: number; duration: number; geometry: { coordinates: number[][] } }> };
  if (!response.ok || data.code !== "Ok" || !data.routes?.length) throw new Error(data.message || `OSRM returned ${response.status}`);
  return data.routes.map((route) => ({
    provider: "OSRM",
    distanceMeters: route.distance,
    durationSeconds: route.duration,
    geometry: route.geometry.coordinates.map(([longitude, latitude]) => [latitude, longitude] as Coordinate),
  })).filter((route) => route.geometry.length >= 2);
}

interface ValhallaTrip { trip: { summary: { length: number; time: number }; legs: Array<{ shape: string }> } }
async function valhalla(origin: Place, destination: Place, mode: TravelMode): Promise<RawRoute[]> {
  const costing = mode === "walking" ? "pedestrian" : mode === "cycling" ? "bicycle" : "auto";
  const response = await fetchWithTimeout("https://valhalla1.openstreetmap.de/route", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      locations: [{ lat: origin.latitude, lon: origin.longitude }, { lat: destination.latitude, lon: destination.longitude }],
      costing,
      alternates: 2,
      units: "kilometers",
      language: "en-US",
    }),
  }, 10000);
  const data = await response.json() as ValhallaTrip & { alternates?: ValhallaTrip[]; error?: string };
  if (!response.ok || !data.trip) throw new Error(data.error || `Valhalla returned ${response.status}`);
  const trips = [data, ...(data.alternates || [])];
  return trips.map(({ trip }) => ({
    provider: "Valhalla",
    distanceMeters: trip.summary.length * 1000,
    durationSeconds: trip.summary.time,
    geometry: trip.legs.flatMap((leg) => decodePolyline(leg.shape, 6)),
  })).filter((route) => route.geometry.length >= 2);
}

async function openRouteService(origin: Place, destination: Place, mode: TravelMode): Promise<RawRoute[]> {
  const key = process.env.OPENROUTE_SERVICE_API_KEY;
  if (!key) throw new Error("OpenRouteService is not configured");
  const profile = mode === "walking" ? "foot-walking" : mode === "cycling" ? "cycling-regular" : "driving-car";
  const response = await fetchWithTimeout(`https://api.openrouteservice.org/v2/directions/${profile}/geojson`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: key },
    body: JSON.stringify({
      coordinates: [[origin.longitude, origin.latitude], [destination.longitude, destination.latitude]],
      alternative_routes: { target_count: 3, share_factor: 0.6, weight_factor: 1.6 },
    }),
  }, 10000);
  const data = await response.json() as { features?: Array<{ properties: { summary: { distance: number; duration: number } }; geometry: { coordinates: number[][] } }>; error?: { message?: string } | string };
  if (!response.ok || !data.features?.length) {
    const message = typeof data.error === "string" ? data.error : data.error?.message;
    throw new Error(message || `OpenRouteService returned ${response.status}`);
  }
  return data.features.map((feature) => ({
    provider: "OpenRouteService",
    distanceMeters: feature.properties.summary.distance,
    durationSeconds: feature.properties.summary.duration,
    geometry: feature.geometry.coordinates.map(([longitude, latitude]) => [latitude, longitude] as Coordinate),
  }));
}

const providers = { OSRM: osrm, Valhalla: valhalla, OpenRouteService: openRouteService };

export async function getRouteAlternatives(origin: Place, destination: Place, mode: TravelMode) {
  const primary = process.env.ROUTING_PRIMARY;
  const ordered = primary && providers[primary as keyof typeof providers]
    ? [primary as keyof typeof providers]
    : mode === "driving" ? ["OSRM" as const] : ["Valhalla" as const];
  for (const fallback of ["Valhalla", "OpenRouteService", "OSRM"] as const) if (!ordered.includes(fallback)) ordered.push(fallback);
  const errors: string[] = [];
  for (const name of ordered) {
    if (name === "OpenRouteService" && !process.env.OPENROUTE_SERVICE_API_KEY) continue;
    try {
      const routes = await resilient(name, () => providers[name](origin, destination, mode));
      if (routes.length) {
        const unique = routes.filter((route, index) => routes.findIndex((other) =>
          Math.abs(other.distanceMeters - route.distanceMeters) < 20 &&
          other.geometry[Math.floor(other.geometry.length / 2)]?.join(",") === route.geometry[Math.floor(route.geometry.length / 2)]?.join(","),
        ) === index).slice(0, 3);
        return { routes: unique, provider: name, errors, requestedAlternatives: 3 };
      }
    } catch (error) {
      errors.push(`${name}: ${error instanceof Error ? error.message : "request failed"}`);
    }
  }
  throw new Error(`No routing provider could return a real ${mode} route. ${errors.join(" | ")}`);
}

export function routeIdentity(route: RawRoute, index: number) {
  const sample = route.geometry.filter((_, i) => i % Math.max(1, Math.floor(route.geometry.length / 12)) === 0).flat().join(",");
  return `${createHash("sha256").update(`${route.provider}-${route.distanceMeters}-${route.durationSeconds}-${sample}`).digest("hex").slice(0, 12)}-${index}`;
}
