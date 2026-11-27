import { NextRequest, NextResponse } from "next/server";
import { reverseGeocode } from "@/lib/geocoding";
import { validCoordinate } from "@/lib/geo";
import { errorResponse, rateLimit } from "@/lib/server";

export async function GET(request: NextRequest) {
  const limit = await rateLimit(request, "reverse", 30, 60);
  if (!limit.allowed) return errorResponse("Reverse-geocoding rate limit reached.", 429);
  const latitude = Number(request.nextUrl.searchParams.get("lat"));
  const longitude = Number(request.nextUrl.searchParams.get("lng"));
  if (!validCoordinate(latitude, longitude)) return errorResponse("Valid latitude and longitude are required.");
  try {
    return NextResponse.json({ result: await reverseGeocode(latitude, longitude) });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Reverse geocoding failed", 502);
  }
}
