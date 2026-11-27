import { readFile } from "fs/promises";
import path from "path";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { hazards } from "@/db/schema";
import { errorResponse } from "@/lib/server";

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const rows = await db.select({ photoPath: hazards.photoPath }).from(hazards).where(eq(hazards.id, id)).limit(1);
  const filename = rows[0]?.photoPath;
  if (!filename || !/^[a-f0-9-]+\.webp$/.test(filename)) return errorResponse("No photograph is attached.", 404);
  try {
    const bytes = await readFile(path.join(process.cwd(), "data", "uploads", filename));
    return new Response(bytes, { headers: { "Content-Type": "image/webp", "Content-Disposition": "inline", "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=3600" } });
  } catch {
    return errorResponse("The photograph is not available.", 404);
  }
}
