import { eq, sql } from "drizzle-orm";
import { db, isDatabaseConfigured } from "@/db";
import { hazards } from "@/db/schema";
import type { Hazard, HazardCategory, Severity, Verification } from "./types";

type Seed = [string, HazardCategory, string, number, number, string, number, Severity, Verification, number];
const SEEDS: Seed[] = [
  ["delhi-01", "streetlight", "Three consecutive lamps are dark along the park-side footpath; the nearest working light is beside the gate.", 28.6328, 77.2194, "Connaught Place, New Delhi, India", 3, 3, "community", 4],
  ["delhi-02", "harassment", "Commuters reported repeated verbal harassment near the outer-circle bus stop after shops closed.", 28.6297, 77.2158, "Connaught Place, New Delhi, India", 9, 4, "community", 3],
  ["delhi-03", "road_damage", "A deep broken patch narrows the cycle lane; rainwater makes its edge difficult to judge.", 28.6151, 77.2272, "India Gate, New Delhi, India", 5, 3, "pending", 1],
  ["delhi-04", "isolation", "The underpass has limited visibility from the road and very few pedestrians late in the evening.", 28.6108, 77.2341, "Purana Qila Road, New Delhi, India", 16, 3, "community", 2],
  ["mumbai-01", "construction", "Unfenced construction material occupies part of the pedestrian path beside the station approach.", 19.0176, 72.8562, "Dadar, Mumbai, India", 4, 4, "community", 5],
  ["mumbai-02", "blocked_road", "A temporary barricade blocks the usual footway and redirects people into a narrow traffic lane.", 19.0596, 72.8295, "Bandra Kurla Complex, Mumbai, India", 2, 3, "pending", 0],
  ["mumbai-03", "streetlight", "Lighting is intermittent on the sea-facing promenade stretch near the public steps.", 18.9543, 72.8128, "Marine Drive, Mumbai, India", 12, 2, "community", 2],
  ["london-01", "suspicious", "Several cyclists reported a person tampering with locked bicycles beside the station racks.", 51.5033, -0.1132, "Waterloo, London, United Kingdom", 6, 3, "community", 4],
  ["london-02", "streetlight", "The canal-side path is unlit between two access points, with no obvious alternate lit walking line.", 51.5352, -0.1265, "Regent's Canal, London, United Kingdom", 18, 3, "community", 3],
  ["london-03", "road_damage", "Loose paving slabs and a recessed utility cover create a trip hazard near the crossing.", 51.5117, -0.1231, "Covent Garden, London, United Kingdom", 7, 2, "pending", 1],
  ["london-04", "threat", "A community member reported intimidating behaviour by a group outside the late-night bus stop.", 51.5148, -0.1045, "Aldwych, London, United Kingdom", 14, 4, "community", 2],
  ["newyork-01", "isolation", "The riverside access path has long blind sections and few open businesses after dark.", 40.7359, -74.0079, "Hudson River Greenway, New York, United States", 10, 3, "community", 2],
  ["newyork-02", "construction", "Scaffolding reduces the sidewalk to a narrow, poorly lit passage beside an active work area.", 40.7489, -73.9857, "Midtown, New York, United States", 5, 3, "pending", 1],
  ["newyork-03", "harassment", "A transit rider reported persistent following and verbal harassment near the subway entrance.", 40.7581, -73.9855, "Times Square, New York, United States", 21, 4, "community", 6],
  ["newyork-04", "road_damage", "A wide pothole at the bike-lane edge forces riders toward the vehicle lane.", 40.7214, -73.9976, "SoHo, New York, United States", 8, 3, "community", 3],
  ["tokyo-01", "streetlight", "The small park exit leading toward the residential lane has a failed lamp and dark steps.", 35.6714, 139.6946, "Shinjuku, Tokyo, Japan", 11, 2, "community", 2],
  ["tokyo-02", "construction", "Temporary works leave an unmarked level change across part of the pedestrian crossing.", 35.6586, 139.7016, "Shibuya, Tokyo, Japan", 4, 3, "pending", 0],
  ["tokyo-03", "suspicious", "Shop staff reported repeated attempts to open parked bicycle baskets along this side street.", 35.6938, 139.7034, "Ikebukuro, Tokyo, Japan", 17, 2, "community", 3],
  ["nairobi-01", "isolation", "The pedestrian shortcut has no active shopfronts and is difficult to see from the main road.", -1.2864, 36.8172, "Nairobi Central, Kenya", 8, 4, "community", 3],
  ["nairobi-02", "road_damage", "Broken drainage covers leave gaps along the walking edge near the matatu stop.", -1.2929, 36.8251, "Moi Avenue, Nairobi, Kenya", 3, 4, "community", 5],
  ["nairobi-03", "streetlight", "A row of lights is out along the approach to the university gate, reducing visibility at the crossing.", -1.2797, 36.8165, "University Way, Nairobi, Kenya", 15, 3, "community", 4],
  ["nairobi-04", "harassment", "Students reported unwanted following and comments along the road between the campus and hostel.", -1.2748, 36.8129, "Chiromo, Nairobi, Kenya", 23, 4, "community", 2],
  ["saopaulo-01", "threat", "A commuter reported an aggressive confrontation and demands for belongings near the bus platform.", -23.5558, -46.6396, "Sé, São Paulo, Brazil", 13, 5, "community", 4],
  ["saopaulo-02", "streetlight", "The square's western path is dark even though the surrounding avenues remain illuminated.", -23.5489, -46.6388, "República, São Paulo, Brazil", 6, 3, "community", 2],
  ["saopaulo-03", "road_damage", "Uneven cycle-track paving and loose gravel are hazardous where riders merge near the junction.", -23.5617, -46.6559, "Avenida Paulista, São Paulo, Brazil", 9, 3, "pending", 1],
  ["saopaulo-04", "isolation", "The closed service lane is secluded after business hours with limited passive surveillance.", -23.5632, -46.6521, "Bela Vista, São Paulo, Brazil", 20, 3, "community", 1],
  ["sydney-01", "construction", "An unlit temporary fence narrows the shared path and obscures oncoming bicycles at the bend.", -33.8752, 151.2058, "Darling Harbour, Sydney, Australia", 4, 3, "community", 3],
  ["sydney-02", "harassment", "A passenger reported sustained intimidating comments while waiting at the outer bus bays.", -33.8831, 151.2067, "Central Station, Sydney, Australia", 11, 4, "community", 2],
  ["sydney-03", "streetlight", "Two lights are out on the stairway linking the residential street to the harbour path.", -33.8587, 151.2099, "The Rocks, Sydney, Australia", 19, 2, "community", 3],
  ["berlin-01", "road_damage", "Raised tram-side paving creates a wheel trap where the cycle route crosses the tracks.", 52.5219, 13.4119, "Alexanderplatz, Berlin, Germany", 5, 3, "community", 2],
  ["berlin-02", "isolation", "The park connector has dense shrubs and very little visibility from adjacent streets at night.", 52.5146, 13.3501, "Tiergarten, Berlin, Germany", 22, 3, "community", 1],
  ["capetown-01", "suspicious", "Drivers reported someone attempting door handles on parked cars near the public square.", -33.9249, 18.4207, "Company's Garden, Cape Town, South Africa", 7, 3, "community", 4],
  ["capetown-02", "streetlight", "The walkway beside the transport interchange has several non-functioning lamps.", -33.9221, 18.4264, "Cape Town Station, South Africa", 12, 3, "pending", 1],
  ["toronto-01", "construction", "A temporary walkway has a narrow turn and loose anti-slip plates near the intersection.", 43.6553, -79.3835, "Downtown Toronto, Canada", 3, 3, "community", 2],
  ["toronto-02", "threat", "A resident reported threatening shouting and objects thrown toward pedestrians from a doorway.", 43.6598, -79.3972, "Kensington Market, Toronto, Canada", 18, 4, "community", 3],
  ["mexico-01", "road_damage", "A collapsed section of sidewalk beside a drainage channel lacks a protective barrier.", 19.4321, -99.1389, "Centro Histórico, Mexico City, Mexico", 4, 4, "community", 4],
  ["mexico-02", "harassment", "Two visitors independently reported persistent unwanted following near the pedestrian shopping street.", 19.4354, -99.1412, "Madero, Mexico City, Mexico", 16, 4, "community", 5],
  ["singapore-01", "streetlight", "The covered linkway lights switch off before the last nearby bus services finish.", 1.2842, 103.8511, "Downtown Core, Singapore", 8, 2, "community", 2],
  ["singapore-02", "blocked_road", "Delivery vehicles fully obstruct the footway, leaving no signed pedestrian diversion.", 1.3007, 103.8388, "Orchard Road, Singapore", 2, 3, "pending", 1],
  ["paris-01", "suspicious", "Transit users reported repeated bag-opening attempts in the crowded station passage.", 48.8606, 2.3376, "1st arrondissement, Paris, France", 9, 3, "community", 6],
  ["paris-02", "construction", "Loose temporary ramp panels shift underfoot at the edge of the roadworks.", 48.8738, 2.3324, "9th arrondissement, Paris, France", 5, 2, "pending", 0],
];

