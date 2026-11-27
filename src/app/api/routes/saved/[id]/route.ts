import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { savedRoutes } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse } from "@/lib/server";

export async function DELETE(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return errorResponse("Sign in required.", 401);
  const { id } = await context.params;
  const rows = await db.delete(savedRoutes).where(and(eq(savedRoutes.id, id), eq(savedRoutes.userId, user.id))).returning({ id: savedRoutes.id });
  if (!rows[0]) return errorResponse("Saved journey not found.", 404);
  return NextResponse.json({ message: "Saved journey deleted." });
}
