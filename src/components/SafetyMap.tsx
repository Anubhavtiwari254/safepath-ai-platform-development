"use client";

import { useEffect, useRef, useState } from "react";
import { Crosshair, Layers3 } from "lucide-react";
import type { Map as LeafletMap, LayerGroup, TileLayer } from "leaflet";
import { HAZARD_CATEGORIES, type Coordinate, type Hazard, type Place, type RouteResult } from "@/lib/types";

export interface MapCluster { id: string; latitude: number; longitude: number; count: number; categories: string[]; maxSeverity: number }
interface Provider { id: string; label: string; attribution: string; maxZoom: number; available: boolean; notice: string }

interface Props {
  routes?: RouteResult[];
  selectedRouteId?: string | null;
  onSelectRoute?: (id: string) => void;
  hazards?: Hazard[];
  clusters?: MapCluster[];
  origin?: Place | null;
  destination?: Place | null;
  reportLocation?: Coordinate | null;
  liveLocation?: { latitude: number; longitude: number; accuracy?: number } | null;
  onMapClick?: (coordinate: Coordinate) => void;
  onViewportChange?: (bbox: string, zoom: number) => void;
  onHazardSelect?: (hazard: Hazard) => void;
  onClusterClick?: (cluster: MapCluster) => void;
  className?: string;
  worldView?: boolean;
}

