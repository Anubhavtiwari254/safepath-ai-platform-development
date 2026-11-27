from datetime import datetime
from typing import Literal
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field, field_validator
from risk import RiskConfig, assess_route

app = FastAPI(title="SafePath Explainable Risk Engine", version="1.0.0", description="Deterministic report weighting; not a trained AI model or safety guarantee.")

class HazardInput(BaseModel):
    id: str
    category: str
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    occurredAt: datetime
    severity: int = Field(ge=1, le=5)
    verification: Literal["pending", "community", "verified"]
    confirmationCount: int = Field(default=0, ge=0)

class AssessmentRequest(BaseModel):
    route: list[list[float]] = Field(min_length=2)
    hazards: list[HazardInput] = Field(default_factory=list, max_length=2500)
    mode: Literal["walking", "cycling", "driving"]
    @field_validator("route")
    @classmethod
    def valid_route(cls, route: list[list[float]]) -> list[list[float]]:
        if any(len(point) != 2 or not (-90 <= point[0] <= 90) or not (-180 <= point[1] <= 180) for point in route):
            raise ValueError("Each route point must be [latitude, longitude] within valid bounds")
        return route

@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "engine": "explainable-deterministic-rules", "trainedModel": "false"}

@app.get("/config")
def configuration() -> dict[str, object]:
    config = RiskConfig()
    return {"corridors": config.corridors, "baseline": config.baseline, "halfLifeDays": config.half_life_days, "maxHazardPenalty": config.max_hazard_penalty, "maxTotalPenalty": config.max_total_penalty, "categoryWeights": config.category_weights, "verificationWeights": config.verification_weights}

@app.post("/assess")
def assess(request: AssessmentRequest) -> dict[str, object]:
    try:
        hazards = [hazard.model_dump(mode="json") for hazard in request.hazards]
        return assess_route(request.route, hazards, request.mode)
    except (KeyError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
