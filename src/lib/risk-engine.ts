import { distanceToRoute } from "./geo";
import { HAZARD_CATEGORIES, type Coordinate, type Hazard, type RiskFactor, type SafetyAssessment, type TravelMode } from "./types";

export interface RiskConfig {
  corridorMeters: Record<TravelMode, number>;
  baseline: number;
  halfLifeDays: number;
  maxHazardPenalty: number;
  maxTotalPenalty: number;
  categoryWeights: Record<string, number>;
  verificationWeights: Record<string, number>;
}

export const DEFAULT_RISK_CONFIG: RiskConfig = {
  corridorMeters: { walking: 220, cycling: 300, driving: 450 },
  baseline: 100,
  halfLifeDays: 90,
  maxHazardPenalty: 30,
  maxTotalPenalty: 82,
  categoryWeights: {
    streetlight: 4.5,
    isolation: 6,
    road_damage: 5.5,
    suspicious: 5,
    harassment: 9,
    threat: 11,
    blocked_road: 4,
    construction: 5.5,
    other: 4,
  },
  verificationWeights: { pending: 0.42, community: 0.7, verified: 1 },
};

export function getRiskConfig(): RiskConfig {
  const halfLife = Number(process.env.RISK_HALF_LIFE_DAYS);
  return {
    ...DEFAULT_RISK_CONFIG,
    halfLifeDays: Number.isFinite(halfLife) && halfLife > 0 ? halfLife : DEFAULT_RISK_CONFIG.halfLifeDays,
  };
}

function labelFor(category: string) {
  return HAZARD_CATEGORIES.find((item) => item.id === category)?.label ?? "Other safety concern";
}

/**
 * Deterministic, explainable report-weighting engine. It is not a trained ML model
 * and intentionally makes no claim about crime probability or personal safety.
 */
