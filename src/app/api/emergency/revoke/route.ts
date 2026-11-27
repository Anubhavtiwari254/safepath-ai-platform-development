import { and, eq, isNull } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { emergencyShares } from "@/db/schema";
import { getCurrentUser, tokenHash } from "@/lib/auth";
import { errorResponse } from "@/lib/server";

export async function POST(request: NextRequest) {
  const body = await request.json() as { token?: string; id?: string };
  const user = await getCurrentUser();
  if (body.id && !user) return errorResponse("Sign in as the share owner to revoke by ID, or use the original anonymous sharing token.", 401);
  let shareId = body.id;
  if (!shareId && body.token) {
    const rows = await db.select({ id: emergencyShares.id, userId: emergencyShares.userId }).from(emergencyShares).where(eq(emergencyShares.tokenHash, tokenHash(body.token))).limit(1);
    if (!rows[0]) return errorResponse("Sharing link not found.", 404);
    if (rows[0].userId && rows[0].userId !== user?.id) return errorResponse("Only the signed-in owner can revoke this share.", 403);
    shareId = rows[0].id;
  }
  if (!shareId) return errorResponse("A sharing token or owned share ID is required.");
  const condition = body.id && user
    ? and(eq(emergencyShares.id, shareId), eq(emergencyShares.userId, user.id), isNull(emergencyShares.revokedAt))
    : and(eq(emergencyShares.id, shareId), isNull(emergencyShares.revokedAt));
  const rows = await db.update(emergencyShares).set({ revokedAt: new Date() }).where(condition).returning({ id: emergencyShares.id });
  if (!rows[0]) return errorResponse("The share was not found, was already revoked, or you are not its owner.", 403);
  return NextResponse.json({ revoked: true, message: "Location sharing was revoked. The previous link no longer returns coordinates." });
}
