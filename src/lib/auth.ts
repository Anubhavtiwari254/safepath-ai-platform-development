import { createHash, randomBytes, scrypt as nodeScrypt, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { cookies, headers } from "next/headers";
import { and, eq, gt } from "drizzle-orm";
import { db, isDatabaseConfigured } from "@/db";
import { sessions, users } from "@/db/schema";
import { ensureSchema } from "@/lib/hazard-data";

const scrypt = promisify(nodeScrypt);
const SESSION_COOKIE = "safepath_session";
const SESSION_DAYS = 30;

async function isSecureRequest() {
  if (process.env.VERCEL === "1") return true;
  try {
    const headerStore = await headers();
    const proto = headerStore.get("x-forwarded-proto")?.split(",")[0]?.trim();
    if (proto === "https") return true;
    if (proto === "http") return false;
  } catch { /* fallback below */ }
  return process.env.NODE_ENV === "production";
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [algorithm, salt, expectedHex] = stored.split("$");
  if (algorithm !== "scrypt" || !salt || !expectedHex) return false;
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(expectedHex, "hex");
  return expected.length === derived.length && timingSafeEqual(expected, derived);
}

export const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

export type SessionUser = { id: string; name: string; email: string; role: string; countryCode: string };

export async function getCurrentUser(): Promise<SessionUser | null> {
  if (!isDatabaseConfigured()) return null;
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    await ensureSchema();
    const rows = await db
      .select({ id: users.id, name: users.name, email: users.email, role: users.role, countryCode: users.countryCode })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.tokenHash, tokenHash(token)), gt(sessions.expiresAt, new Date())))
      .limit(1);
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

export async function createSession(userId: string) {
  await ensureSchema();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000);
  await db.insert(sessions).values({ userId, tokenHash: tokenHash(token), expiresAt });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: await isSecureRequest(),
    sameSite: "lax",
    expires: expiresAt,
    path: "/",
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token && isDatabaseConfigured()) {
    try {
      await ensureSchema();
      await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash(token)));
    } catch { /* clear cookie regardless */ }
  }
  jar.set(SESSION_COOKIE, "", { httpOnly: true, expires: new Date(0), path: "/" });
}