const globalBootstrap = globalThis as typeof globalThis & {
  __safepathSchemaPromise?: Promise<void>;
  __safepathSeedPromise?: Promise<void>;
};

export async function ensureSchema(): Promise<void> {
  if (!isDatabaseConfigured()) return;
  if (globalBootstrap.__safepathSchemaPromise) {
    return globalBootstrap.__safepathSchemaPromise;
  }
  const promise = (async () => {
    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(734218)`);
      await tx.execute(sql`
        CREATE TABLE IF NOT EXISTS "users" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          "name" text NOT NULL,
          "email" text NOT NULL UNIQUE,
          "password_hash" text NOT NULL,
          "role" text DEFAULT 'member' NOT NULL,
          "country_code" text DEFAULT '' NOT NULL,
          "created_at" timestamp with time zone DEFAULT now() NOT NULL
        );
      `);
      await tx.execute(sql`
        CREATE TABLE IF NOT EXISTS "sessions" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
          "token_hash" text NOT NULL UNIQUE,
          "expires_at" timestamp with time zone NOT NULL,
          "created_at" timestamp with time zone DEFAULT now() NOT NULL
        );
      `);
      await tx.execute(sql`
        CREATE TABLE IF NOT EXISTS "hazards" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          "category" text NOT NULL,
          "description" text NOT NULL,
          "latitude" double precision NOT NULL,
          "longitude" double precision NOT NULL,
          "address" text DEFAULT '' NOT NULL,
          "occurred_at" timestamp with time zone NOT NULL,
          "severity" integer NOT NULL,
          "verification" text DEFAULT 'pending' NOT NULL,
          "report_type" text DEFAULT 'community' NOT NULL,
          "confirmation_count" integer DEFAULT 0 NOT NULL,
          "source" text DEFAULT 'community' NOT NULL,
          "fingerprint" text NOT NULL,
          "photo_path" text,
          "reporter_id" uuid REFERENCES "users"("id") ON DELETE set null,
          "duplicate_of_id" uuid,
          "active" integer DEFAULT 1 NOT NULL,
          "created_at" timestamp with time zone DEFAULT now() NOT NULL
        );
      `);
      await tx.execute(sql`CREATE INDEX IF NOT EXISTS "hazards_viewport_idx" ON "hazards" ("latitude", "longitude");`);
      await tx.execute(sql`CREATE INDEX IF NOT EXISTS "hazards_occurred_idx" ON "hazards" ("occurred_at");`);
      await tx.execute(sql`CREATE INDEX IF NOT EXISTS "hazards_fingerprint_idx" ON "hazards" ("fingerprint");`);
      await tx.execute(sql`
        CREATE TABLE IF NOT EXISTS "hazard_photos" (
          "hazard_id" uuid PRIMARY KEY NOT NULL REFERENCES "hazards"("id") ON DELETE cascade,
          "content_type" text DEFAULT 'image/webp' NOT NULL,
          "data" text NOT NULL,
          "created_at" timestamp with time zone DEFAULT now() NOT NULL
        );
      `);
      await tx.execute(sql`
        CREATE TABLE IF NOT EXISTS "hazard_confirmations" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          "hazard_id" uuid NOT NULL REFERENCES "hazards"("id") ON DELETE cascade,
          "user_id" uuid REFERENCES "users"("id") ON DELETE cascade,
          "visitor_hash" text NOT NULL,
          "created_at" timestamp with time zone DEFAULT now() NOT NULL
        );
      `);
      await tx.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS "one_confirmation_idx" ON "hazard_confirmations" ("hazard_id", "visitor_hash");`);
      await tx.execute(sql`
        CREATE TABLE IF NOT EXISTS "trusted_contacts" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
          "name" text NOT NULL,
          "phone" text DEFAULT '' NOT NULL,
          "email" text DEFAULT '' NOT NULL,
          "methods" jsonb DEFAULT '["share"]'::jsonb NOT NULL,
          "created_at" timestamp with time zone DEFAULT now() NOT NULL
        );
      `);
      await tx.execute(sql`
        CREATE TABLE IF NOT EXISTS "emergency_shares" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          "user_id" uuid REFERENCES "users"("id") ON DELETE cascade,
          "token_hash" text NOT NULL UNIQUE,
          "latitude" double precision NOT NULL,
          "longitude" double precision NOT NULL,
          "accuracy" double precision DEFAULT 0 NOT NULL,
          "country_code" text DEFAULT '' NOT NULL,
          "created_at" timestamp with time zone DEFAULT now() NOT NULL,
          "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
          "expires_at" timestamp with time zone NOT NULL,
          "revoked_at" timestamp with time zone
        );
      `);
      await tx.execute(sql`
        CREATE TABLE IF NOT EXISTS "saved_routes" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
          "name" text NOT NULL,
          "origin_label" text NOT NULL,
          "destination_label" text NOT NULL,
          "mode" text NOT NULL,
          "preference" text NOT NULL,
          "selected_route_id" text NOT NULL,
          "route" jsonb NOT NULL,
          "created_at" timestamp with time zone DEFAULT now() NOT NULL
        );
      `);
      await tx.execute(sql`
        CREATE TABLE IF NOT EXISTS "moderation_events" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          "hazard_id" uuid NOT NULL REFERENCES "hazards"("id") ON DELETE cascade,
          "kind" text NOT NULL,
          "message" text NOT NULL,
          "resolved_at" timestamp with time zone,
          "created_at" timestamp with time zone DEFAULT now() NOT NULL
        );
      `);
    });
  })().catch((error) => {
    globalBootstrap.__safepathSchemaPromise = undefined;
    throw error;
  });
  globalBootstrap.__safepathSchemaPromise = promise;
  return promise;
}

