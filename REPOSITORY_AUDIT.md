# SafePath upstream repository audit

Audit target: `https://github.com/thefossclub/SafePath`, `main` branch. Findings were established by reading the GitHub tree and raw source files, not inferred from the README. This sandbox supplies a Next.js/PostgreSQL runtime rather than the upstream Python virtualenv, so the original HTTP service was not represented as executed or endpoint-tested.

## Existing functionality verified in source

- Django 5.2 project with `web` template app and Django REST Framework.
- `web/templates/web/home.html` includes origin/destination inputs, placeholder route cards, a Leaflet map container, and a separate static JavaScript entrypoint.
- `Model/views.py` implements a GET safe-route view using a Delhi CSV, OSRM geometry, a custom road graph, segment risk, and A*.
- `Model/utils/safety_graph.py` implements haversine distance and an undirected weighted graph.
- `Model/utils/osrm_client.py` requests one driving route from the public OSRM demo server with full GeoJSON geometry.
- `Model/utils/deepseek_client.py` optionally calls DeepSeek chat completions for a segment risk float.
- `data/delhi_crime_data.csv` contains authored Delhi records; there is no worldwide dataset.
- Dockerfile and a minimal Compose file start Django. `requirements.txt` includes FastAPI, psycopg2, pandas, and related packages.

## Existing routes and providers verified

| Route | Implementation finding |
| --- | --- |
| `/` | `web.views.home_page`, renders `web/home.html`. |
| `/api/safe-route/` | Registered directly to `Model.views.safe_route`; expects four float query parameters. |
| `/api/test-deepseek/` | Registered, but calls an undefined `test_deepseek` name and therefore is broken. |
| `/admin/` | Standard Django admin. |

Map/provider code actually found: Leaflet/OpenStreetMap tiles, direct browser-side Nominatim forward search, browser geolocation, and public OSRM driving in Python. No Photon, reverse geocoding, Geoapify, MapTiler, Mapbox, OpenRouteService, GraphHopper, Valhalla, Redis, or alternative tile provider implementation was found. No FastAPI application/entrypoint was found despite README and dependencies.

## Models and database

- `web/models.py` has no domain models.
- `Model` has no Django models or migrations for users, hazards, routes, contacts, or SOS shares.
- `safepath_backend/settings.py` configures SQLite. PostgreSQL/PostGIS is aspirational in documentation, not configured in source.
- Django's built-in auth/session apps are installed, but no registration/login templates or application APIs were found.

## Technical and security problems

1. The graph is built only from edges of the first OSRM polyline. A* therefore cannot discover a genuine alternative road graph and can reconstruct essentially the same route.
2. A* has no heuristic despite its name, no visited/stale-queue check, and assumes the goal is in `parent`; failure can raise `KeyError`.
3. OSRM requests have no timeout, retry, circuit breaker, rate limit, or controlled provider error.
4. `geometry_utils.haversine` returns kilometres while `safety_graph.haversine` returns metres; imports differ by module and make cost/radius assumptions easy to mix.
5. `crime_scoring` checks proximity to segment midpoints rather than point-to-segment distance and invokes an external LLM for each segment without timeout or robust response validation.
6. Missing DeepSeek credentials or parsing failures silently return a constant risk of `0.2`, which can fabricate uniform risk and explanations.
7. Django `SECRET_KEY` is committed and `DEBUG=True`; `ALLOWED_HOSTS` is empty. Production settings are not environment-based.
8. Raw float conversion in the route view lacks validation/error responses. CSV rows are loaded and filtered with row-wise pandas operations per segment.
9. Home route cards are static placeholders, not API results. Nominatim forward search exists but has no debounce, abort handling, timeout, cache, or production autocomplete policy safeguards. No travel modes or verified/insufficient data semantics were found.
10. `script.js` initializes a Delhi map at zoom 30, silently substitutes fixed Delhi coordinates when geolocation fails, renders the original route with opacity 0, duplicates the `directions-btn` ID, and ends with out-of-scope `fromLoc`/`toLoc` plus undefined icon references. Those trailing references raise a script error.
11. No report moderation, photo validation, trusted contacts, emergency sharing, token hashing, account dashboard, or automated functional tests were found.

## Implementation plan and disposition

- **Retain:** GPL-3.0 attribution, Leaflet/OpenStreetMap, OSRM, Python geospatial utilities as conceptual inputs, weighted route reasoning, and the upstream project identity/tagline.
- **Replace:** single-polyline A* claims with real OSRM/Valhalla/OpenRouteService alternatives; midpoint and LLM-constant risk with deterministic point-to-route evidence weighting; SQLite/no-models with explicit PostgreSQL entities; committed secrets with environment configuration.
- **Add:** worldwide geocoding, mode-specific routing, provider reliability, tile proxy, persisted reporting/moderation, viewport aggregation, explainable confidence, scrypt authentication, trusted contacts, expiring SOS capability tokens, GeoJSON export, tests, Docker and Compose.
- **Python integration:** `python_engine/main.py` is a real FastAPI service. Next.js calls `SAFETY_ENGINE_URL/assess` when configured and clearly reports a deterministic TypeScript fallback if unavailable. Both implementations use the same published formula and never invent routes.
- **Verification boundary:** external provider availability depends on network and service terms. The application shows real provider errors and never fabricates route geometry or notification delivery.
