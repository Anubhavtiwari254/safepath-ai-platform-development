import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { db, isDatabaseConfigured } from "@/db";
import { emergencyShares } from "@/db/schema";
import { getCurrentUser, tokenHash } from "@/lib/auth";
import { emergencyNumbers } from "@/lib/emergency";
import { validCoordinate } from "@/lib/geo";
import { ensureSchema } from "@/lib/hazard-data";
import { databaseUnavailableResponse, errorResponse, getPublicOrigin, rateLimit, readJson } from "@/lib/server";

export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) return databaseUnavailableResponse("emergency location sharing");
  const limit = await rateLimit(request, "sos-share", 12, 3600);
  if (!limit.allowed) return errorResponse("Emergency sharing creation limit reached.", 429);
  const parsed = await readJson<{ latitude?: number; longitude?: number; accuracy?: number; countryCode?: string; durationMinutes?: number; consent?: boolean }>(request);
  if (!parsed.data) return errorResponse("Invalid JSON request body.");
  const body = parsed.data;
  const latitude = Number(body.latitude);
  const longitude = Number(body.longitude);
  if (body.consent !== true) return errorResponse("Explicit location-sharing consent is required.");
  if (!validCoordinate(latitude, longitude)) return errorResponse("A valid current location is required.");
  const durationMinutes = [15, 30, 60].includes(Number(body.durationMinutes)) ? Number(body.durationMinutes) : 30;
  try {
    await ensureSchema();
  } catch (error) {
    return errorResponse(`Database unavailable: ${error instanceof Error ? error.message : "connection error"}`, 503);
  }
  const user = await getCurrentUser();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + durationMinutes * 60000);
  const countryCode = String(body.countryCode || user?.countryCode || "").toUpperCase().slice(0, 2);
  const rows = await db.insert(emergencyShares).values({
    userId: user?.id,
    tokenHash: tokenHash(token),
    latitude,
    longitude,
    accuracy: Math.max(0, Math.min(10000, Number(body.accuracy) || 0)),
    countryCode,
    expiresAt,
  }).returning({ id: emergencyShares.id, expiresAt: emergencyShares.expiresAt });
  return NextResponse.json({
    id: rows[0].id,
    token,
    url: `${getPublicOrigin(request)}/share/${token}`,
    expiresAt: rows[0].expiresAt,
    emergency: emergencyNumbers(countryCode),
    delivery: { automaticNotificationsSent: false, mechanism: "native-share-or-manual-copy", message: "A secure link was created. No SMS or email was sent automatically; use native sharing or copy the link to send it yourself." },
    warning: "SafePath AI is not a replacement for emergency services. Contact local emergency services directly if anyone is in immediate danger.",
  }, { status: 201 });
}
