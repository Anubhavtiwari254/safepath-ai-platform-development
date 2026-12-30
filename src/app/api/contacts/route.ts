import { desc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db, isDatabaseConfigured } from "@/db";
import { trustedContacts } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { ensureSchema } from "@/lib/hazard-data";
import { databaseUnavailableResponse, errorResponse, readJson } from "@/lib/server";

function validContact(body: { name?: string; phone?: string; email?: string; methods?: string[] }) {
  const name = String(body.name || "").trim();
  const phone = String(body.phone || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const methods = Array.isArray(body.methods) ? body.methods.filter((method) => ["share", "sms", "email"].includes(method)) : [];
  if (name.length < 2 || name.length > 80) return { error: "Contact name must contain 2–80 characters." };
  if (phone && !/^[+0-9() .-]{7,25}$/.test(phone)) return { error: "Enter a valid phone number, including country code where possible." };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid contact email." };
  if (!phone && !email) return { error: "Add at least a phone number or email address." };
  if (!methods.length) return { error: "Select at least one preferred communication method." };
  if (methods.includes("sms") && !phone) return { error: "SMS preference requires a phone number." };
  if (methods.includes("email") && !email) return { error: "Email preference requires an email address." };
  return { value: { name, phone, email, methods } };
}

export async function GET() {
  if (!isDatabaseConfigured()) return databaseUnavailableResponse("trusted contacts");
  const user = await getCurrentUser();
  if (!user) return errorResponse("Sign in to manage trusted contacts.", 401);
  await ensureSchema();
  const contacts = await db.select().from(trustedContacts).where(eq(trustedContacts.userId, user.id)).orderBy(desc(trustedContacts.createdAt));
  return NextResponse.json({ contacts, notificationProviderConfigured: false, notice: "Contact preferences do not trigger automatic SMS or email. SOS uses native device sharing unless a legitimate provider is configured." });
}

export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) return databaseUnavailableResponse("saving trusted contacts");
  const user = await getCurrentUser();
  if (!user) return errorResponse("Sign in to add trusted contacts.", 401);
  const parsed = await readJson<{ name?: string; phone?: string; email?: string; methods?: string[] }>(request);
  if (!parsed.data) return errorResponse("Invalid JSON request body.");
  const valid = validContact(parsed.data);
  if (valid.error || !valid.value) return errorResponse(valid.error || "Invalid contact.");
  await ensureSchema();
  const inserted = await db.insert(trustedContacts).values({ userId: user.id, ...valid.value }).returning();
  return NextResponse.json({ contact: inserted[0], message: "Trusted contact saved." }, { status: 201 });
}
