"""Explainable deterministic SafePath risk engine.

This is deliberately not described as a trained AI/ML model. Every output factor
contains the evidence and arithmetic context needed to audit the result.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from math import asin, cos, exp, log, pi, radians, sin, sqrt
from os import getenv
from typing import Any

EARTH_RADIUS = 6_371_008.8
CATEGORY_LABELS = {
    "streetlight": "Broken streetlights", "isolation": "Isolated or poorly monitored areas",
    "road_damage": "Road damage", "suspicious": "Suspicious activity",
    "harassment": "Harassment reports", "threat": "Threatening behavior",
    "blocked_road": "Blocked roads", "construction": "Unsafe construction",
    "other": "Other safety concerns",
}


@dataclass(frozen=True)
class RiskConfig:
    corridors: dict[str, float] = field(default_factory=lambda: {"walking": 220.0, "cycling": 300.0, "driving": 450.0})
    baseline: float = 100.0
    half_life_days: float = field(default_factory=lambda: float(getenv("RISK_HALF_LIFE_DAYS", "90")))
    max_hazard_penalty: float = 30.0
    max_total_penalty: float = 82.0
    category_weights: dict[str, float] = field(default_factory=lambda: {
        "streetlight": 4.5, "isolation": 6.0, "road_damage": 5.5,
        "suspicious": 5.0, "harassment": 9.0, "threat": 11.0,
        "blocked_road": 4.0, "construction": 5.5, "other": 4.0,
    })
    verification_weights: dict[str, float] = field(default_factory=lambda: {"pending": .42, "community": .7, "verified": 1.0})


def haversine(a: list[float], b: list[float]) -> float:
    lat1, lon1, lat2, lon2 = map(radians, (a[0], a[1], b[0], b[1]))
    h = sin((lat2-lat1)/2)**2 + cos(lat1)*cos(lat2)*sin((lon2-lon1)/2)**2
    return 2 * EARTH_RADIUS * asin(min(1.0, sqrt(h)))


def _project(point: list[float], origin: list[float]) -> tuple[float, float]:
    return (
        radians(point[1]-origin[1]) * EARTH_RADIUS * cos(radians(origin[0])),
        radians(point[0]-origin[0]) * EARTH_RADIUS,
    )


def distance_to_route(point: list[float], route: list[list[float]]) -> dict[str, float | int]:
    if not route:
        return {"distance": float("inf"), "segment": -1, "progress": 0.0}
    if len(route) == 1:
        return {"distance": haversine(point, route[0]), "segment": 0, "progress": 0.0}
    lengths = [haversine(route[i], route[i+1]) for i in range(len(route)-1)]
    total = sum(lengths) or 1.0
    traversed = 0.0
    best: dict[str, float | int] = {"distance": float("inf"), "segment": 0, "progress": 0.0}
    for i, length in enumerate(lengths):
        ax, ay = _project(route[i], route[i])
        bx, by = _project(route[i+1], route[i])
        px, py = _project(point, route[i])
        dx, dy = bx-ax, by-ay
        denom = dx*dx + dy*dy
        t = 0.0 if denom == 0 else max(0.0, min(1.0, ((px-ax)*dx+(py-ay)*dy)/denom))
        distance = sqrt((px-(ax+t*dx))**2 + (py-(ay+t*dy))**2)
        if distance < float(best["distance"]):
            best = {"distance": distance, "segment": i, "progress": max(0.0, min(1.0, (traversed+length*t)/total))}
        traversed += length
    return best


def _parse_date(value: str) -> datetime:
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed


def _insufficient(explanation: str, factors: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    factors = factors or []
    return {
        "status": "insufficient_data", "score": None, "category": "Insufficient safety data",
        "relevantHazards": len(factors), "categories": sorted({f["category"] for f in factors}),
        "confidence": "unavailable", "topFactors": sorted(factors, key=lambda f: f["penalty"], reverse=True)[:4],
        "explanation": explanation,
        "disclaimer": "Estimated from available reports; not a guarantee of safety, a crime probability, or a substitute for local advice.",
        "methodology": "100 − Σ(severity × category × recency × verification × proximity × confirmation), with duplicate suppression and capped penalties.",
    }


def assess_route(route: list[list[float]], hazards: list[dict[str, Any]], mode: str, config: RiskConfig | None = None, now: datetime | None = None) -> dict[str, Any]:
    config = config or RiskConfig()
    now = now or datetime.now(timezone.utc)
    if len(route) < 2:
        return _insufficient("Insufficient safety data. Valid route geometry is unavailable.")
    corridor = config.corridors[mode]
    candidates = []
    for hazard in hazards:
        point = [float(hazard["latitude"]), float(hazard["longitude"])]
        proximity = distance_to_route(point, route)
        if float(proximity["distance"]) <= corridor:
            candidates.append((hazard, proximity))
    candidates.sort(key=lambda item: item[1]["distance"])

    # Suppress same-category reports within 65m and 24h as possible duplicates.
    clusters: list[tuple[dict[str, Any], dict[str, float | int]]] = []
    for hazard, proximity in candidates:
        duplicate = False
        for kept, _ in clusters:
            same_incident_time = abs((_parse_date(hazard["occurredAt"])-_parse_date(kept["occurredAt"])).total_seconds()) < 86400
            if hazard["category"] == kept["category"] and same_incident_time and haversine([hazard["latitude"], hazard["longitude"]], [kept["latitude"], kept["longitude"]]) < 65:
                duplicate = True
                break
        if not duplicate:
            clusters.append((hazard, proximity))

    factors = []
    for hazard, proximity in clusters:
        age_days = max(0.0, (now-_parse_date(hazard["occurredAt"])).total_seconds()/86400)
        recency = exp(-log(2)*age_days/config.half_life_days)
        verification = config.verification_weights.get(hazard["verification"], .35)
        proximity_weight = max(.08, 1-float(proximity["distance"])/corridor)**1.5
        confirmations = min(1.35, .72+min(int(hazard.get("confirmationCount", 0)), 6)*.105)
        severity = .45+(int(hazard["severity"])/5)*.95
        position = 1+max(0.0, .12-float(proximity["progress"])*.12)
        raw = config.category_weights.get(hazard["category"], 4.0)*severity*recency*verification*proximity_weight*confirmations*position
        penalty = min(config.max_hazard_penalty, raw)
        distance = round(float(proximity["distance"]))
        label = CATEGORY_LABELS.get(hazard["category"], "Other safety concern")
        factors.append({
            "hazardId": hazard["id"], "category": hazard["category"], "categoryLabel": label,
            "severity": int(hazard["severity"]), "verification": hazard["verification"],
            "distanceMeters": distance, "routeProgress": round(float(proximity["progress"])*100),
            "ageDays": round(age_days, 1), "penalty": round(penalty, 1),
            "explanation": f"{'Verified' if hazard['verification'] == 'verified' else 'Unverified community'} {label.lower()} report, approximately {distance} metres from the route ({round(float(proximity['progress'])*100)}% along the journey).",
        })
    factors = [factor for factor in factors if factor["penalty"] > .05]
    verified = sum(f["verification"] == "verified" for f in factors)
    confirmed = sum(int(h.get("confirmationCount", 0)) >= 2 for h, _ in clusters)
    if not (len(factors) >= 2 or verified >= 1 or (len(factors) == 1 and confirmed >= 1)):
        message = "Insufficient safety data. No eligible reports were found within the analysis corridor. This does not mean the route is safe." if not factors else "Insufficient safety data. Only isolated unconfirmed community information is available, so no numeric score is shown."
        return _insufficient(message, factors)

    total_penalty = min(config.max_total_penalty, sum(f["penalty"] for f in factors))
    score = max(0, min(100, round(config.baseline-total_penalty)))
    category = "Lower Reported Risk" if score >= 80 else "Moderate Reported Risk" if score >= 50 else "Higher Reported Risk"
    evidence_points = len(factors)+verified*1.5+min(2, confirmed*.5)
    confidence = "high" if evidence_points >= 6 else "medium" if evidence_points >= 3 else "low"
    top = sorted(factors, key=lambda f: f["penalty"], reverse=True)[:4]
    nearest = min(factors, key=lambda f: f["distanceMeters"])
    phrase = f"{verified} verified and {len(factors)-verified} community" if verified else f"{len(factors)} unverified community"
    return {
        "status": "ok", "score": score, "category": category, "relevantHazards": len(factors),
        "categories": sorted({f["category"] for f in factors}), "confidence": confidence, "topFactors": top,
        "explanation": f"This route has {phrase} report{'s' if len(factors) != 1 else ''} in the analysis corridor. The nearest concerns {nearest['categoryLabel'].lower()} approximately {nearest['distanceMeters']} metres from the route. Confidence is {confidence}; the score reflects report coverage, not actual crime or personal danger.",
        "disclaimer": "Estimated from available reports; not a guarantee of safety, a crime probability, or a substitute for local advice.",
        "methodology": "100 − Σ(severity × category × recency × verification × proximity × confirmation), with duplicate suppression and capped penalties.",
    }
