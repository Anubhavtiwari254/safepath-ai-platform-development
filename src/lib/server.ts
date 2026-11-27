import { createHash } from "crypto";
import Redis from "ioredis";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const globalCache = globalThis as typeof globalThis & {
  __safepathRedis?: Redis;
  __safepathMemory?: Map<string, { value: string; expires: number }>;
  __safepathLimits?: Map<string, { count: number; expires: number }>;
};

const memory = globalCache.__safepathMemory ?? new Map<string, { value: string; expires: number }>();
const limits = globalCache.__safepathLimits ?? new Map<string, { count: number; expires: number }>();
globalCache.__safepathMemory = memory;
globalCache.__safepathLimits = limits;

function redis() {
  if (!process.env.REDIS_URL) return null;
  if (!globalCache.__safepathRedis) {
    globalCache.__safepathRedis = new Redis(process.env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 1500,
    });
    globalCache.__safepathRedis.on("error", () => undefined);
  }
  return globalCache.__safepathRedis;
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const client = redis();
  if (client) {
    try {
      if (client.status === "wait") await client.connect();
      const value = await client.get(key);
      if (value) return JSON.parse(value) as T;
    } catch { /* local fallback */ }
  }
  const hit = memory.get(key);
  if (!hit || hit.expires < Date.now()) {
    memory.delete(key);
    return null;
  }
  return JSON.parse(hit.value) as T;
}

export async function cacheSet(key: string, value: unknown, ttlSeconds: number) {
  const serialized = JSON.stringify(value);
  const client = redis();
  if (client) {
    try {
      if (client.status === "wait") await client.connect();
      await client.set(key, serialized, "EX", ttlSeconds);
      return;
    } catch { /* local fallback */ }
  }
  memory.set(key, { value: serialized, expires: Date.now() + ttlSeconds * 1000 });
  if (memory.size > 600) {
    for (const [entryKey, entry] of memory) if (entry.expires < Date.now()) memory.delete(entryKey);
  }
}

export function clientKey(request: NextRequest): string {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";
  return createHash("sha256").update(ip).digest("hex").slice(0, 20);
}

export async function rateLimit(request: NextRequest, bucket: string, maximum: number, windowSeconds: number) {
  const key = `safepath:rate:${bucket}:${clientKey(request)}`;
  const client = redis();
  if (client) {
    try {
      if (client.status === "wait") await client.connect();
      const count = await client.incr(key);
      if (count === 1) await client.expire(key, windowSeconds);
      return { allowed: count <= maximum, remaining: Math.max(0, maximum - count) };
    } catch { /* local fallback */ }
  }
  const current = limits.get(key);
  if (!current || current.expires < Date.now()) {
    limits.set(key, { count: 1, expires: Date.now() + windowSeconds * 1000 });
    return { allowed: true, remaining: maximum - 1 };
  }
  current.count += 1;
  return { allowed: current.count <= maximum, remaining: Math.max(0, maximum - current.count) };
}

export function errorResponse(message: string, status = 400, details?: unknown) {
  return NextResponse.json({ error: message, details }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: { "User-Agent": "SafePathAI/1.0 (community safety development; respectful API usage)", ...(init.headers || {}) },
    });
  } finally {
    clearTimeout(timer);
  }
}