export async function ensureSeedData(): Promise<void> {
  if (!isDatabaseConfigured()) return;
  await ensureSchema();
  if (globalBootstrap.__safepathSeedPromise) {
    return globalBootstrap.__safepathSeedPromise;
  }
  const promise = db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(734219)`);
    const existing = await tx.select({ id: hazards.id }).from(hazards).where(eq(hazards.source, "seed-demonstration")).limit(1);
    if (existing.length) return;
    const now = Date.now();
    await tx.insert(hazards).values(SEEDS.map(([key, category, description, latitude, longitude, address, days, severity, verification, confirmations]) => ({
      category,
      description,
      latitude,
      longitude,
      address,
      occurredAt: new Date(now - days * 86400000),
      severity,
      verification,
      reportType: "community",
      confirmationCount: confirmations,
      source: "seed-demonstration",
      fingerprint: `seed-${key}`,
      createdAt: new Date(now - days * 86400000),
    })));
  }).catch((error) => {
    globalBootstrap.__safepathSeedPromise = undefined;
    throw error;
  });
  globalBootstrap.__safepathSeedPromise = promise;
  return promise;
}

export function getDemoHazards(): Hazard[] {
  const now = Date.now();
  return SEEDS.map(([key, category, description, latitude, longitude, address, days, severity, verification, confirmations]) => ({
    id: `demo-${key}`,
    category,
    description,
    latitude,
    longitude,
    address,
    occurredAt: new Date(now - days * 86400000).toISOString(),
    severity,
    verification,
    reportType: "community",
    confirmationCount: confirmations,
    source: "seed-demonstration",
    fingerprint: `seed-${key}`,
    createdAt: new Date(now - days * 86400000).toISOString(),
    hasPhoto: false,
    isDemo: true,
  }));
}

export function serializeHazard(row: typeof hazards.$inferSelect): Hazard {
  return {
    id: row.id,
    category: row.category as Hazard["category"],
    description: row.description,
    latitude: row.latitude,
    longitude: row.longitude,
    address: row.address,
    occurredAt: row.occurredAt.toISOString(),
    severity: row.severity as Severity,
    verification: row.verification as Verification,
    reportType: row.reportType as "community" | "official",
    confirmationCount: row.confirmationCount,
    source: row.source,
    fingerprint: row.fingerprint,
    createdAt: row.createdAt.toISOString(),
    hasPhoto: Boolean(row.photoPath),
    isDemo: row.source === "seed-demonstration",
  };
}
