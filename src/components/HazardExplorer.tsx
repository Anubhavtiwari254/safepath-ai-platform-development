"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Download, Filter, Layers3, MapPin, Plus, ShieldAlert, Siren, X } from "lucide-react";
import SafetyMap, { type MapCluster } from "./SafetyMap";
import ReportDialog from "./ReportDialog";
import SOSDialog from "./SOSDialog";
import { HAZARD_CATEGORIES, type Hazard } from "@/lib/types";

interface Pagination { page: number; pageSize: number; total: number; pages: number }
const verificationLabel = { pending: "Pending review", community: "Unverified community", verified: "Verified" };

export default function HazardExplorer() {
  const [hazards, setHazards] = useState<Hazard[]>([]);
  const [clusters, setClusters] = useState<MapCluster[]>([]);
  const [selected, setSelected] = useState<Hazard | null>(null);
  const [bbox, setBbox] = useState("-180,-85,180,85");
  const [zoom, setZoom] = useState(2);
  const [categories, setCategories] = useState<Set<string>>(new Set());
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [severity, setSeverity] = useState("");
  const [verification, setVerification] = useState("");
  const [reportType, setReportType] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, pageSize: 24, total: 0, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");
  const [dataNotice, setDataNotice] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const categoryKey = [...categories].sort().join(",");

  const load = useCallback(async () => {
    setLoading(true); setStatus("");
    const query = new URLSearchParams({ bbox, zoom: String(zoom), page: String(page), pageSize: "24" });
    if (categoryKey) query.set("category", categoryKey);
    if (from) query.set("from", `${from}T00:00:00Z`);
    if (to) query.set("to", `${to}T23:59:59Z`);
    if (severity) query.set("minSeverity", severity);
    if (verification) query.set("verification", verification);
    if (reportType) query.set("reportType", reportType);
    try {
      const response = await fetch(`/api/hazards?${query}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load viewport");
      setHazards(data.hazards || []); setClusters(data.clusters || []); if (data.pagination) setPagination(data.pagination); setDataNotice(data.dataNotice || "");
      setStatus(`${data.pagination?.total ?? 0} report${(data.pagination?.total ?? 0) === 1 ? "" : "s"} in this viewport · ${zoom < 12 ? "zoom-based clusters active" : "individual markers active"}`);
    } catch (error) { setStatus(error instanceof Error ? error.message : "Viewport loading failed"); }
    finally { setLoading(false); }
  }, [bbox, zoom, page, categoryKey, from, to, severity, verification, reportType]);

  useEffect(() => {
    const timer = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  function viewport(nextBbox: string, nextZoom: number) {
    const [w, s, e, n] = nextBbox.split(",").map(Number);
    const normalized = [Math.max(-180, w), Math.max(-85, s), Math.min(180, e), Math.min(85, n)].join(",");
    setBbox(normalized); setZoom(nextZoom); setPage(1);
  }

  function toggleCategory(id: string) {
    setPage(1);
    setCategories((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  }

  async function confirm(hazard: Hazard) {
    const response = await fetch(`/api/hazards/${hazard.id}/confirm`, { method: "POST" });
    const data = await response.json();
    setStatus(data.message || data.error);
    if (response.ok) {
      setHazards((current) => current.map((item) => item.id === hazard.id ? { ...item, confirmationCount: data.confirmationCount } : item));
      setSelected((current) => current?.id === hazard.id ? { ...current, confirmationCount: data.confirmationCount } : current);
    }
  }

  function exportPage() {
    const geojson = { type: "FeatureCollection", name: "SafePath AI current report page", disclaimer: "Community and verification labels are preserved. Demonstration records are not live incidents.", features: hazards.map((hazard) => ({ type: "Feature", properties: { ...hazard, latitude: undefined, longitude: undefined }, geometry: { type: "Point", coordinates: [hazard.longitude, hazard.latitude] } })) };
    const url = URL.createObjectURL(new Blob([JSON.stringify(geojson, null, 2)], { type: "application/geo+json" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `safepath-reports-page-${page}.geojson`; anchor.click(); URL.revokeObjectURL(url);
    setStatus(`Exported ${hazards.length} reports from page ${page}; this is not an export of other pages or viewports.`);
  }

  return <div className="explorer-shell">
    <header className="explorer-header"><Link href="/" className="explorer-back"><ArrowLeft size={17} />SafePath AI</Link><div><b>Community safety map</b><span>Approximate locations · no reporter identities</span></div><div><button className="button report-top" onClick={() => setReportOpen(true)}><Plus size={16} />Report</button><button className="sos-button" onClick={() => setSosOpen(true)}><Siren size={18} />SOS</button></div></header>
    <aside className={`filter-panel ${filtersOpen ? "mobile-open" : ""}`}>
      <div className="filter-title"><div><Layers3 size={18} /><h1>Explore reports</h1></div><button className="icon-button mobile-filter-close" onClick={() => setFiltersOpen(false)}><X size={18} /></button></div>
      <p>Only the current geographic viewport is queried. At low zoom, reports aggregate into countable clusters.</p>
      <div className="filter-group"><div className="filter-group-title"><b>Category layers</b><button onClick={() => { setPage(1); setCategories(new Set()); }}>Show all</button></div>{HAZARD_CATEGORIES.map((category) => <label className="category-toggle" key={category.id}><input type="checkbox" checked={categories.size === 0 || categories.has(category.id)} onChange={() => { if (categories.size === 0) { setPage(1); setCategories(new Set(HAZARD_CATEGORIES.filter((item) => item.id !== category.id).map((item) => item.id))); } else toggleCategory(category.id); }} /><span className="legend-code">{category.code}</span><span>{category.label}</span></label>)}</div>
      <div className="filter-group"><div className="filter-group-title"><b>Refine evidence</b><Filter size={15} /></div><div className="field-grid"><label>From<input type="date" value={from} onChange={(e) => { setPage(1); setFrom(e.target.value); }} /></label><label>To<input type="date" value={to} onChange={(e) => { setPage(1); setTo(e.target.value); }} /></label></div><label>Minimum severity<select value={severity} onChange={(e) => { setPage(1); setSeverity(e.target.value); }}><option value="">Any severity</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}+ / 5</option>)}</select></label><label>Verification status<select value={verification} onChange={(e) => { setPage(1); setVerification(e.target.value); }}><option value="">All statuses</option><option value="verified">Verified</option><option value="community">Unverified community</option><option value="pending">Pending review</option></select></label><label>Report type<select value={reportType} onChange={(e) => { setPage(1); setReportType(e.target.value); }}><option value="">All report types</option><option value="community">Community</option><option value="official">Official</option></select></label></div>
      <div className="map-legend"><b>Reading a marker</b><p><span className="legend-code">RD</span> Category code ensures meaning is not carried by color alone.</p><p><span className="severity-sample">4</span> Small number = observed severity out of five.</p><p><i className="verification-sample" /> Dashed outline = pending/unverified; solid = verified.</p></div>
    </aside>
    <main className="explorer-map"><SafetyMap worldView hazards={zoom >= 12 ? hazards : []} clusters={zoom < 12 ? clusters : []} onViewportChange={viewport} onHazardSelect={setSelected} /><button className="mobile-filter-button button primary" onClick={() => setFiltersOpen(true)}><Filter size={16} />Filters & layers</button><div className="viewport-status" role="status"><span className={loading ? "loader dark" : "live-dot"} />{status}</div>{dataNotice && <div className="demo-notice"><AlertTriangle size={15} />{dataNotice}</div>}</main>
    <section className="report-stream"><div className="stream-heading"><div><span className="eyebrow">Viewport results</span><h2>{pagination.total} reports</h2></div><button className="icon-button" onClick={exportPage} title="Export current page as GeoJSON" disabled={!hazards.length}><Download size={17} /></button></div><div className="stream-list">{loading && <div className="stream-loading"><span className="loader dark" />Loading this viewport…</div>}{!loading && !hazards.length && <div className="empty-state"><MapPin /><h3>No reports match</h3><p>Try another area, zoom level, or filter combination. Empty results never mean an area is safe.</p></div>}{hazards.map((hazard) => { const category = HAZARD_CATEGORIES.find((item) => item.id === hazard.category); return <motion.button layout key={hazard.id} className={`stream-card ${selected?.id === hazard.id ? "active" : ""}`} onClick={() => setSelected(hazard)} initial={{ opacity: 0 }} animate={{ opacity: 1 }}><span className="legend-code">{category?.code}</span><div><b>{category?.short}</b><p>{hazard.description}</p><small>{hazard.address || "Approximate map location"}</small><div className="report-tags"><span>{verificationLabel[hazard.verification]}</span><span>Severity {hazard.severity}/5</span>{hazard.isDemo && <span>Demonstration</span>}</div></div><ChevronRight size={16} /></motion.button>; })}</div><div className="pagination"><button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft size={16} />Previous</button><span>Page {pagination.page} / {pagination.pages}</span><button disabled={page >= pagination.pages} onClick={() => setPage((p) => p + 1)}>Next<ChevronRight size={16} /></button></div></section>
    <AnimatePresence>{selected && <motion.aside className="hazard-detail" initial={{ opacity: 0, x: 35 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 25 }}><button className="icon-button detail-close" onClick={() => setSelected(null)}><X size={18} /></button><span className="eyebrow">Report detail</span><h2>{HAZARD_CATEGORIES.find((item) => item.id === selected.category)?.label}</h2><div className="report-tags"><span>{verificationLabel[selected.verification]}</span><span>{selected.reportType}</span>{selected.isDemo && <span>Demonstration data</span>}</div><p className="detail-description">{selected.description}</p><dl><div><dt>Approximate location</dt><dd>{selected.address || `${selected.latitude.toFixed(3)}, ${selected.longitude.toFixed(3)}`}</dd></div><div><dt>Report date</dt><dd>{new Date(selected.occurredAt).toLocaleString()}</dd></div><div><dt>Observed severity</dt><dd>{selected.severity} / 5</dd></div><div><dt>Independent confirmations</dt><dd>{selected.confirmationCount}</dd></div><div><dt>Source</dt><dd>{selected.source}</dd></div></dl>{selected.hasPhoto && <img className="hazard-photo" src={`/api/hazards/${selected.id}/photo`} alt="Community-submitted report context with metadata removed" />}<button className="button primary full" onClick={() => confirm(selected)}><CheckCircle2 size={17} />I independently observed this too</button><p className="privacy-note">Confirm only if you have independent knowledge. One browser or account can confirm a report once. A confirmation is not official verification.</p></motion.aside>}</AnimatePresence>
    <ReportDialog open={reportOpen} onClose={() => setReportOpen(false)} onReported={(hazard, message) => { setHazards((current) => [hazard, ...current]); setSelected(hazard); setStatus(message); load(); }} />
    <SOSDialog open={sosOpen} onClose={() => setSosOpen(false)} />
  </div>;
}
