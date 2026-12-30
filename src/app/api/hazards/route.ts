import sharp from "sharp";
import { and, asc, desc, eq, gte, inArray, isNull, lte, or, sql, type SQL } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db, isDatabaseConfigured } from "@/db";
import { hazardPhotos, hazards, moderationEvents } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { approximateCoordinate, validCoordinate } from "@/lib/geo";
import { ensureSeedData, getDemoHazards, serializeHazard } from "@/lib/hazard-data";
import { clientKey, databaseUnavailableResponse, errorResponse, rateLimit } from "@/lib/server";
import { HAZARD_CATEGORIES, type HazardCategory } from "@/lib/types";

function buildClusters(rows: Array<{ latitude: number; longitude: number; category: string; severity: number }>, zoom: number) {
  const cell = Math.max(0.002, (180 / 2 ** zoom) * 0.32);
  const groups = new Map<string, typeof rows>();
  for (const row of rows) {
    const key = `${Math.floor(row.latitude / cell)}:${Math.floor(row.longitude / cell)}`;
    groups.set(key, [...(groups.get(key) || []), row]);
  }
  return [...groups.entries()].map(([id, group]) => ({
    id,
    latitude: group.reduce((sum, row) => sum + row.latitude, 0) / group.length,
    longitude: group.reduce((sum, row) => sum + row.longitude, 0) / group.length,
    count: group.length,
    categories: [...new Set(group.map((row) => row.category))],
    maxSeverity: Math.max(...group.map((row) => row.severity)),
  }));
}

export async function GET(request: NextRequest) {
  const limit = await rateLimit(request, "hazards-read", 180, 60);
  if (!limit.allowed) return errorResponse("Map request limit reached.", 429);

  const params = request.nextUrl.searchParams;
  const bbox = (params.get("bbox") || "").split(",").map(Number);
  if (bbox.length !== 4 || !bbox.every(Number.isFinite)) return errorResponse("bbox=west,south,east,north is required.");
  const [west, south, east, north] = bbox;
  if (south < -90 || north > 90 || south > north || west < -180 || east > 180) return errorResponse("The requested viewport is invalid.");

  const zoom = Math.max(0, Math.min(22, Number(params.get("zoom")) || 14));
  const page = Math.max(1, Number(params.get("page")) || 1);
  const pageSize = Math.max(1, Math.min(100, Number(params.get("pageSize")) || 24));
  const categories = (params.get("category") || "").split(",").filter((id): id is HazardCategory => HAZARD_CATEGORIES.some((category) => category.id === id));
  const from = params.get("from");
  const to = params.get("to");
  const minSeverity = Number(params.get("minSeverity"));
  const verification = params.get("verification");
  const reportType = params.get("reportType");

  if (!isDatabaseConfigured()) {
    const filtered = getDemoHazards().filter((item) => {
      if (item.latitude < south || item.latitude > north) return false;
      if (west <= east ? item.longitude < west || item.longitude > east : item.longitude < west && item.longitude > east) return false;
      if (categories.length && !categories.includes(item.category)) return false;
      if (from && !Number.isNaN(Date.parse(from)) && new Date(item.occurredAt) < new Date(from)) return false;
      if (to && !Number.isNaN(Date.parse(to)) && new Date(item.occurredAt) > new Date(to)) return false;
      if (minSeverity >= 1 && minSeverity <= 5 && item.severity < minSeverity) return false;
      if (["pending", "community", "verified"].includes(verification || "") && item.verification !== verification) return false;
      if (["community", "official"].includes(reportType || "") && item.reportType !== reportType) return false;
      return true;
    }).sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));

    const total = filtered.length;
    const paged = filtered.slice((page - 1) * pageSize, page * pageSize);
    const clusters = zoom < 12 ? buildClusters(filtered, zoom) : [];
    return NextResponse.json({
      hazards: paged,
      clusters,
      clustered: zoom < 12,
      pagination: { page, pageSize, total, pages: Math.max(1, Math.ceil(total / pageSize)) },
      viewport: { west, south, east, north, zoom },
      dataNotice: "Demonstration mode (DATABASE_URL not configured). Showing authored demo reports only; configure PostgreSQL to accept and persist live community reports.",
    });
  }

  try {
    await ensureSeedData();
  } catch (error) {
    return errorResponse(
      `Could not initialize database: ${error instanceof Error ? error.message : "connection error"}`,
      503,
    );
  }

  const conditions: SQL[] = [gte(hazards.latitude, south), lte(hazards.latitude, north), eq(hazards.active, 1), isNull(hazards.duplicateOfId)];
  conditions.push(west <= east ? and(gte(hazards.longitude, west), lte(hazards.longitude, east))! : or(gte(hazards.longitude, west), lte(hazards.longitude, east))!);
  if (categories.length) conditions.push(inArray(hazards.category, categories));
  if (from && !Number.isNaN(Date.parse(from))) conditions.push(gte(hazards.occurredAt, new Date(from)));
  if (to && !Number.isNaN(Date.parse(to))) conditions.push(lte(hazards.occurredAt, new Date(to)));
  if (minSeverity >= 1 && minSeverity <= 5) conditions.push(gte(hazards.severity, minSeverity));
  if (["pending", "community", "verified"].includes(verification || "")) conditions.push(eq(hazards.verification, verification!));
  if (["community", "official"].includes(reportType || "")) conditions.push(eq(hazards.reportType, reportType!));
  const where = and(...conditions);

  const [rows, countRows] = await Promise.all([
    db.select().from(hazards).where(where).orderBy(desc(hazards.occurredAt), asc(hazards.id)).limit(pageSize).offset((page - 1) * pageSize),
    db.select({ count: sql<number>`count(*)::int` }).from(hazards).where(where),
  ]);
  let clusters: ReturnType<typeof buildClusters> = [];
  if (zoom < 12) {
    const clusterRows = await db.select({ latitude: hazards.latitude, longitude: hazards.longitude, category: hazards.category, severity: hazards.severity }).from(hazards).where(where).limit(2500);
    clusters = buildClusters(clusterRows, zoom);
  }
  const total = countRows[0]?.count || 0;
  return NextResponse.json({
    hazards: rows.map(serializeHazard),
    clusters,
    clustered: zoom < 12,
    pagination: { page, pageSize, total, pages: Math.max(1, Math.ceil(total / pageSize)) },
    viewport: { west, south, east, north, zoom },
    dataNotice: rows.some((row) => row.source === "seed-demonstration") ? "Includes authored demonstration reports for product evaluation; these are not a live incident feed." : undefined,
  });
}

