import { NextRequest, NextResponse } from "next/server";
import { searchPlaces } from "@/lib/geocoding";
import { errorResponse, rateLimit } from "@/lib/server";

export async function GET(request: NextRequest) {
  const limit = await rateLimit(request, "geocode", 60, 60);
  if (!limit.allowed) return errorResponse("Search rate limit reached. Please wait a minute.", 429);
  const query = request.nextUrl.searchParams.get("q")?.trim() || "";
  if (query.length < 2 || query.length > 180) return NextResponse.json({ results: [], provider: "none" });
  try {
    const result = await searchPlaces(query, Math.min(8, Number(request.nextUrl.searchParams.get("limit")) || 6));
    return NextResponse.json(result, { headers: { "Cache-Control": "private, max-age=300" } });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Place search is temporarily unavailable", 502);
  }
}
