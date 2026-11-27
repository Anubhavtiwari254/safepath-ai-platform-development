import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { hazards, moderationEvents } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse } from "@/lib/server";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return errorResponse("Administrator access is required for moderation.", 403);
  const { id } = await context.params;
  const body = await request.json() as { action?: "verify" | "reject" | "restore" };
  if (!body.action || !["verify", "reject", "restore"].includes(body.action)) return errorResponse("Moderation action must be verify, reject, or restore.");
  const values = body.action === "verify" ? { verification: "verified", active: 1 } : body.action === "reject" ? { active: 0 } : { verification: "pending", active: 1 };
  const rows = await db.update(hazards).set(values).where(eq(hazards.id, id)).returning({ id: hazards.id });
  if (!rows[0]) return errorResponse("Report not found.", 404);
  await db.update(moderationEvents).set({ resolvedAt: new Date(), kind: body.action }).where(eq(moderationEvents.hazardId, id));
  return NextResponse.json({ message: `Report moderation action '${body.action}' applied.`, id });
}