export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) return databaseUnavailableResponse("submitting reports");
  const limit = await rateLimit(request, "hazard-submit", 6, 3600);
  if (!limit.allowed) return errorResponse("Submission limit reached. You can submit more reports after an hour.", 429);
  if (!request.headers.get("content-type")?.includes("multipart/form-data")) return errorResponse("Submit report fields as multipart form data.");
  let form: FormData;
  try { form = await request.formData(); } catch { return errorResponse("The report form could not be read."); }
  const category = String(form.get("category") || "") as HazardCategory;
  const description = String(form.get("description") || "").trim();
  const latitude = approximateCoordinate(Number(form.get("latitude")));
  const longitude = approximateCoordinate(Number(form.get("longitude")));
  const address = String(form.get("address") || "").trim().slice(0, 300);
  const occurredAt = new Date(String(form.get("occurredAt") || ""));
  const severity = Number(form.get("severity"));
  if (!HAZARD_CATEGORIES.some((item) => item.id === category)) return errorResponse("Choose a valid incident category.");
  if (description.length < 20 || description.length > 1200) return errorResponse("Description must contain 20–1,200 characters with useful, observable detail.");
  if (!validCoordinate(latitude, longitude)) return errorResponse("Choose a valid map location.");
  if (!Number.isInteger(severity) || severity < 1 || severity > 5) return errorResponse("Severity must be between 1 and 5.");
  if (Number.isNaN(occurredAt.getTime()) || occurredAt.getTime() > Date.now() + 900000 || occurredAt.getTime() < Date.now() - 5 * 365 * 86400000) return errorResponse("Incident date must be within the last five years and not in the future.");

  try {
    await ensureSeedData();
  } catch (error) {
    return errorResponse(`Database unavailable: ${error instanceof Error ? error.message : "connection error"}`, 503);
  }

  const fingerprint = `${category}:${latitude.toFixed(3)}:${longitude.toFixed(3)}:${occurredAt.toISOString().slice(0, 10)}`;
  const duplicates = await db.select({ id: hazards.id }).from(hazards).where(and(eq(hazards.fingerprint, fingerprint), eq(hazards.active, 1))).limit(1);
  if (duplicates.length) return errorResponse("A similar report already exists for this category, approximate location, and date. Confirm the existing report instead.", 409, { existingHazardId: duplicates[0].id });

  let photoBase64: string | null = null;
  const photo = form.get("photo");
  if (photo instanceof File && photo.size > 0) {
    if (photo.size > 5 * 1024 * 1024) return errorResponse("Photographs must be 5 MB or smaller.");
    if (!["image/jpeg", "image/png", "image/webp"].includes(photo.type)) return errorResponse("Only JPEG, PNG, or WebP photographs are accepted.");
    try {
      const input = Buffer.from(await photo.arrayBuffer());
      // Decoding validates the actual image; re-encoding strips EXIF/GPS metadata.
      const output = await sharp(input, { limitInputPixels: 25_000_000 })
        .rotate()
        .resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 72 })
        .toBuffer();
      photoBase64 = output.toString("base64");
    } catch {
      return errorResponse("The photograph could not be decoded safely. Choose a valid JPEG, PNG, or WebP image.");
    }
  }

  const user = await getCurrentUser();
  const report = await db.transaction(async (tx) => {
    const inserted = await tx.insert(hazards).values({
      category, description, latitude, longitude, address, occurredAt, severity,
      verification: "pending", reportType: "community", confirmationCount: 0,
      source: "community", fingerprint, photoPath: photoBase64 ? "db" : null, reporterId: user?.id,
    }).returning();
    const created = inserted[0];
    if (photoBase64) {
      await tx.insert(hazardPhotos).values({
        hazardId: created.id,
        contentType: "image/webp",
        data: photoBase64,
      });
    }
    await tx.insert(moderationEvents).values({
      hazardId: created.id,
      kind: "review_requested",
      message: `New ${category} report queued for moderator review. Submission key ${clientKey(request).slice(0, 8)}; no reporter contact details stored.`,
    });
    return created;
  });

  return NextResponse.json({
    report: serializeHazard(report),
    message: "Report saved with pending verification. It is now visible as an unverified community report and eligible for confidence-weighted route analysis.",
    notification: "A durable administrator review event was created; no external notification delivery is claimed.",
  }, { status: 201 });
}
