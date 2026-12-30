"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useScroll, useTransform } from "motion/react";
import { ArrowDown, ArrowRight, Bike, Car, Check, ChevronRight, Clock3, Download, Footprints, Info, Map, Navigation, Route, Save, ShieldAlert, ShieldCheck, Siren, Sparkles } from "lucide-react";
import LocationInput from "./LocationInput";
import SafetyMap from "./SafetyMap";
import ReportDialog from "./ReportDialog";
import SOSDialog from "./SOSDialog";
import { HAZARD_CATEGORIES, type Hazard, type Place, type RoutePreference, type RouteResult, type TravelMode } from "@/lib/types";

const JOURNEYS = [
  { city: "New Delhi, India", from: ["Connaught Place", 28.6315, 77.2167], to: ["India Gate", 28.6129, 77.2295] },
  { city: "Mumbai, India", from: ["Dadar", 19.0176, 72.8562], to: ["Bandra Kurla Complex", 19.0596, 72.8295] },
  { city: "London, United Kingdom", from: ["Waterloo", 51.5033, -0.1132], to: ["Covent Garden", 51.5117, -0.1231] },
  { city: "New York, United States", from: ["SoHo", 40.7214, -73.9976], to: ["Times Square", 40.7581, -73.9855] },
  { city: "Tokyo, Japan", from: ["Shibuya", 35.6586, 139.7016], to: ["Shinjuku", 35.6714, 139.6946] },
  { city: "Nairobi, Kenya", from: ["Nairobi Central", -1.2864, 36.8172], to: ["University Way", -1.2797, 36.8165] },
  { city: "São Paulo, Brazil", from: ["Sé", -23.5558, -46.6396], to: ["Avenida Paulista", -23.5617, -46.6559] },
  { city: "Sydney, Australia", from: ["Central Station", -33.8831, 151.2067], to: ["The Rocks", -33.8587, 151.2099] },
] as const;

