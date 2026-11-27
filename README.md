# SafePath AI

**Your Journey. Your Safety. Our Priority.**

A production-oriented worldwide personal-safety and intelligent-routing application derived from the GPL-3.0 SafePath project. It provides real route alternatives, explainable report-weighted indicators, a viewport-loaded hazard map, moderated community reporting, trusted contacts, and consent-first expiring SOS location links.

> Safety scores are estimated indicators, never guarantees or crime probabilities. Missing reports never imply safety. SafePath AI is not a replacement for emergency services.

## Architecture

- **Application:** Next.js App Router, React, TypeScript, Tailwind base and custom responsive CSS.
- **Persistence:** PostgreSQL through Drizzle ORM; PostGIS-compatible Compose database with indexed numeric coordinates and application-side geodesic calculations.
- **Maps:** Leaflet with attributed server-proxied OpenStreetMap, MapTiler, Stadia, Mapbox, Thunderforest, or self-hosted raster tiles.
- **Geocoding:** Photon worldwide search, Nominatim fallback/reverse geocoding, 24-hour caching where applicable.
- **Routing:** mode-aware Valhalla and OSRM with alternatives; optional OpenRouteService; timeout, exponential backoff, circuit breaking, 10-minute cache, rate limits, and explicit provider errors.
- **Risk engine:** independent FastAPI service in `python_engine/`, plus a deterministic TypeScript runtime fallback. This is explainable rule-based scoring, **not a trained AI model**.
- **Cache/rate limits:** Redis when `REDIS_URL` is configured, honest process-local fallback otherwise.

See `REPOSITORY_AUDIT.md` for verified upstream functionality, broken/incomplete code, and disposition decisions.

## Run locally

1. Copy `.env.example` to `.env` and set `DATABASE_URL`.
2. Install with `npm install` and apply tables using `npx drizzle-kit push`.
3. Start Next.js with `npm run dev`.
4. Optional Python engine:

   ```bash
   cd python_engine
   python -m venv .venv && . .venv/bin/activate
   pip install -r requirements.txt
   pytest -q
   uvicorn main:app --port 8100
   ```

   Set `SAFETY_ENGINE_URL=http://127.0.0.1:8100`. Without it, route responses identify the TypeScript deterministic engine instead of pretending Python ran.

## Docker Compose

`docker compose up --build` starts PostGIS, Redis, FastAPI, and Next.js. The web container applies the Drizzle schema and listens on port 3000. Uploaded, metadata-stripped report photos use a named volume.

Public OpenStreetMap and Nominatim services have usage restrictions. Configure suitable commercial/self-hosted providers and review their terms before production traffic. No server API keys are included in browser bundles; raster tile credentials are injected by `/api/tiles`.

## Main API surface

- `GET /api/geocode/search?q=...`, `GET /api/geocode/reverse?lat=...&lng=...`
- `POST /api/routes/plan`, `POST|GET /api/routes/saved`, `DELETE /api/routes/saved/:id`
- `GET|POST /api/hazards`, including `bbox=west,south,east,north&zoom=z`, filters, pagination, and low-zoom clusters
- `POST /api/hazards/:id/confirm`, `GET /api/hazards/:id/photo`
- `POST /api/auth/register|login|logout`, `GET /api/auth/me`
- `GET|POST /api/contacts`, `PATCH|DELETE /api/contacts/:id`
- `POST /api/emergency/share`, `POST /api/emergency/update`, `POST /api/emergency/revoke`
- `GET /api/emergency/location/:token`, `GET /api/emergency/numbers`
- `GET /api/providers`, `/api/tiles/:provider/:z/:x/:y`, `GET /api/health`

## Trust and privacy behavior

- Reports start pending, are duplicate/rate checked, and create a durable moderation event. Public responses contain no reporter identity or private contact data. Coordinates are rounded to roughly 100 metres.
- JPEG/PNG/WebP uploads are limited to 5 MB, decoded and re-encoded with Sharp to strip EXIF/GPS metadata, stored outside the public directory with random names, and served with `nosniff`.
- Passwords use salted scrypt. Session and SOS tokens are cryptographically random; only SHA-256 token hashes are stored.
- SOS links expire after 15–60 minutes and support revocation and optional live updates. Only the latest consented location is returned; no permanent public location page is provided.
- Native sharing, SMS drafts, and email drafts require user action. The UI never claims automatic notification delivery.
- Demonstration records are globally distributed, individually authored, and explicitly marked as demonstration—not a live incident feed.

## Moderator access

New accounts intentionally receive the `member` role. After creating a dedicated administrator account, an operator can promote that specific user in PostgreSQL with `update users set role = 'admin' where email = 'moderator@example.org';`. The dashboard then exposes a moderation queue for verifying, rejecting, and reviewing pending reports. Never expose role changes through public registration.

## Validation

```bash
npx next typegen
npm exec tsc -- --noEmit --pretty false
npm run build
cd python_engine && pytest -q
```

License: GPL-3.0. Upstream: https://github.com/thefossclub/SafePath