export function assessRouteSafety(
  route: Coordinate[],
  hazards: Hazard[],
  mode: TravelMode,
  config: RiskConfig = getRiskConfig(),
  now = new Date(),
): SafetyAssessment {
  const disclaimer = "Estimated from available reports; not a guarantee of safety, a crime probability, or a substitute for local advice.";
  const methodology = "100 − Σ(severity × category × recency × verification × proximity × confirmation), with duplicate suppression and capped penalties.";
  if (route.length < 2) {
    return { status: "insufficient_data", score: null, category: "Insufficient safety data", relevantHazards: 0, categories: [], confidence: "unavailable", topFactors: [], explanation: "Insufficient safety data. Valid route geometry is unavailable.", disclaimer, methodology };
  }

  const corridor = config.corridorMeters[mode];
  const candidates = hazards
    .map((hazard) => ({ hazard, proximity: distanceToRoute([hazard.latitude, hazard.longitude], route) }))
    .filter(({ proximity }) => proximity.distance <= corridor)
    .sort((a, b) => a.proximity.distance - b.proximity.distance);

  // Cluster reports that likely describe the same incident. Keep the nearest report
  // as canonical so its confirmations and penalty are counted only once.
  const clusters: typeof candidates = [];
  for (const candidate of candidates) {
    const duplicate = clusters.some((kept) =>
      kept.hazard.category === candidate.hazard.category &&
      Math.abs(new Date(kept.hazard.occurredAt).getTime() - new Date(candidate.hazard.occurredAt).getTime()) < 24 * 3600 * 1000 &&
      distanceToRoute([candidate.hazard.latitude, candidate.hazard.longitude], [[kept.hazard.latitude, kept.hazard.longitude]]).distance < 65,
    );
    if (!duplicate) clusters.push(candidate);
  }

  const factors: RiskFactor[] = clusters.map(({ hazard, proximity }) => {
    const ageDays = Math.max(0, (now.getTime() - new Date(hazard.occurredAt).getTime()) / 86400000);
    const recency = Math.exp((-Math.LN2 * ageDays) / config.halfLifeDays);
    const verification = config.verificationWeights[hazard.verification] ?? 0.35;
    const proximityWeight = Math.max(0.08, 1 - proximity.distance / corridor) ** 1.5;
    const confirmation = Math.min(1.35, 0.72 + Math.min(hazard.confirmationCount, 6) * 0.105);
    const severity = 0.45 + (hazard.severity / 5) * 0.95;
    // Reports near the beginning of a journey receive a small urgency emphasis.
    const position = 1 + Math.max(0, 0.12 - proximity.progress * 0.12);
    const raw = (config.categoryWeights[hazard.category] ?? 4) * severity * recency * verification * proximityWeight * confirmation * position;
    const penalty = Math.min(config.maxHazardPenalty, raw);
    const distance = Math.round(proximity.distance);
    return {
      hazardId: hazard.id,
      category: hazard.category,
      categoryLabel: labelFor(hazard.category),
      severity: hazard.severity,
      verification: hazard.verification,
      distanceMeters: distance,
      routeProgress: Math.round(proximity.progress * 100),
      ageDays: Math.round(ageDays * 10) / 10,
      penalty: Math.round(penalty * 10) / 10,
      explanation: `${hazard.verification === "verified" ? "Verified" : "Unverified community"} ${labelFor(hazard.category).toLowerCase()} report, approximately ${distance} metres from the route (${Math.round(proximity.progress * 100)}% along the journey).`,
    };
  }).filter((factor) => factor.penalty > 0.05);

  const verifiedCount = factors.filter((factor) => factor.verification === "verified").length;
  const confirmedCount = clusters.filter(({ hazard }) => hazard.confirmationCount >= 2).length;
  const sufficient = factors.length >= 2 || verifiedCount >= 1 || (factors.length === 1 && confirmedCount >= 1);
  const categories = [...new Set(factors.map((factor) => factor.category))];

  if (!sufficient) {
    return {
      status: "insufficient_data",
      score: null,
      category: "Insufficient safety data",
      relevantHazards: factors.length,
      categories,
      confidence: "unavailable",
      topFactors: factors.sort((a, b) => b.penalty - a.penalty).slice(0, 4),
      explanation: factors.length === 0
        ? "Insufficient safety data. No eligible reports were found within the analysis corridor. This does not mean the route is safe."
        : "Insufficient safety data. Only isolated unconfirmed community information is available, so no numeric score is shown.",
      disclaimer,
      methodology,
    };
  }

  const totalPenalty = Math.min(config.maxTotalPenalty, factors.reduce((sum, factor) => sum + factor.penalty, 0));
  const score = Math.max(0, Math.min(100, Math.round(config.baseline - totalPenalty)));
  const category = score >= 80 ? "Lower Reported Risk" : score >= 50 ? "Moderate Reported Risk" : "Higher Reported Risk";
  const evidencePoints = factors.length + verifiedCount * 1.5 + Math.min(2, confirmedCount * 0.5);
  const confidence = evidencePoints >= 6 ? "high" : evidencePoints >= 3 ? "medium" : "low";
  const topFactors = [...factors].sort((a, b) => b.penalty - a.penalty).slice(0, 4);
  const reportNoun = factors.length === 1 ? "report" : "reports";
  const verificationPhrase = verifiedCount > 0 ? `${verifiedCount} verified and ${factors.length - verifiedCount} community` : `${factors.length} unverified community`;
  const nearest = [...factors].sort((a, b) => a.distanceMeters - b.distanceMeters)[0];
  const explanation = `This route has ${verificationPhrase} ${reportNoun} in the analysis corridor. The nearest concerns ${nearest.categoryLabel.toLowerCase()} approximately ${nearest.distanceMeters} metres from the route. Confidence is ${confidence}; the score reflects report coverage, not actual crime or personal danger.`;

  return { status: "ok", score, category, relevantHazards: factors.length, categories, confidence, topFactors, explanation, disclaimer, methodology };
}