export default function SafetyMap(props: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const tileRef = useRef<TileLayer | null>(null);
  const routeLayer = useRef<LayerGroup | null>(null);
  const hazardLayer = useRef<LayerGroup | null>(null);
  const pointLayer = useRef<LayerGroup | null>(null);
  const fittedRouteKey = useRef("");
  const latest = useRef(props);
  useEffect(() => { latest.current = props; });
  const [ready, setReady] = useState(false);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [provider, setProvider] = useState("osm");
  const [useDirectTiles, setUseDirectTiles] = useState(false);
  const [mapNotice, setMapNotice] = useState("Loading worldwide map…");

  useEffect(() => {
    fetch("/api/providers").then((response) => response.json()).then((data: { providers: Provider[]; defaultProvider: string }) => {
      const available = (data.providers || []).filter((item) => item.available);
      setProviders(available);
      const preferred = available.find((item) => item.id === data.defaultProvider) || available[0];
      if (preferred) setProvider(preferred.id);
    }).catch(() => setMapNotice("Provider details unavailable; OpenStreetMap tiles remain selected."));
  }, []);

  useEffect(() => {
    let disposed = false;
    let moveTimer: ReturnType<typeof setTimeout>;
    async function initialize() {
      if (!containerRef.current || mapRef.current) return;
      const L = await import("leaflet");
      if (disposed || !containerRef.current) return;
      const map = L.map(containerRef.current, {
        center: latest.current.worldView ? [20, 10] : [28.6139, 77.209],
        zoom: latest.current.worldView ? 2 : 12,
        minZoom: 2,
        zoomControl: false,
        attributionControl: true,
        worldCopyJump: true,
      });
      L.control.zoom({ position: "bottomright" }).addTo(map);
      mapRef.current = map;
      routeLayer.current = L.layerGroup().addTo(map);
      hazardLayer.current = L.layerGroup().addTo(map);
      pointLayer.current = L.layerGroup().addTo(map);
      map.on("click", (event) => latest.current.onMapClick?.([event.latlng.lat, event.latlng.lng]));
      const emitViewport = () => {
        clearTimeout(moveTimer);
        moveTimer = setTimeout(() => {
          const b = map.getBounds();
          const west = Math.max(-180, b.getWest());
          const south = Math.max(-85, b.getSouth());
          const east = Math.min(180, b.getEast());
          const north = Math.min(85, b.getNorth());
          latest.current.onViewportChange?.([west, south, east, north].map((n) => n.toFixed(6)).join(","), map.getZoom());
        }, 350);
      };
      map.on("moveend zoomend", emitViewport);
      setReady(true);
      setMapNotice("Map ready · search any country");
      emitViewport();
    }
    initialize();
    return () => {
      disposed = true;
      clearTimeout(moveTimer);
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!ready || !mapRef.current) return;
    let cancelled = false;
    async function updateTiles() {
      const L = await import("leaflet");
      if (cancelled || !mapRef.current) return;
      tileRef.current?.remove();
      const config = providers.find((item) => item.id === provider) || {
        id: "osm",
        label: "OpenStreetMap",
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
        notice: "OpenStreetMap tiles",
      };
      const directUrl = config.id === "opentopo"
        ? "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png"
        : "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
      const tileUrl = useDirectTiles
        ? directUrl
        : `/api/tiles/${config.id}/{z}/{x}/{y}`;
      const tileAttribution = useDirectTiles
        ? (config.id === "opentopo" ? "Map data: &copy; OpenStreetMap contributors, SRTM | Map style: &copy; OpenTopoMap" : "&copy; OpenStreetMap contributors")
        : config.attribution;
      let proxyErrors = 0;
      const tile = L.tileLayer(tileUrl, {
        maxZoom: config.maxZoom,
        attribution: tileAttribution,
        crossOrigin: true,
      });
      tile.on("tileerror", () => {
        proxyErrors += 1;
        if (!useDirectTiles && proxyErrors >= 2) {
          if (config.id !== "osm") {
            setMapNotice(`${config.label} tiles unavailable; switching to OpenStreetMap.`);
            setProvider("osm");
          } else {
            setMapNotice("Loading OpenStreetMap tiles directly.");
            setUseDirectTiles(true);
          }
        } else if (useDirectTiles) {
          setMapNotice("Some map tiles could not be loaded. Routes and reports remain available.");
        }
      });
      tile.addTo(mapRef.current);
      tileRef.current = tile;
    }
    updateTiles();
    return () => { cancelled = true; };
  }, [provider, providers, ready, useDirectTiles]);

  useEffect(() => {
    if (!ready || !routeLayer.current || !mapRef.current) return;
    let cancelled = false;
    async function drawRoutes() {
      const L = await import("leaflet");
      if (cancelled || !routeLayer.current || !mapRef.current) return;
      routeLayer.current.clearLayers();
      const routes = latest.current.routes || [];
      routes.forEach((route, index) => {
        const selected = route.id === latest.current.selectedRouteId;
        const line = L.polyline(route.geometry, {
          color: selected ? "#d5ff52" : "#183b56",
          weight: selected ? 7 : 4,
          opacity: selected ? 1 : 0.62,
          dashArray: selected ? undefined : index % 2 ? "4 9" : "13 8",
          lineCap: "round",
          interactive: true,
        });
        line.bindTooltip(`${route.label} · ${route.provider} · ${selected ? "selected solid line" : "alternative dashed line"}`, { sticky: true });
        line.on("click", () => latest.current.onSelectRoute?.(route.id));
        line.addTo(routeLayer.current!);
        if (selected) line.bringToFront();
      });
      const routeKey = routes.map((route) => route.id).join("|");
      if (routes.length && routeKey !== fittedRouteKey.current) {
        fittedRouteKey.current = routeKey;
        const bounds = L.latLngBounds(routes.flatMap((route) => route.geometry));
        mapRef.current.fitBounds(bounds, { padding: [48, 48], maxZoom: 16 });
      }
      if (!routes.length) fittedRouteKey.current = "";
    }
    drawRoutes();
    return () => { cancelled = true; };
  }, [props.routes, props.selectedRouteId, ready]);

  useEffect(() => {
    if (!ready || !hazardLayer.current) return;
    let cancelled = false;
    async function drawHazards() {
      const L = await import("leaflet");
      if (cancelled || !hazardLayer.current) return;
      hazardLayer.current.clearLayers();
      (latest.current.hazards || []).forEach((hazard) => {
        const category = HAZARD_CATEGORIES.find((item) => item.id === hazard.category);
        const icon = L.divIcon({
          className: "safepath-marker-wrap",
          html: `<span class="hazard-marker severity-${hazard.severity} ${hazard.verification}" aria-label="${category?.label || "Safety report"}"><b>${category?.code || "OC"}</b><i>${hazard.severity}</i></span>`,
          iconSize: [38, 44], iconAnchor: [19, 38],
        });
        const marker = L.marker([hazard.latitude, hazard.longitude], { icon, keyboard: true, title: `${category?.label}: severity ${hazard.severity}, ${hazard.verification}` });
        marker.bindTooltip(`${category?.short || "Report"} · ${hazard.verification === "verified" ? "Verified" : "Unverified"} · severity ${hazard.severity}/5`);
        marker.on("click", () => latest.current.onHazardSelect?.(hazard));
        marker.addTo(hazardLayer.current!);
      });
      (latest.current.clusters || []).forEach((cluster) => {
        const icon = L.divIcon({ className: "safepath-marker-wrap", html: `<span class="hazard-cluster"><b>${cluster.count}</b><small>reports</small></span>`, iconSize: [56, 56], iconAnchor: [28, 28] });
        const marker = L.marker([cluster.latitude, cluster.longitude], { icon, title: `${cluster.count} reports. Activate to zoom in.` });
        marker.on("click", () => {
          if (latest.current.onClusterClick) latest.current.onClusterClick(cluster);
          else mapRef.current?.setView([cluster.latitude, cluster.longitude], Math.min(14, (mapRef.current.getZoom() || 2) + 3));
        });
        marker.addTo(hazardLayer.current!);
      });
    }
    drawHazards();
    return () => { cancelled = true; };
  }, [props.hazards, props.clusters, ready]);

  useEffect(() => {
    if (!ready || !pointLayer.current || !mapRef.current) return;
    let cancelled = false;
    async function drawPoints() {
      const L = await import("leaflet");
      if (cancelled || !pointLayer.current || !mapRef.current) return;
      pointLayer.current.clearLayers();
      const points = [
        { place: latest.current.origin, label: "A", className: "origin" },
        { place: latest.current.destination, label: "B", className: "destination" },
      ];
      points.forEach(({ place, label, className }) => {
        if (!place) return;
        const icon = L.divIcon({ className: "safepath-marker-wrap", html: `<span class="endpoint-marker ${className}"><b>${label}</b></span>`, iconSize: [36, 42], iconAnchor: [18, 38] });
        L.marker([place.latitude, place.longitude], { icon, title: place.label }).addTo(pointLayer.current!);
      });
      if (latest.current.reportLocation) {
        const [lat, lng] = latest.current.reportLocation;
        const icon = L.divIcon({ className: "safepath-marker-wrap", html: `<span class="endpoint-marker report"><b>+</b></span>`, iconSize: [38, 44], iconAnchor: [19, 40] });
        const marker = L.marker([lat, lng], { icon, draggable: Boolean(latest.current.onMapClick), title: "Report location" }).addTo(pointLayer.current);
        marker.on("dragend", () => { const p = marker.getLatLng(); latest.current.onMapClick?.([p.lat, p.lng]); });
        mapRef.current.setView([lat, lng], Math.max(mapRef.current.getZoom(), 15));
      }
      if (latest.current.liveLocation) {
        const live = latest.current.liveLocation;
        const icon = L.divIcon({ className: "safepath-marker-wrap", html: `<span class="live-marker"><i></i></span>`, iconSize: [32, 32], iconAnchor: [16, 16] });
        L.marker([live.latitude, live.longitude], { icon, title: "Consented shared location" }).addTo(pointLayer.current);
        if (live.accuracy) L.circle([live.latitude, live.longitude], { radius: live.accuracy, color: "#ef5b4c", weight: 2, fillOpacity: 0.08 }).addTo(pointLayer.current);
        mapRef.current.setView([live.latitude, live.longitude], Math.max(mapRef.current.getZoom(), 15));
      }
    }
    drawPoints();
    return () => { cancelled = true; };
  }, [props.origin, props.destination, props.reportLocation, props.liveLocation, ready]);

  function locate() {
    if (!navigator.geolocation) return setMapNotice("Geolocation is not supported by this browser.");
    setMapNotice("Requesting location permission…");
    navigator.geolocation.getCurrentPosition((position) => {
      mapRef.current?.setView([position.coords.latitude, position.coords.longitude], 15);
      setMapNotice(`Location shown at ±${Math.round(position.coords.accuracy)} m; no coordinates were submitted.`);
    }, () => setMapNotice("Location permission was not granted. Search by place name instead."), { enableHighAccuracy: true, timeout: 10000 });
  }

  return (
    <div className={`map-shell ${props.className || ""}`}>
      <div ref={containerRef} className="map-canvas" aria-label="Interactive worldwide safety and route map" />
      <div className="map-toolbar">
        <label className="map-provider"><Layers3 size={15} aria-hidden="true" /><span className="sr-only">Tile provider</span>
          <select value={provider} onChange={(event) => { setUseDirectTiles(false); setProvider(event.target.value); }} aria-label="Map tile provider">
            {!providers.length && <option value="osm">OpenStreetMap</option>}
            {providers.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        <button type="button" className="icon-button light" onClick={locate} aria-label="Show my current location"><Crosshair size={17} /></button>
      </div>
      <div className="map-status" role="status">{mapNotice}</div>
      {!ready && <div className="map-loading"><span className="loader" />Loading map engine</div>}
    </div>
  );
}
