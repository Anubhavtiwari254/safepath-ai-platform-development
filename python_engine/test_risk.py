from datetime import datetime, timedelta, timezone
from risk import assess_route, distance_to_route

NOW = datetime.now(timezone.utc)
ROUTE = [[28.6300, 77.2100], [28.6300, 77.2200]]

def hazard(identifier="h1", **changes):
    item = {
        "id": identifier, "category": "streetlight", "latitude": 28.63005, "longitude": 77.215,
        "occurredAt": (NOW-timedelta(days=3)).isoformat(), "severity": 3,
        "verification": "community", "confirmationCount": 0,
    }
    item.update(changes)
    return item

def test_distance_to_segment_not_only_endpoints():
    result = distance_to_route([28.6301, 77.215], ROUTE)
    assert 5 < result["distance"] < 20
    assert 0.45 < result["progress"] < 0.55

def test_empty_dataset_never_means_safe():
    result = assess_route(ROUTE, [], "walking", now=NOW)
    assert result["status"] == "insufficient_data"
    assert result["score"] is None
    assert "does not mean" in result["explanation"]

def test_isolated_unconfirmed_report_is_insufficient():
    result = assess_route(ROUTE, [hazard()], "walking", now=NOW)
    assert result["status"] == "insufficient_data"
    assert result["score"] is None

def test_two_reports_produce_explainable_score():
    result = assess_route(ROUTE, [hazard(), hazard("h2", category="road_damage", longitude=77.216)], "walking", now=NOW)
    assert result["status"] == "ok"
    assert 0 <= result["score"] <= 100
    assert result["relevantHazards"] == 2
    assert result["topFactors"][0]["distanceMeters"] >= 0
    assert "not actual crime" in result["explanation"]

def test_duplicate_reports_are_not_double_counted():
    first = hazard()
    duplicate = hazard("duplicate", latitude=28.630051, longitude=77.215001)
    other = hazard("other", category="road_damage", longitude=77.217)
    result = assess_route(ROUTE, [first, duplicate, other], "walking", now=NOW)
    assert result["relevantHazards"] == 2

def test_single_verified_report_can_support_low_confidence_score():
    result = assess_route(ROUTE, [hazard(verification="verified")], "walking", now=NOW)
    assert result["status"] == "ok"
    assert result["confidence"] == "low"

def test_old_report_has_smaller_penalty_than_recent_report():
    recent = assess_route(ROUTE, [hazard(verification="verified")], "walking", now=NOW)
    old = assess_route(ROUTE, [hazard(verification="verified", occurredAt=(NOW-timedelta(days=180)).isoformat())], "walking", now=NOW)
    assert old["score"] >= recent["score"]
