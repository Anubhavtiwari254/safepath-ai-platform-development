import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
  __arenaNextJsPostgresqlDb?: NodePgDatabase;
};

export function getDatabaseUrl(): string | null {
  const raw = (process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_URL_NON_POOLING || "").trim();
  return raw || null;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(getDatabaseUrl());
}

function shouldUseSsl(connectionString: string): boolean | { rejectUnauthorized: boolean } {
  if (/sslmode=disable/i.test(connectionString)) return false;
  if (/127\.0\.0\.1|localhost|@db:|host\.docker\.internal/i.test(connectionString)) return false;
  if (/sslmode=(require|verify-ca|verify-full)|neon\.tech|supabase\.co|supabase\.com|amazonaws\.com|render\.com|railway\.app|cockroachlabs\.cloud/i.test(connectionString)) {
    return { rejectUnauthorized: false };
  }
  return process.env.VERCEL === "1" ? { rejectUnauthorized: false } : false;
}

export function getPool(): Pool {
  if (globalForDb.__arenaNextJsPostgresqlPool) {
    return globalForDb.__arenaNextJsPostgresqlPool;
  }
  const databaseUrl = getDatabaseUrl();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not configured. Add a PostgreSQL connection string in your environment variables.");
  }
  const created = new Pool({
    connectionString: databaseUrl,
    max: process.env.VERCEL === "1" || process.env.NODE_ENV === "production" ? 5 : 10,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
    ssl: shouldUseSsl(databaseUrl),
  });
  globalForDb.__arenaNextJsPostgresqlPool = created;
  return created;
}

export function getDb(): NodePgDatabase {
  if (!globalForDb.__arenaNextJsPostgresqlDb) {
    globalForDb.__arenaNextJsPostgresqlDb = drizzle(getPool());
  }
  return globalForDb.__arenaNextJsPostgresqlDb;
}

export const pool = new Proxy({} as Pool, {
  get(_target, prop) {
    const active = getPool();
    const value = Reflect.get(active, prop, active);
    return typeof value === "function" ? value.bind(active) : value;
  },
});

export const db = new Proxy({} as NodePgDatabase, {
  get(_target, prop) {
    const active = getDb();
    const value = Reflect.get(active, prop, active);
    return typeof value === "function" ? value.bind(active) : value;
  },
});
