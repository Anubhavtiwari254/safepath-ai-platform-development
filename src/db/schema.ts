import { relations } from "drizzle-orm";
import {
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("member"),
  countryCode: text("country_code").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const hazards = pgTable(
  "hazards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    category: text("category").notNull(),
    description: text("description").notNull(),
    latitude: doublePrecision("latitude").notNull(),
    longitude: doublePrecision("longitude").notNull(),
    address: text("address").notNull().default(""),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    severity: integer("severity").notNull(),
    verification: text("verification").notNull().default("pending"),
    reportType: text("report_type").notNull().default("community"),
    confirmationCount: integer("confirmation_count").notNull().default(0),
    source: text("source").notNull().default("community"),
    fingerprint: text("fingerprint").notNull(),
    photoPath: text("photo_path"),
    reporterId: uuid("reporter_id").references(() => users.id, { onDelete: "set null" }),
    duplicateOfId: uuid("duplicate_of_id"),
    active: integer("active").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("hazards_viewport_idx").on(table.latitude, table.longitude),
    index("hazards_occurred_idx").on(table.occurredAt),
    index("hazards_fingerprint_idx").on(table.fingerprint),
  ],
);

export const hazardPhotos = pgTable("hazard_photos", {
  hazardId: uuid("hazard_id").primaryKey().references(() => hazards.id, { onDelete: "cascade" }),
  contentType: text("content_type").notNull().default("image/webp"),
  data: text("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const hazardConfirmations = pgTable(
  "hazard_confirmations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    hazardId: uuid("hazard_id").notNull().references(() => hazards.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    visitorHash: text("visitor_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("one_confirmation_idx").on(table.hazardId, table.visitorHash)],
);

export const trustedContacts = pgTable("trusted_contacts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  methods: jsonb("methods").notNull().default(["share"]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const emergencyShares = pgTable("emergency_shares", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  latitude: doublePrecision("latitude").notNull(),
  longitude: doublePrecision("longitude").notNull(),
  accuracy: doublePrecision("accuracy").notNull().default(0),
  countryCode: text("country_code").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
});

export const savedRoutes = pgTable("saved_routes", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  originLabel: text("origin_label").notNull(),
  destinationLabel: text("destination_label").notNull(),
  mode: text("mode").notNull(),
  preference: text("preference").notNull(),
  selectedRouteId: text("selected_route_id").notNull(),
  route: jsonb("route").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const moderationEvents = pgTable("moderation_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  hazardId: uuid("hazard_id").notNull().references(() => hazards.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  message: text("message").notNull(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const usersRelations = relations(users, ({ many }) => ({
  contacts: many(trustedContacts),
  routes: many(savedRoutes),
  reports: many(hazards),
}));
