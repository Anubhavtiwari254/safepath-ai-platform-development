import { desc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db, isDatabaseConfigured } from "@/db";
import { emergencyShares, hazards, savedRoutes, trustedContacts, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { ensureSchema, serializeHazard } from "@/lib/hazard-data";
import { databaseUnavailableResponse, errorResponse, readJson } from "@/lib/server";

export async function GET() {
  const databaseConfigured = isDatabaseConfigured();
  if (!databaseConfigured) return NextResponse.json({ user: null, databaseConfigured: false });
  try {
    await ensureSchema();
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ user: null, databaseConfigured: true });
    const [contacts, routes, reports, shares] = await Promise.all([
      db.select().from(trustedContacts).where(eq(trustedContacts.userId, user.id)).orderBy(desc(trustedContacts.createdAt)),
      db.select().from(savedRoutes).where(eq(savedRoutes.userId, user.id)).orderBy(desc(savedRoutes.createdAt)).limit(100),
      db.select().from(hazards).where(eq(hazards.reporterId, user.id)).orderBy(desc(hazards.createdAt)).limit(100),
      db.select({ id: emergencyShares.id, createdAt: emergencyShares.createdAt, updatedAt: emergencyShares.updatedAt, expiresAt: emergencyShares.expiresAt, revokedAt: emergencyShares.revokedAt, countryCode: emergencyShares.countryCode }).from(emergencyShares).where(eq(emergencyShares.userId, user.id)).orderBy(desc(emergencyShares.createdAt)).limit(30),
    ]);
    return NextResponse.json({ user, databaseConfigured: true, contacts, routes, reports: reports.map(serializeHazard), shares });
  } catch (error) {
    return errorResponse(`Database unavailable: ${error instanceof Error ? error.message : "connection error"}`, 503);
  }
}

export async function PATCH(request: NextRequest) {
  if (!isDatabaseConfigured()) return databaseUnavailableResponse("updating your profile");
  const user = await getCurrentUser();
  if (!user) return errorResponse("Sign in required.", 401);
  const parsed = await readJson<{ name?: string; countryCode?: string }>(request);
  if (!parsed.data) return errorResponse("Invalid JSON request body.");
  const name = String(parsed.data.name || user.name).trim();
  const countryCode = String(parsed.data.countryCode || "").trim().toUpperCase();
  if (name.length < 2 || name.length > 80 || (countryCode && !/^[A-Z]{2}$/.test(countryCode))) return errorResponse("Enter a valid name and two-letter country code.");
  const updated = await db.update(users).set({ name, countryCode }).where(eq(users.id, user.id)).returning({ id: users.id, name: users.name, email: users.email, role: users.role, countryCode: users.countryCode });
  return NextResponse.json({ user: updated[0], message: "Profile and emergency region preference updated." });
}
