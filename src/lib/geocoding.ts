import { createHash } from "crypto";
import { cacheGet, cacheSet, fetchWithTimeout } from "./server";
import type { Place } from "./types";

function photonLabel(properties: Record<string, unknown>) {
  const name = String(properties.name || properties.street || "Unnamed place");
  const detail = [properties.housenumber, properties.street && properties.name ? properties.street : null, properties.city, properties.state, properties.country]
    .filter(Boolean).map(String);
  return { name, label: [name, ...detail].join(", ") };
}

async function photonSearch(query: string, limit: number): Promise<Place[]> {
  const response = await fetchWithTimeout(`https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=${limit}&lang=en`, {}, 6500);
  if (!response.ok) throw new Error(`Photon returned ${response.status}`);
  const data = await response.json() as { features?: Array<{ geometry: { coordinates: number[] }; properties: Record<string, unknown> }> };
  return (data.features || []).filter((feature) => feature.geometry?.coordinates?.length >= 2).map((feature, index) => {
    const p = feature.properties;
    const { name, label } = photonLabel(p);
    return {
      id: `photon-${String(p.osm_id || createHash("sha1").update(label).digest("hex").slice(0, 10))}-${index}`,
      label,
      shortLabel: [name, p.city || p.state || p.country].filter(Boolean).join(", "),
      longitude: feature.geometry.coordinates[0],
      latitude: feature.geometry.coordinates[1],
      countryCode: p.countrycode ? String(p.countrycode).toUpperCase() : undefined,
      source: "Photon / OpenStreetMap",
    };
  });
}

async function nominatimSearch(query: string, limit: number): Promise<Place[]> {
  const response = await fetchWithTimeout(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=${limit}&q=${encodeURIComponent(query)}`, {}, 6500);
  if (!response.ok) throw new Error(`Nominatim returned ${response.status}`);
  const data = await response.json() as Array<{ place_id: number; display_name: string; name?: string; lat: string; lon: string; address?: { country_code?: string; city?: string; town?: string; state?: string } }>;
  return data.map((item) => ({
    id: `nominatim-${item.place_id}`,
    label: item.display_name,
    shortLabel: [item.name || item.display_name.split(",")[0], item.address?.city || item.address?.town || item.address?.state].filter(Boolean).join(", "),
    latitude: Number(item.lat),
    longitude: Number(item.lon),
    countryCode: item.address?.country_code?.toUpperCase(),
    source: "Nominatim / OpenStreetMap",
  }));
}

export async function searchPlaces(query: string, limit = 6): Promise<{ results: Place[]; provider: string; notice?: string }> {
  const normalized = query.trim();
  if (normalized.length < 2) return { results: [], provider: "none" };
  const key = `safepath:geocode:${normalized.toLowerCase()}:${limit}`;
  const cached = await cacheGet<{ results: Place[]; provider: string; notice?: string }>(key);
  if (cached) return cached;
  let result: { results: Place[]; provider: string; notice?: string };
  try {
    result = { results: await photonSearch(normalized, limit), provider: "Photon" };
  } catch (photonError) {
    try {
      result = {
        results: await nominatimSearch(normalized, limit),
        provider: "Nominatim",
        notice: `Photon was unavailable (${photonError instanceof Error ? photonError.message : "request failed"}); Nominatim fallback was used. Public Nominatim is not a production autocomplete service.`,
      };
    } catch (nominatimError) {
      throw new Error(`Geocoding unavailable. Photon: ${photonError instanceof Error ? photonError.message : "failed"}; Nominatim: ${nominatimError instanceof Error ? nominatimError.message : "failed"}`);
    }
  }
  await cacheSet(key, result, 86400);
  return result;
}

export async function reverseGeocode(latitude: number, longitude: number): Promise<Place> {
  const key = `safepath:reverse:${latitude.toFixed(4)}:${longitude.toFixed(4)}`;
  const cached = await cacheGet<Place>(key);
  if (cached) return cached;
  const response = await fetchWithTimeout(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=14&lat=${latitude}&lon=${longitude}`, {}, 6500);
  if (!response.ok) throw new Error(`Reverse geocoding returned ${response.status}`);
  const item = await response.json() as { place_id?: number; display_name?: string; name?: string; address?: { country_code?: string; city?: string; town?: string; state?: string } };
  if (!item.display_name) throw new Error("No address was found for these coordinates");
  const place: Place = {
    id: `nominatim-${item.place_id || "coordinate"}`,
    label: item.display_name,
    shortLabel: [item.name || item.display_name.split(",")[0], item.address?.city || item.address?.town || item.address?.state].filter(Boolean).join(", "),
    latitude,
    longitude,
    countryCode: item.address?.country_code?.toUpperCase(),
    source: "Nominatim / OpenStreetMap",
  };
  await cacheSet(key, place, 86400);
  return place;
}
