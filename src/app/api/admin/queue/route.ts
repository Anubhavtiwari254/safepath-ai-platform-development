import { desc, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, isDatabaseConfigured } from "@/db";
import { hazards, moderationEvents } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { ensureSchema, serializeHazard } from "@/lib/hazard-data";
import { databaseUnavailableResponse, errorResponse } from "@/lib/server";

export async function GET() {
  if (!isDatabaseConfigured()) return databaseUnavailableResponse("moderation");
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return errorResponse("Administrator access is required.", 403);
  await ensureSchema();
  const rows = await db.select({ event: moderationEvents, report: hazards }).from(moderationEvents).innerJoin(hazards, eq(hazards.id, moderationEvents.hazardId)).where(isNull(moderationEvents.resolvedAt)).orderBy(desc(moderationEvents.createdAt)).limit(100);
  return NextResponse.json({ queue: rows.map((row) => ({ event: row.event, report: serializeHazard(row.report) })), notice: "Verification is a moderator assertion about report quality, not a guarantee that a location is safe." });
}
