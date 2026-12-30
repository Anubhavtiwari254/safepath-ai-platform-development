import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db, isDatabaseConfigured } from "@/db";
import { users } from "@/db/schema";
import { createSession, destroySession, getCurrentUser, hashPassword, verifyPassword } from "@/lib/auth";
import { ensureSchema } from "@/lib/hazard-data";
import { databaseUnavailableResponse, errorResponse, rateLimit, readJson } from "@/lib/server";

export async function GET(_request: NextRequest, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  if (action !== "me") return errorResponse("Unknown authentication action.", 404);
  return NextResponse.json({ user: await getCurrentUser(), databaseConfigured: isDatabaseConfigured() });
}

export async function POST(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  if (action === "logout") {
    await destroySession();
    return NextResponse.json({ message: "Signed out." });
  }
  if (!isDatabaseConfigured()) return databaseUnavailableResponse("accounts");
  const limit = await rateLimit(request, `auth-${action}`, 12, 900);
  if (!limit.allowed) return errorResponse("Too many authentication attempts. Try again later.", 429);
  const parsed = await readJson<{ email?: string; password?: string; name?: string; countryCode?: string }>(request);
  if (!parsed.data) return errorResponse("Invalid credentials payload.");
  const body = parsed.data;
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return errorResponse("Enter a valid email address.");

  try {
    await ensureSchema();
  } catch (error) {
    return errorResponse(`Database unavailable: ${error instanceof Error ? error.message : "connection error"}`, 503);
  }

  if (action === "register") {
    const name = String(body.name || "").trim();
    if (name.length < 2 || name.length > 80) return errorResponse("Name must contain 2–80 characters.");
    if (password.length < 10 || password.length > 128 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) return errorResponse("Password must be 10–128 characters and include a letter and a number.");
    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing.length) return errorResponse("An account already uses this email address.", 409);
    const inserted = await db.insert(users).values({ name, email, passwordHash: await hashPassword(password), countryCode: String(body.countryCode || "").toUpperCase().slice(0, 2) }).returning({ id: users.id, name: users.name, email: users.email, role: users.role, countryCode: users.countryCode });
    await createSession(inserted[0].id);
    return NextResponse.json({ user: inserted[0], message: "Account created. Your password is stored only as a salted scrypt hash." }, { status: 201 });
  }
  if (action === "login") {
    const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const valid = rows[0] ? await verifyPassword(password, rows[0].passwordHash) : false;
    if (!rows[0] || !valid) return errorResponse("Email or password is incorrect.", 401);
    await createSession(rows[0].id);
    return NextResponse.json({ user: { id: rows[0].id, name: rows[0].name, email: rows[0].email, role: rows[0].role, countryCode: rows[0].countryCode }, message: "Signed in securely." });
  }
  return errorResponse("Unknown authentication action.", 404);
}
