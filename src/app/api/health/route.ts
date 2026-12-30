import { db, isDatabaseConfigured } from "@/db";
import { ensureSchema } from "@/lib/hazard-data";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const databaseConfigured = isDatabaseConfigured();
  const base = {
    databaseConfigured,
    databaseConnected: false,
    schemaReady: false,
    redisConfigured: Boolean(process.env.REDIS_URL),
    pythonEngineConfigured: Boolean(process.env.SAFETY_ENGINE_URL),
    tileProvider: process.env.TILE_PROVIDER || "carto",
    routing: {
      primary: process.env.ROUTING_PRIMARY || "automatic",
      openRouteServiceConfigured: Boolean(process.env.OPENROUTE_SERVICE_API_KEY),
    },
  };

  if (!databaseConfigured) {
    return Response.json({
      ok: true,
      mode: "demo-readonly",
      ...base,
      notice: "DATABASE_URL is not configured. Route planning, maps, geocoding, and demo hazard browsing work; accounts, saved journeys, reporting, and SOS links require PostgreSQL.",
    });
  }

  try {
    await db.execute(sql`select 1`);
    base.databaseConnected = true;
    await ensureSchema();
    base.schemaReady = true;
    return Response.json({ ok: true, mode: "full", ...base });
  } catch (error) {
    return Response.json(
      {
        ok: false,
        mode: "degraded",
        ...base,
        error: error instanceof Error ? error.message : "Database connection failed",
      },
      { status: 503 },
    );
  }
}
