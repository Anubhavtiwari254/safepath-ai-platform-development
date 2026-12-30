import { NextRequest, NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db, isDatabaseConfigured } from "@/db";
import { hazardConfirmations, hazards } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { ensureSchema } from "@/lib/hazard-data";
import { clientKey, databaseUnavailableResponse, errorResponse, isValidUuid, rateLimit } from "@/lib/server";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isDatabaseConfigured()) return databaseUnavailableResponse("confirming reports");
  const limit = await rateLimit(request, "confirm", 20, 3600);
  if (!limit.allowed) return errorResponse("Confirmation limit reached.", 429);
  const { id } = await context.params;
  if (!isValidUuid(id)) return errorResponse("This demonstration report cannot be confirmed until PostgreSQL is configured.", 404);
  const user = await getCurrentUser();
  const visitorHash = user?.id || clientKey(request);
  try {
    await ensureSchema();
    const result = await db.transaction(async (tx) => {
      const inserted = await tx.insert(hazardConfirmations).values({ hazardId: id, userId: user?.id, visitorHash }).onConflictDoNothing().returning({ id: hazardConfirmations.id });
      if (!inserted.length) return null;
      const updated = await tx.update(hazards).set({ confirmationCount: sql`${hazards.confirmationCount} + 1` }).where(eq(hazards.id, id)).returning({ count: hazards.confirmationCount });
      return updated[0] || null;
    });
    if (!result) return errorResponse("This report was not found or you already confirmed it.", 409);
    return NextResponse.json({ confirmationCount: result.count, message: "Your independent confirmation was recorded." });
  } catch {
    return errorResponse("The report could not be confirmed. It may no longer be available.", 404);
  }
}
