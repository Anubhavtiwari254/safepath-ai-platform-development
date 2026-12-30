import { NextRequest } from "next/server";
import { errorResponse, fetchWithTimeout, rateLimit } from "@/lib/server";
import { resolveTileUrl, tileProviders } from "@/lib/tiles";

export async function GET(request: NextRequest, context: { params: Promise<{ provider: string; z: string; x: string; y: string }> }) {
  const { provider: id, z: zs, x: xs, y: ys } = await context.params;
  const provider = tileProviders().find((item) => item.id === id);
  if (!provider?.available) return errorResponse("This tile provider is not configured.", 404);
  const z = Number(zs);
  const x = Number(xs);
  const y = Number(ys);
  const max = 2 ** z;
  if (![z, x, y].every(Number.isInteger) || z < 0 || z > Math.min(provider.maxZoom, 22) || x < 0 || y < 0 || x >= max || y >= max) {
    return errorResponse("Invalid tile coordinates.", 400);
  }
  const limit = await rateLimit(request, "tiles", 900, 60);
  if (!limit.allowed) return errorResponse("Tile request limit reached.", 429);
  try {
    const upstream = await fetchWithTimeout(resolveTileUrl(provider, z, x, y), { headers: { Accept: "image/*" } }, 7000);
    if (!upstream.ok) return errorResponse(`Tile provider returned ${upstream.status}. Select another provider or try again.`, 502);
    const bytes = await upstream.arrayBuffer();
    if (bytes.byteLength > 2_000_000) return errorResponse("Tile response was unexpectedly large.", 502);
    return new Response(bytes, {
      headers: {
        "Content-Type": upstream.headers.get("content-type") || "image/png",
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return errorResponse("Tile provider unavailable. Choose OpenStreetMap or OpenTopoMap.", 502);
  }
}
