import { NextResponse } from "next/server";
import { tileProviders } from "@/lib/tiles";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    defaultProvider: process.env.TILE_PROVIDER || "carto",
    providers: tileProviders().map(({ url: _url, ...provider }) => provider),
    routing: {
      primary: process.env.ROUTING_PRIMARY || "automatic by travel mode",
      openRouteServiceConfigured: Boolean(process.env.OPENROUTE_SERVICE_API_KEY),
      available: ["OSRM (driving)", "Valhalla (walking, cycling, driving)", ...(process.env.OPENROUTE_SERVICE_API_KEY ? ["OpenRouteService"] : [])],
    },
    cache: process.env.REDIS_URL ? "Redis with local fallback" : "Local process cache (configure REDIS_URL for shared production caching)",
  });
}
