import { and, eq, gt, isNull } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db, isDatabaseConfigured } from "@/db";
import { emergencyShares } from "@/db/schema";
import { getCurrentUser, tokenHash } from "@/lib/auth";
import { validCoordinate } from "@/lib/geo";
import { ensureSchema } from "@/lib/hazard-data";
import { databaseUnavailableResponse, errorResponse, rateLimit, readJson } from "@/lib/server";

export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) return databaseUnavailableResponse("live location updates");
  const limit = await rateLimit(request, "sos-update", 180, 3600);
  if (!limit.allowed) return errorResponse("Location update limit reached.", 429);
  const parsed = await readJson<{ token?: string; latitude?: number; longitude?: number; accuracy?: number }>(request);
  if (!parsed.data) return errorResponse("Invalid JSON request body.");
  const body = parsed.data;
  if (!body.token || !validCoordinate(Number(body.latitude), Number(body.longitude))) return errorResponse("A valid token and coordinates are required.");
  await ensureSchema();
  const user = await getCurrentUser();
  const existing = await db.select({ userId: emergencyShares.userId }).from(emergencyShares).where(eq(emergencyShares.tokenHash, tokenHash(body.token))).limit(1);
  if (!existing[0]) return errorResponse("Share not found.", 404);
  if (existing[0].userId && existing[0].userId !== user?.id) return errorResponse("Only the signed-in owner can update this share.", 403);
  const rows = await db.update(emergencyShares).set({ latitude: Number(body.latitude), longitude: Number(body.longitude), accuracy: Math.max(0, Number(body.accuracy) || 0), updatedAt: new Date() }).where(and(eq(emergencyShares.tokenHash, tokenHash(body.token)), isNull(emergencyShares.revokedAt), gt(emergencyShares.expiresAt, new Date()))).returning({ updatedAt: emergencyShares.updatedAt });
  if (!rows[0]) return errorResponse("This share has expired or was revoked.", 410);
  return NextResponse.json({ updated: true, updatedAt: rows[0].updatedAt });
}
