export interface TileProvider {
  id: string;
  label: string;
  url: string;
  attribution: string;
  maxZoom: number;
  available: boolean;
  notice: string;
  clientFallbackUrl?: string;
}

export function tileProviders(): TileProvider[] {
  return [
    {
      id: "osm",
      label: "OpenStreetMap",
      url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      clientFallbackUrl: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
      available: true,
      notice: "Free OpenStreetMap raster tiles (no API key required). Review OSM usage policy for heavy traffic.",
    },
    {
      id: "opentopo",
      label: "OpenTopoMap",
      url: "https://a.tile.opentopomap.org/{z}/{x}/{y}.png",
      clientFallbackUrl: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
      attribution: "Map data: &copy; OpenStreetMap contributors, SRTM | Map style: &copy; OpenTopoMap",
      maxZoom: 17,
      available: true,
      notice: "Free topographic raster tiles (no API key required).",
    },
    {
      id: "carto",
      label: "CARTO Voyager",
      url: "https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key={key}",
      attribution: "&copy; OpenStreetMap contributors &copy; CARTO",
      maxZoom: 20,
      available: Boolean(process.env.CARTO_API_KEY),
      notice: "CARTO requires a free API key from carto.com/basemaps/apikey.",
    },
    { id: "maptiler", label: "MapTiler", url: "https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key={key}", attribution: "&copy; MapTiler &copy; OpenStreetMap contributors", maxZoom: 22, available: Boolean(process.env.MAPTILER_API_KEY), notice: "Credentials are injected by the server-side tile proxy." },
    { id: "stadia", label: "Stadia Maps", url: "https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}.png?api_key={key}", attribution: "&copy; Stadia Maps &copy; OpenMapTiles &copy; OpenStreetMap contributors", maxZoom: 20, available: Boolean(process.env.STADIA_API_KEY), notice: "Requires a configured Stadia account and applicable usage plan." },
    { id: "mapbox", label: "Mapbox", url: "https://api.mapbox.com/styles/v1/mapbox/streets-v12/tiles/256/{z}/{x}/{y}?access_token={key}", attribution: "&copy; Mapbox &copy; OpenStreetMap contributors", maxZoom: 22, available: Boolean(process.env.MAPBOX_SECRET_TOKEN), notice: "A server-side Mapbox token is required; no token is sent to browser code." },
    { id: "thunderforest", label: "Thunderforest", url: "https://tile.thunderforest.com/cycle/{z}/{x}/{y}.png?apikey={key}", attribution: "&copy; Thunderforest &copy; OpenStreetMap contributors", maxZoom: 22, available: Boolean(process.env.THUNDERFOREST_API_KEY), notice: "Requires a configured Thunderforest API key." },
    { id: "selfhost", label: "Self-hosted", url: process.env.SELF_HOSTED_TILE_URL || "", attribution: process.env.SELF_HOSTED_TILE_ATTRIBUTION || "Self-hosted map data", maxZoom: Number(process.env.SELF_HOSTED_MAX_ZOOM) || 19, available: Boolean(process.env.SELF_HOSTED_TILE_URL), notice: "Uses the SELF_HOSTED_TILE_URL template configured on the server." },
  ];
}

export function resolveTileUrl(provider: TileProvider, z: number, x: number, y: number) {
  const keys: Record<string, string | undefined> = {
    carto: process.env.CARTO_API_KEY,
    maptiler: process.env.MAPTILER_API_KEY,
    stadia: process.env.STADIA_API_KEY,
    mapbox: process.env.MAPBOX_SECRET_TOKEN,
    thunderforest: process.env.THUNDERFOREST_API_KEY,
  };
  return provider.url
    .replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y))
    .replace("{key}", encodeURIComponent(keys[provider.id] || ""));
}
