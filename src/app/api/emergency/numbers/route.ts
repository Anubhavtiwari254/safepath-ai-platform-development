import { NextRequest, NextResponse } from "next/server";
import { emergencyDirectory, emergencyNumbers } from "@/lib/emergency";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("country") || "";
  return NextResponse.json({ emergency: emergencyNumbers(code), directory: emergencyDirectory, source: "Maintained configurable SafePath starter directory; verify against official local guidance before travel." });
}
