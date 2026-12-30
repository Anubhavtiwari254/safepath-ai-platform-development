import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db, isDatabaseConfigured } from "@/db";
import { hazards, moderationEvents } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { databaseUnavailableResponse, errorResponse, isValidUuid, readJson } from "@/lib/server";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isDatabaseConfigured()) return databaseUnavailableResponse("moderation");
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return errorResponse("Administrator access is required for moderation.", 403);
  const { id } = await context.params;
  if (!isValidUuid(id)) return errorResponse("Report not found.", 404);
  const parsed = await readJson<{ action?: "verify" | "reject" | "restore" }>(request);
  if (!parsed.data) return errorResponse("Invalid JSON request body.");
  const body = parsed.data;
  if (!body.action || !["verify", "reject", "restore"].includes(body.action)) return errorResponse("Moderation action must be verify, reject, or restore.");
  const values = body.action === "verify" ? { verification: "verified", active: 1 } : body.action === "reject" ? { active: 0 } : { verification: "pending", active: 1 };
  const rows = await db.update(hazards).set(values).where(eq(hazards.id, id)).returning({ id: hazards.id });
  if (!rows[0]) return errorResponse("Report not found.", 404);
  await db.update(moderationEvents).set({ resolvedAt: new Date(), kind: body.action }).where(eq(moderationEvents.hazardId, id));
  return NextResponse.json({ message: `Report moderation action '${body.action}' applied.`, id });
}
