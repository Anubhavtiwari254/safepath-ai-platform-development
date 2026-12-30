import { readFile } from "fs/promises";
import path from "path";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db, isDatabaseConfigured } from "@/db";
import { hazardPhotos, hazards } from "@/db/schema";
import { ensureSchema } from "@/lib/hazard-data";
import { errorResponse, isValidUuid } from "@/lib/server";

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isDatabaseConfigured()) return errorResponse("Database storage is not configured.", 404);
  const { id } = await context.params;
  if (!isValidUuid(id)) return errorResponse("No photograph is attached.", 404);

  try {
    await ensureSchema();
    const dbPhotos = await db
      .select({ contentType: hazardPhotos.contentType, data: hazardPhotos.data })
      .from(hazardPhotos)
      .where(eq(hazardPhotos.hazardId, id))
      .limit(1);

    if (dbPhotos[0]?.data) {
      const bytes = Buffer.from(dbPhotos[0].data, "base64");
      return new Response(bytes, {
        headers: {
          "Content-Type": dbPhotos[0].contentType || "image/webp",
          "Content-Disposition": "inline",
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "public, max-age=3600",
        },
      });
    }

    const rows = await db.select({ photoPath: hazards.photoPath }).from(hazards).where(eq(hazards.id, id)).limit(1);
    const filename = rows[0]?.photoPath;
    if (!filename || !/^[a-f0-9-]+\.webp$/.test(filename)) return errorResponse("No photograph is attached.", 404);
    const bytes = await readFile(path.join(process.cwd(), "data", "uploads", filename));
    return new Response(bytes, {
      headers: {
        "Content-Type": "image/webp",
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return errorResponse("The photograph is not available.", 404);
  }
}
