import { desc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db, isDatabaseConfigured } from "@/db";
import { savedRoutes } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { ensureSchema } from "@/lib/hazard-data";
import { databaseUnavailableResponse, errorResponse, readJson } from "@/lib/server";
import type { RouteResult } from "@/lib/types";

export async function GET() {
  if (!isDatabaseConfigured()) return databaseUnavailableResponse("saved journeys");
  const user = await getCurrentUser();
  if (!user) return errorResponse("Sign in to view saved journeys.", 401);
  await ensureSchema();
  const routes = await db.select().from(savedRoutes).where(eq(savedRoutes.userId, user.id)).orderBy(desc(savedRoutes.createdAt)).limit(100);
  return NextResponse.json({ routes });
}

export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) return databaseUnavailableResponse("saving journeys");
  const user = await getCurrentUser();
  if (!user) return errorResponse("Sign in to save this journey, or export it without an account.", 401);
  const parsed = await readJson<{ route?: RouteResult; originLabel?: string; destinationLabel?: string; name?: string; preference?: "fastest" | "safety" }>(request);
  if (!parsed.data) return errorResponse("Invalid JSON request body.");
  const body = parsed.data;
  const route = body.route;
  if (!route?.id || !Array.isArray(route.geometry) || route.geometry.length < 2 || !route.provider || !route.safety) return errorResponse("A valid planned route is required.");
  const originLabel = String(body.originLabel || "").trim().slice(0, 300);
  const destinationLabel = String(body.destinationLabel || "").trim().slice(0, 300);
  if (!originLabel || !destinationLabel) return errorResponse("Origin and destination labels are required.");
  const name = String(body.name || `${originLabel.split(",")[0]} → ${destinationLabel.split(",")[0]}`).trim().slice(0, 140);
  await ensureSchema();
  const rows = await db.insert(savedRoutes).values({ userId: user.id, name, originLabel, destinationLabel, mode: route.mode, preference: body.preference === "fastest" ? "fastest" : "safety", selectedRouteId: route.id, route }).returning();
  return NextResponse.json({ route: rows[0], message: "Journey and its current safety explanation saved to your dashboard." }, { status: 201 });
}