function placeFromJourney(item: (typeof JOURNEYS)[number], end: "from" | "to"): Place {
  const [name, latitude, longitude] = item[end];
  return { id: `${item.city}-${end}`, label: `${name}, ${item.city}`, shortLabel: name, latitude, longitude, source: "Curated place shortcut; routes are always requested live" };
}
const distance = (meters: number) => meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(meters < 10000 ? 1 : 0)} km`;
const duration = (seconds: number) => seconds < 3600 ? `${Math.max(1, Math.round(seconds / 60))} min` : `${Math.floor(seconds / 3600)}h ${Math.round((seconds % 3600) / 60)}m`;

function Brand() {
  return <Link href="/" className="brand" aria-label="SafePath AI home"><span className="brand-mark"><i /><i /><i /></span><span>SafePath <b>AI</b></span></Link>;
}

export default function HomeExperience() {
  const [origin, setOrigin] = useState<Place | null>(null);
  const [destination, setDestination] = useState<Place | null>(null);
  const [mode, setMode] = useState<TravelMode>("walking");
  const [preference, setPreference] = useState<RoutePreference>("safety");
  const [routes, setRoutes] = useState<RouteResult[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");
  const [notice, setNotice] = useState("");
  const [warning, setWarning] = useState("");
  const [providerErrors, setProviderErrors] = useState<string[]>([]);
  const [reportOpen, setReportOpen] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const [newHazards, setNewHazards] = useState<Hazard[]>([]);
  const [corridorHazards, setCorridorHazards] = useState<Hazard[]>([]);
  const [toast, setToast] = useState("");
  const [restored, setRestored] = useState(false);
  const heroRef = useRef<HTMLElement>(null);
  const methodRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const mapScale = useTransform(scrollYProgress, [0, 1], [1, 0.88]);
  const mapRadius = useTransform(scrollYProgress, [0, 1], [0, 42]);
  const mapOpacity = useTransform(scrollYProgress, [0, 1], [1, 0.25]);
  const { scrollYProgress: methodProgress } = useScroll({ target: methodRef, offset: ["start end", "end start"] });
  const leftX = useTransform(methodProgress, [0.1, 0.55], [-180, 0]);
  const rightX = useTransform(methodProgress, [0.1, 0.55], [180, 0]);
  const centerY = useTransform(methodProgress, [0.15, 0.6], [120, 0]);
  const methodRotate = useTransform(methodProgress, [0.15, 0.6], [-5, 0]);

  const selected = routes.find((route) => route.id === selectedId) || null;

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const saved = localStorage.getItem("safepath-workspace-v1");
        if (saved) {
          const data = JSON.parse(saved);
          setOrigin(data.origin || null); setDestination(data.destination || null); setMode(data.mode || "walking"); setPreference(data.preference || "safety"); setRoutes(data.routes || []); setCorridorHazards(data.corridorHazards || []); setSelectedId(data.selectedId || data.routes?.[0]?.id || null);
          if (data.routes?.length) setNotice("Restored your last route comparison. Reports and travel times may have changed; plan again to refresh.");
        }
      } catch { /* invalid local state is ignored */ }
      setRestored(true);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!restored) return;
    try { localStorage.setItem("safepath-workspace-v1", JSON.stringify({ origin, destination, mode, preference, routes, corridorHazards, selectedId })); } catch { /* storage may be full or disabled */ }
  }, [origin, destination, mode, preference, routes, corridorHazards, selectedId, restored]);

  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(""), 5000); return () => clearTimeout(timer); }, [toast]);

  async function planRoutes(event?: React.FormEvent) {
    event?.preventDefault();
    if (!origin || !destination) return setStatus("Choose both a start and destination from the worldwide suggestions.");
    setLoading(true); setStatus("Requesting real route geometry from worldwide providers…"); setNotice(""); setWarning(""); setProviderErrors([]);
    try {
      const response = await fetch("/api/routes/plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ origin, destination, mode, preference }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Route planning failed");
      setRoutes(data.routes || []); setCorridorHazards(data.corridorHazards || []); setSelectedId(data.recommendedRouteId || data.routes[0]?.id); setNotice(data.dataNotice || data.methodology); setWarning(data.warning || ""); setProviderErrors(data.providerErrors || []);
      setStatus(`${data.routes.length} real alternative${data.routes.length === 1 ? "" : "s"} returned by ${data.provider}. Scores use stored reports and explicit confidence rules.`);
    } catch (error) {
      setRoutes([]); setCorridorHazards([]); setSelectedId(null); setStatus(error instanceof Error ? error.message : "Routing unavailable");
    } finally { setLoading(false); }
  }

  function chooseJourney(index: number) {
    const journey = JOURNEYS[index];
    if (!journey) return;
    setOrigin(placeFromJourney(journey, "from")); setDestination(placeFromJourney(journey, "to")); setStatus(`${journey.city} endpoints selected. Choose a mode and request live routes.`);
  }

  function exportRoute() {
    if (!selected || !origin || !destination) return;
    const geojson = { type: "FeatureCollection", name: `SafePath AI — ${origin.shortLabel} to ${destination.shortLabel}`, generatedAt: new Date().toISOString(), disclaimer: selected.safety.disclaimer, features: [{ type: "Feature", properties: { routeId: selected.id, provider: selected.provider, mode: selected.mode, distanceMeters: selected.distanceMeters, durationSeconds: selected.durationSeconds, safety: selected.safety, origin: origin.label, destination: destination.label }, geometry: { type: "LineString", coordinates: selected.geometry.map(([lat, lng]) => [lng, lat]) } }] };
    const url = URL.createObjectURL(new Blob([JSON.stringify(geojson, null, 2)], { type: "application/geo+json" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `safepath-${selected.id}.geojson`; anchor.click(); URL.revokeObjectURL(url);
    setToast("GeoJSON exported with geometry, provider, safety factors, confidence, and disclaimer.");
  }

  async function saveRoute() {
    if (!selected || !origin || !destination) return;
    const response = await fetch("/api/routes/saved", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ route: selected, originLabel: origin.label, destinationLabel: destination.label, preference }) });
    const data = await response.json();
    setToast(response.ok ? data.message : data.error);
  }

  return <>
    <header className="site-header"><Brand /><nav aria-label="Main navigation"><Link href="/map">Safety map</Link><Link href="/#methodology">How scores work</Link><Link href="/account">Dashboard</Link></nav><div className="header-actions"><button className="button report-top" onClick={() => setReportOpen(true)}><ShieldAlert size={16} />Report</button><button className="sos-button" onClick={() => setSosOpen(true)}><Siren size={18} /><span>SOS</span></button></div></header>

    <main>
      <section className="planner-hero" ref={heroRef}>
        <div className="hero-grid-overlay" />
        <motion.div className="hero-copy" style={{ opacity: mapOpacity }}>
          <motion.div className="hero-kicker" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}><span className="live-dot" /> Your Journey. Your Safety. Our Priority.</motion.div>
          <h1 aria-label="Move with more context"><span className="headline-mask"><motion.span initial={{ y: "110%" }} animate={{ y: 0 }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}>Move with</motion.span></span><span className="headline-mask"><motion.span initial={{ y: "110%" }} animate={{ y: 0 }} transition={{ duration: 0.8, delay: 0.09, ease: [0.22, 1, 0.36, 1] }}>more <em>context.</em></motion.span></span></h1>
          <motion.p className="hero-intro" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>Compare real worldwide routes through the lens of community reports—with every risk factor, uncertainty, and trade-off left visible.</motion.p>

          <motion.form className="route-form" onSubmit={planRoutes} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.43, duration: 0.6 }}>
            <div className="route-endpoints"><span className="endpoint-line"><i /><i /></span><LocationInput label="Start" value={origin} onChange={setOrigin} placeholder="e.g. New Delhi, London, Nairobi" compact /><LocationInput label="Destination" value={destination} onChange={setDestination} placeholder="Where are you going?" compact /></div>
            <div className="journey-shortcut"><Sparkles size={14} /><select defaultValue="" onChange={(event) => { chooseJourney(Number(event.target.value)); event.target.value = ""; }} aria-label="Try a worldwide journey shortcut"><option value="">Try a worldwide journey…</option>{JOURNEYS.map((journey, index) => <option key={journey.city} value={index}>{journey.city}</option>)}</select></div>
            <div className="route-options"><div className="mode-control" aria-label="Travel mode">{([{ id: "walking", label: "Walk", icon: Footprints }, { id: "cycling", label: "Cycle", icon: Bike }, { id: "driving", label: "Drive", icon: Car }] as const).map(({ id, label, icon: Icon }) => <button type="button" key={id} className={mode === id ? "active" : ""} onClick={() => setMode(id)} aria-pressed={mode === id}><Icon size={16} />{label}</button>)}</div><div className="preference-control"><button type="button" className={preference === "fastest" ? "active" : ""} onClick={() => setPreference("fastest")}>Fastest</button><button type="button" className={preference === "safety" ? "active" : ""} onClick={() => setPreference("safety")}>Safety priority</button></div></div>
            <button className="button plan-button" disabled={loading}>{loading ? <><span className="loader" />Finding real alternatives…</> : <>Compare routes <ArrowRight size={18} /></>}</button>
          </motion.form>
          {status && <motion.p className={`planner-status ${status.includes("unavailable") || status.includes("failed") || status.includes("Choose both") ? "error" : ""}`} role="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>{status}</motion.p>}
        </motion.div>

        <motion.div className="hero-map-wrap" style={{ scale: mapScale, borderRadius: mapRadius, opacity: mapOpacity }} initial={{ clipPath: "inset(0 0 100% 0)" }} animate={{ clipPath: "inset(0 0 0% 0)" }} transition={{ duration: 1, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}>
          <SafetyMap worldView routes={routes} selectedRouteId={selectedId} onSelectRoute={setSelectedId} origin={origin} destination={destination} hazards={[...newHazards, ...corridorHazards.filter((h) => !newHazards.some((n) => n.id === h.id))]} onHazardSelect={(hazard) => setToast(`${hazard.description} · ${hazard.verification}, severity ${hazard.severity}/5`)} />
          <div className="map-legend-compact"><span><i className="solid" />Selected</span><span><i className="dashed" />Alternative</span><span><b>SL</b>Report code + severity</span></div>
          {routes.length > 0 && <div className="route-map-caption"><Route size={17} /><div><b>{selected?.label} selected</b><span>{selected?.provider} · {selected?.mode} · solid line</span></div></div>}
        </motion.div>

        <AnimatePresence>{routes.length > 0 && <motion.section className="route-results" aria-label="Route comparison" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
          <div className="results-heading"><div><span className="eyebrow">Live comparison</span><h2>{routes.length} ways forward.</h2></div><div className="result-actions"><button className="button secondary" onClick={exportRoute}><Download size={16} />GeoJSON</button><button className="button secondary" onClick={saveRoute}><Save size={16} />Save</button></div></div>
          {warning && <div className="route-warning"><Info size={18} />{warning}</div>}
          {notice && <div className="data-notice"><Info size={16} />{notice}</div>}
          <div className="route-card-grid">{routes.map((route, index) => <motion.article key={route.id} className={`route-card ${selectedId === route.id ? "selected" : ""}`} onClick={() => setSelectedId(route.id)} initial={{ opacity: 0, y: 25 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.08 }} whileHover={{ y: -4 }}>
            <button className="route-select" aria-label={`Select ${route.label}`} aria-pressed={selectedId === route.id}><span className="route-letter">{String.fromCharCode(65 + index)}</span><span><b>{route.label}</b><small>{route.provider} · {route.fastest ? "Fastest preserved" : `${index % 2 ? "Short dash" : "Long dash"} on map`}</small></span><span className="select-indicator">{selectedId === route.id && <Check size={15} />}</span></button>
            <div className="route-metrics"><div><strong>{distance(route.distanceMeters)}</strong><small>Distance</small></div><div><strong>{duration(route.durationSeconds)}</strong><small>Estimated time</small></div></div>
            <div className={`score-block ${route.safety.status}`}><div className="score-ring"><strong>{route.safety.score ?? "—"}</strong><span>{route.safety.score === null ? "No score" : "/100"}</span></div><div><b>{route.safety.category}</b><small>{route.safety.relevantHazards} relevant report{route.safety.relevantHazards === 1 ? "" : "s"} · {route.safety.confidence} confidence</small></div></div>
            <details onClick={(event) => event.stopPropagation()}><summary>Why this result <ChevronRight size={15} /></summary><div className="route-explanation"><p>{route.safety.explanation}</p>{route.safety.topFactors.length > 0 && <ul>{route.safety.topFactors.map((factor) => <li key={factor.hazardId}><span>{factor.categoryLabel}</span><b>−{factor.penalty}</b><small>{factor.distanceMeters} m away · {factor.verification} · severity {factor.severity}/5 · {factor.ageDays} days old</small></li>)}</ul>}<p className="method-small">{route.safety.methodology}</p><p className="disclaimer">{route.safety.disclaimer}</p></div></details>
          </motion.article>)}</div>
          {providerErrors.length > 0 && <details className="provider-errors"><summary>Provider fallback details</summary>{providerErrors.map((error) => <p key={error}>{error}</p>)}</details>}
        </motion.section>}</AnimatePresence>
        <a className="scroll-cue" href="#methodology"><span>Understand the score</span><ArrowDown size={16} /></a>
      </section>

      <section className="method-section" id="methodology" ref={methodRef}>
        <div className="section-intro"><span className="eyebrow">Explainable by design · not a trained AI model</span><h2>A number should never<br />hide its <em>reasoning.</em></h2><p>SafePath starts at a neutral baseline and applies configurable penalties only where eligible reports intersect a route corridor. Sparse evidence produces no number at all.</p><Link href="/methodology" className="text-link">Read methodology & limitations <ArrowRight size={16} /></Link></div>
        <div className="method-scene">
          <motion.article style={{ x: leftX, rotate: methodRotate }}><span>01</span><Navigation /><h3>Measure the corridor</h3><p>Walking, cycling, and driving use different analysis widths. Every report gets a true point-to-polyline distance and a position along the journey.</p><code>proximity = (1 − distance / corridor)<sup>1.5</sup></code></motion.article>
          <motion.article style={{ y: centerY }}><span>02</span><ShieldCheck /><h3>Weight the evidence</h3><p>Category, observed severity, age, verification, and independent confirmations modify each penalty. Nearby duplicates are clustered to avoid double-counting.</p><code>penalty = severity × recency × confidence × proximity</code></motion.article>
          <motion.article style={{ x: rightX, rotate: methodRotate }}><span>03</span><Info /><h3>Show uncertainty</h3><p>No eligible reports, or one isolated unconfirmed report, means “Insufficient safety data”—never an automatic high score.</p><code>score = clamp(100 − Σ penalties, 0, 100)</code></motion.article>
        </div>
        <div className="score-bands"><div><span>80–100</span><b>Lower Reported Risk</b><p>Sufficient eligible information produced a comparatively low report-weighted penalty.</p></div><div><span>50–79</span><b>Moderate Reported Risk</b><p>Available reports produced a moderate penalty. Inspect the individual factors.</p></div><div><span>0–49</span><b>Higher Reported Risk</b><p>Available reports produced a high penalty. This is not a personal-danger probability.</p></div></div>
      </section>

      <section className="community-section"><div className="community-heading"><span className="eyebrow">Community context, responsibly labeled</span><h2>Small observations.<br /><em>Visible patterns.</em></h2><p>Report what you directly observe, confirm existing reports independently, and filter by category, age, severity, and verification. Reporter identities never appear on the public map.</p><div><button className="button primary" onClick={() => setReportOpen(true)}>Report a concern <ArrowRight size={17} /></button><Link href="/map" className="button secondary"><Map size={17} />Open full-screen map</Link></div></div><div className="category-directory">{HAZARD_CATEGORIES.map((category, index) => <motion.div key={category.id} initial={{ opacity: 0, x: 20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: index * 0.04 }}><span>{category.code}</span><b>{category.label}</b><small>{["Visibility and lighting conditions", "Passive surveillance and isolation", "Surface, drainage, and cycle hazards", "Observable unusual behaviour", "Unwanted attention or following", "Intimidation or aggressive conduct", "Footway and carriageway obstructions", "Work zones and temporary paths", "Specific conditions not covered elsewhere"][index]}</small></motion.div>)}</div></section>

      <section className="emergency-section"><div><span className="eyebrow"><Siren size={15} /> Consent-first emergency assistance</span><h2>A secure link when<br />someone needs to <em>find you.</em></h2></div><div><p>Generate a revocable 15–60 minute location link, share it through your own device, optionally update it live, and call region-appropriate emergency services.</p><p><b>No fake delivery claims.</b> SafePath shows exactly whether a link was created, copied, shared, updated, expired, or revoked. Automatic SMS/email is not configured.</p><button className="button sos large" onClick={() => setSosOpen(true)}><Siren size={20} />Open emergency options</button><small>SafePath AI is not a replacement for emergency services.</small></div></section>
    </main>

    <footer className="site-footer"><Brand /><p>Estimated indicators, not guarantees of safety.<br />Built on OpenStreetMap-compatible services with provider attribution.</p><div><Link href="/map">Unsafe area map</Link><Link href="/methodology">Methodology</Link><Link href="/account">Your dashboard</Link><a href="https://github.com/thefossclub/SafePath" target="_blank" rel="noreferrer">Upstream GPL-3.0 project</a></div></footer>

    <ReportDialog open={reportOpen} onClose={() => setReportOpen(false)} onReported={(hazard, message) => { setNewHazards((current) => [hazard, ...current]); setToast(message); }} />
    <SOSDialog open={sosOpen} onClose={() => setSosOpen(false)} />
    <AnimatePresence>{toast && <motion.div className="toast" role="status" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}><Clock3 size={17} />{toast}<button onClick={() => setToast("")} aria-label="Dismiss">×</button></motion.div>}</AnimatePresence>
  </>;
}
