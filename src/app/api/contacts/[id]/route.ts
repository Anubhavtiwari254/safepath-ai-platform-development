import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db, isDatabaseConfigured } from "@/db";
import { trustedContacts } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { databaseUnavailableResponse, errorResponse, isValidUuid, readJson } from "@/lib/server";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isDatabaseConfigured()) return databaseUnavailableResponse("updating trusted contacts");
  const user = await getCurrentUser();
  if (!user) return errorResponse("Sign in required.", 401);
  const { id } = await context.params;
  if (!isValidUuid(id)) return errorResponse("Contact not found.", 404);
  const parsed = await readJson<{ name?: string; phone?: string; email?: string; methods?: string[] }>(request);
  if (!parsed.data) return errorResponse("Invalid JSON request body.");
  const body = parsed.data;
  const name = String(body.name || "").trim();
  const phone = String(body.phone || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const methods = Array.isArray(body.methods) ? body.methods.filter((method: string) => ["share", "sms", "email"].includes(method)) : [];
  if (name.length < 2 || (!phone && !email) || !methods.length) return errorResponse("A name, contact detail, and preferred method are required.");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return errorResponse("Enter a valid email.");
  if (phone && !/^[+0-9() .-]{7,25}$/.test(phone)) return errorResponse("Enter a valid phone number.");
  const rows = await db.update(trustedContacts).set({ name, phone, email, methods }).where(and(eq(trustedContacts.id, id), eq(trustedContacts.userId, user.id))).returning();
  if (!rows[0]) return errorResponse("Contact not found.", 404);
  return NextResponse.json({ contact: rows[0], message: "Contact updated." });
}

export async function DELETE(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isDatabaseConfigured()) return databaseUnavailableResponse("removing trusted contacts");
  const user = await getCurrentUser();
  if (!user) return errorResponse("Sign in required.", 401);
  const { id } = await context.params;
  if (!isValidUuid(id)) return errorResponse("Contact not found.", 404);
  const rows = await db.delete(trustedContacts).where(and(eq(trustedContacts.id, id), eq(trustedContacts.userId, user.id))).returning({ id: trustedContacts.id });
  if (!rows[0]) return errorResponse("Contact not found.", 404);
  return NextResponse.json({ message: "Trusted contact removed." });
}
