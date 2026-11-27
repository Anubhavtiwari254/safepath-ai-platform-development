import { createHash } from "crypto";
import { and, eq, gte, lte } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { hazards } from "@/db/schema";
import { routeBounds, validCoordinate } from "@/lib/geo";
import { ensureSeedData, serializeHazard } from "@/lib/hazard-data";
import { assessRouteSafety } from "@/lib/risk-engine";
import { getRouteAlternatives, routeIdentity, type RawRoute } from "@/lib/routing";
import { cacheGet, cacheSet, errorResponse, fetchWithTimeout, rateLimit } from "@/lib/server";
import type { Coordinate, Hazard, Place, RouteResult, RoutePreference, SafetyAssessment, TravelMode } from "@/lib/types";

function validPlace(value: unknown): value is Place {
  if (!value || typeof value !== "object") return false;
  const place = value as Partial<Place>;
  return typeof place.label === "string" && validCoordinate(Number(place.latitude), Number(place.longitude));
}

async function assessWithPython(route: Coordinate[], reports: Hazard[], mode: TravelMode): Promise<{ assessment: SafetyAssessment; engine: string }> {
  const endpoint = process.env.SAFETY_ENGINE_URL;
  if (endpoint) {
    try {
      const response = await fetchWithTimeout(`${endpoint.replace(/\/$/, "")}/assess`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ route, hazards: reports, mode }),
      }, 3500);
      if (response.ok) {
        const assessment = await response.json() as SafetyAssessment;
        if (assessment.status && assessment.explanation && Array.isArray(assessment.topFactors)) return { assessment, engine: "Python FastAPI explainable engine" };
      }
    } catch { /* explicit runtime fallback below */ }
  }
  return { assessment: assessRouteSafety(route, reports, mode), engine: endpoint ? "TypeScript deterministic fallback (Python service unavailable)" : "TypeScript deterministic explainable engine" };
}

export async function POST(request: NextRequest) {
  const limit = await rateLimit(request, "route-plan", 20, 600);
  if (!limit.allowed) return errorResponse("Route-planning limit reached. Please try again in a few minutes.", 429);
  let body: { origin?: unknown; destination?: unknown; mode?: TravelMode; preference?: RoutePreference };
  try { body = await request.json(); } catch { return errorResponse("Invalid route request."); }
  const { origin, destination, mode = "walking", preference = "fastest" } = body;
  if (!validPlace(origin) || !validPlace(destination)) return errorResponse("Select valid start and destination places from search or the map.");
  if (!["walking", "cycling", "driving"].includes(mode)) return errorResponse("Travel mode must be walking, cycling, or driving.");
  if (!["fastest", "safety"].includes(preference)) return errorResponse("Route preference is invalid.");
  const normalizedOrigin = { ...origin, latitude: Number(origin.latitude), longitude: Number(origin.longitude) };
  const normalizedDestination = { ...destination, latitude: Number(destination.latitude), longitude: Number(destination.longitude) };
  if (Math.hypot(normalizedOrigin.latitude - normalizedDestination.latitude, normalizedOrigin.longitude - normalizedDestination.longitude) < 0.00005) return errorResponse("Start and destination must be different places.");

  const cacheKey = `safepath:routes:${createHash("sha256").update(`${normalizedOrigin.latitude.toFixed(5)},${normalizedOrigin.longitude.toFixed(5)}:${normalizedDestination.latitude.toFixed(5)},${normalizedDestination.longitude.toFixed(5)}:${mode}`).digest("hex")}`;
  let provider = "";
  let providerErrors: string[] = [];
  let rawRoutes = await cacheGet<RawRoute[]>(cacheKey);
  const wasCached = Boolean(rawRoutes);
  try {
    if (!rawRoutes) {
      const result = await getRouteAlternatives(normalizedOrigin, normalizedDestination, mode);
      rawRoutes = result.routes;
      provider = result.provider;
      providerErrors = result.errors;
      await cacheSet(cacheKey, rawRoutes, 600);
    }
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Routing is temporarily unavailable", 502, { fabricatedRoutes: false });
  }
  if (!rawRoutes?.length) return errorResponse("The provider returned no valid route alternatives.", 502);
  if (!provider) provider = rawRoutes[0].provider;

  await ensureSeedData();
  const allCoordinates = rawRoutes.flatMap((route) => route.geometry);
  const bounds = routeBounds(allCoordinates, 600);
  const reportRows = await db.select().from(hazards).where(and(
    eq(hazards.active, 1),
    gte(hazards.latitude, bounds.south), lte(hazards.latitude, bounds.north),
    gte(hazards.longitude, bounds.west), lte(hazards.longitude, bounds.east),
  )).limit(2500);
  const reports = reportRows.map(serializeHazard);
  const fastestRaw = [...rawRoutes].sort((a, b) => a.durationSeconds - b.durationSeconds)[0];
  const routes: RouteResult[] = await Promise.all(rawRoutes.map(async (raw, index) => {
    const { assessment, engine } = await assessWithPython(raw.geometry, reports, mode);
    return {
      id: routeIdentity(raw, index),
      label: `Route ${String.fromCharCode(65 + index)}`,
      provider: raw.provider,
      mode,
      distanceMeters: raw.distanceMeters,
      durationSeconds: raw.durationSeconds,
      geometry: raw.geometry,
      safety: assessment,
      fastest: raw === fastestRaw || (raw.distanceMeters === fastestRaw.distanceMeters && raw.durationSeconds === fastestRaw.durationSeconds),
      engine,
    };
  }));
  const fastest = routes.find((route) => route.fastest) || routes[0];
  const ranked = [...routes].sort((a, b) => {
    const aScore = a.safety.score ?? -100;
    const bScore = b.safety.score ?? -100;
    const aTimePenalty = Math.max(0, a.durationSeconds / fastest.durationSeconds - 1) * 8;
    const bTimePenalty = Math.max(0, b.durationSeconds / fastest.durationSeconds - 1) * 8;
    return preference === "safety" ? (bScore - bTimePenalty) - (aScore - aTimePenalty) : a.durationSeconds - b.durationSeconds;
  });
  const recommended = ranked[0];
  const longer = recommended.id !== fastest.id && (recommended.distanceMeters > fastest.distanceMeters * 1.3 || recommended.durationSeconds > fastest.durationSeconds * 1.25);
  return NextResponse.json({
    routes,
    recommendedRouteId: recommended.id,
    fastestRouteId: fastest.id,
    provider,
    providerErrors,
    cachedGeometry: wasCached,
    warning: longer ? `${recommended.label} is the safety-priority recommendation but takes substantially longer or covers more distance than the fastest route. Compare the trade-off before choosing.` : null,
    dataNotice: reports.some((report) => report.isDemo) ? "Route analysis includes clearly marked demonstration community reports, not live incident data." : reports.length === 0 ? "No stored reports cover this area. Numeric safety scores will not be inferred from missing data." : undefined,
    methodology: "Explainable report-weighting rules, not a trained AI model. Scores are estimates and never guarantees of safety.",
  });
}
