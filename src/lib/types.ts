export type Coordinate = [number, number]; // [latitude, longitude]
export type TravelMode = "walking" | "cycling" | "driving";
export type RoutePreference = "fastest" | "safety";

export const HAZARD_CATEGORIES = [
  { id: "streetlight", label: "Broken streetlights", short: "Streetlight", code: "SL" },
  { id: "isolation", label: "Isolated or poorly monitored areas", short: "Isolated area", code: "IA" },
  { id: "road_damage", label: "Road damage", short: "Road damage", code: "RD" },
  { id: "suspicious", label: "Suspicious activity", short: "Suspicious activity", code: "SA" },
  { id: "harassment", label: "Harassment reports", short: "Harassment", code: "HR" },
  { id: "threat", label: "Threatening behavior", short: "Threatening behavior", code: "TB" },
  { id: "blocked_road", label: "Blocked roads", short: "Blocked road", code: "BR" },
  { id: "construction", label: "Unsafe construction", short: "Construction", code: "UC" },
  { id: "other", label: "Other safety concerns", short: "Other concern", code: "OC" },
] as const;

export type HazardCategory = (typeof HAZARD_CATEGORIES)[number]["id"];
export type Verification = "pending" | "community" | "verified";
export type Severity = 1 | 2 | 3 | 4 | 5;

export interface Hazard {
  id: string;
  category: HazardCategory;
  description: string;
  latitude: number;
  longitude: number;
  address: string;
  occurredAt: string;
  severity: Severity;
  verification: Verification;
  reportType: "community" | "official";
  confirmationCount: number;
  source: string;
  fingerprint?: string;
  createdAt?: string;
  hasPhoto?: boolean;
  isDemo?: boolean;
}

export interface RiskFactor {
  hazardId: string;
  category: HazardCategory;
  categoryLabel: string;
  severity: Severity;
  verification: Verification;
  distanceMeters: number;
  routeProgress: number;
  ageDays: number;
  penalty: number;
  explanation: string;
}

export interface SafetyAssessment {
  status: "ok" | "insufficient_data";
  score: number | null;
  category: "Lower Reported Risk" | "Moderate Reported Risk" | "Higher Reported Risk" | "Insufficient safety data";
  relevantHazards: number;
  categories: HazardCategory[];
  confidence: "low" | "medium" | "high" | "unavailable";
  topFactors: RiskFactor[];
  explanation: string;
  disclaimer: string;
  methodology: string;
}

export interface RouteResult {
  id: string;
  label: string;
  provider: string;
  engine?: string;
  mode: TravelMode;
  distanceMeters: number;
  durationSeconds: number;
  geometry: Coordinate[];
  safety: SafetyAssessment;
  fastest: boolean;
  selected?: boolean;
}

export interface Place {
  id: string;
  label: string;
  shortLabel: string;
  latitude: number;
  longitude: number;
  countryCode?: string;
  source: string;
}

export interface EmergencyContact {
  id: string;
  name: string;
  phone: string;
  email: string;
  methods: string[];
}

export interface EmergencyNumbers {
  country: string;
  countryCode: string;
  police: string;
  ambulance: string;
  fire: string;
  general?: string;
  note?: string;
}
