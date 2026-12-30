import { and, eq, gt, isNull } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db, isDatabaseConfigured } from "@/db";
import { emergencyShares } from "@/db/schema";
import { tokenHash } from "@/lib/auth";
import { emergencyNumbers } from "@/lib/emergency";
import { ensureSchema } from "@/lib/hazard-data";
import { databaseUnavailableResponse, errorResponse } from "@/lib/server";

export async function GET(_request: NextRequest, context: { params: Promise<{ token: string }> }) {
  if (!isDatabaseConfigured()) return databaseUnavailableResponse("viewing shared locations");
  const { token } = await context.params;
  if (token.length < 32 || token.length > 100) return errorResponse("Invalid sharing token.", 400);
  await ensureSchema();
  const rows = await db.select({ latitude: emergencyShares.latitude, longitude: emergencyShares.longitude, accuracy: emergencyShares.accuracy, countryCode: emergencyShares.countryCode, updatedAt: emergencyShares.updatedAt, expiresAt: emergencyShares.expiresAt }).from(emergencyShares).where(and(eq(emergencyShares.tokenHash, tokenHash(token)), isNull(emergencyShares.revokedAt), gt(emergencyShares.expiresAt, new Date()))).limit(1);
  if (!rows[0]) return errorResponse("This location link is invalid, expired, or revoked.", 410);
  return NextResponse.json({ location: rows[0], emergency: emergencyNumbers(rows[0].countryCode), privacy: "Only the latest consented location is returned. No public permanent URL or location history is available.", warning: "SafePath AI is not a replacement for emergency services." }, { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
