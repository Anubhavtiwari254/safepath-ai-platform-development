"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Check, Download, Edit3, LogOut, Mail, MapPin, Phone, Plus, Route, ShieldCheck, Siren, Trash2, UserRound, X } from "lucide-react";
import SOSDialog from "./SOSDialog";
import type { EmergencyContact, Hazard, RouteResult } from "@/lib/types";

interface User { id: string; name: string; email: string; role: string; countryCode: string }
interface Saved { id: string; name: string; originLabel: string; destinationLabel: string; mode: string; selectedRouteId: string; route: RouteResult; createdAt: string }
interface Share { id: string; createdAt: string; updatedAt: string; expiresAt: string; revokedAt: string | null; countryCode: string }
interface AccountData { user: User | null; databaseConfigured?: boolean; contacts?: EmergencyContact[]; routes?: Saved[]; reports?: Hazard[]; shares?: Share[] }
interface ModerationItem { event: { id: string; message: string; createdAt: string }; report: Hazard }
const emptyContact = { id: "", name: "", phone: "", email: "", methods: ["share"] };

export default function AccountDashboard() {
  const [data, setData] = useState<AccountData | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [auth, setAuth] = useState({ name: "", email: "", password: "", countryCode: "" });
  const [contact, setContact] = useState(emptyContact);
  const [contactOpen, setContactOpen] = useState(false);
  const [tab, setTab] = useState("contacts");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const [queue, setQueue] = useState<ModerationItem[]>([]);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/account", { cache: "no-store" });
      const account = await response.json();
      if (!response.ok) {
        setStatus(account.error || "Could not load account details.");
        setData({ user: null });
        return;
      }
      setData(account);
      if (account.databaseConfigured === false) {
        setStatus("DATABASE_URL is not configured yet. Add a PostgreSQL database (such as Neon) in Vercel Environment Variables to enable accounts, trusted contacts, saved journeys, and SOS links.");
      }
      if (account.user) {
        setAuth((current) => ({ ...current, name: account.user.name, countryCode: account.user.countryCode }));
        if (account.user.role === "admin") {
          const queueResponse = await fetch("/api/admin/queue", { cache: "no-store" });
          if (queueResponse.ok) setQueue((await queueResponse.json()).queue || []);
        }
      } else setQueue([]);
    } catch {
      setStatus("Could not reach the server. Please retry.");
      setData({ user: null });
    }
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  async function authenticate(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setStatus("");
    const response = await fetch(`/api/auth/${authMode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(auth) });
    const result = await response.json(); setStatus(result.message || result.error); setBusy(false);
    if (response.ok) { setAuth((current) => ({ ...current, password: "" })); await load(); }
  }

  async function logout() { await fetch("/api/auth/logout", { method: "POST" }); setData({ user: null }); setStatus("Signed out. Local route workspace remains on this device."); }

  async function submitContact(event: React.FormEvent) {
    event.preventDefault(); setBusy(true);
    const response = await fetch(contact.id ? `/api/contacts/${contact.id}` : "/api/contacts", { method: contact.id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(contact) });
    const result = await response.json(); setStatus(result.message || result.error); setBusy(false);
    if (response.ok) { setContact(emptyContact); setContactOpen(false); await load(); }
  }

  async function removeContact(id: string) {
    const response = await fetch(`/api/contacts/${id}`, { method: "DELETE" }); const result = await response.json(); setStatus(result.message || result.error); if (response.ok) load();
  }

  async function removeRoute(id: string) {
    const response = await fetch(`/api/routes/saved/${id}`, { method: "DELETE" }); const result = await response.json(); setStatus(result.message || result.error); if (response.ok) load();
  }

  function exportSaved(saved: Saved) {
    const route = saved.route;
    const geojson = { type: "Feature", properties: { name: saved.name, origin: saved.originLabel, destination: saved.destinationLabel, savedAt: saved.createdAt, route }, geometry: { type: "LineString", coordinates: route.geometry.map(([lat, lng]) => [lng, lat]) } };
    const url = URL.createObjectURL(new Blob([JSON.stringify(geojson, null, 2)], { type: "application/geo+json" })); const a = document.createElement("a"); a.href = url; a.download = `${saved.name.replace(/\W+/g, "-").toLowerCase()}.geojson`; a.click(); URL.revokeObjectURL(url);
    setStatus("Saved journey exported exactly as stored, including its historical safety assessment.");
  }

  async function revokeShare(id: string) {
    const response = await fetch("/api/emergency/revoke", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }); const result = await response.json(); setStatus(result.message || result.error); if (response.ok) load();
  }

  async function moderate(id: string, action: "verify" | "reject") {
    const response = await fetch(`/api/admin/hazards/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
    const result = await response.json(); setStatus(result.message || result.error);
    if (response.ok) { setQueue((current) => current.filter((item) => item.report.id !== id)); await load(); }
  }

  async function updateProfile(event: React.FormEvent) {
    event.preventDefault(); const response = await fetch("/api/account", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: auth.name, countryCode: auth.countryCode }) }); const result = await response.json(); setStatus(result.message || result.error); if (response.ok) load();
  }

  return <div className="account-shell"><header className="account-header"><Link href="/" className="explorer-back"><ArrowLeft size={17} />SafePath AI</Link><div><span className="eyebrow">Private workspace</span><h1>{data?.user ? `Good to see you, ${data.user.name.split(" ")[0]}.` : "Your safety workspace."}</h1></div><div>{data?.user && <button className="button secondary" onClick={logout}><LogOut size={16} />Sign out</button>}<button className="sos-button" onClick={() => setSosOpen(true)}><Siren size={18} />SOS</button></div></header>
    {status && <div className="account-status" role="status">{status}<button onClick={() => setStatus("")}><X size={15} /></button></div>}
    {!data ? <div className="account-loading"><span className="loader dark" />Loading account…</div> : !data.user ? <main className="auth-layout"><section className="auth-story"><span className="eyebrow">One account, useful control</span><h2>Keep the people<br />and journeys that <em>matter.</em></h2><div className="auth-benefits"><div><ShieldCheck /><span><b>Private by default</b><p>Only token hashes and salted scrypt password hashes are stored. Public reports never expose your identity.</p></span></div><div><UserRound /><span><b>Trusted contact control</b><p>Add, edit, remove, and choose native share, SMS draft, or email draft preferences.</p></span></div><div><Route /><span><b>Reusable journey context</b><p>Save complete route explanations and export their real geometry as GeoJSON.</p></span></div></div></section><motion.section className="auth-card" layout><div className="auth-tabs"><button className={authMode === "login" ? "active" : ""} onClick={() => setAuthMode("login")}>Sign in</button><button className={authMode === "register" ? "active" : ""} onClick={() => setAuthMode("register")}>Create account</button></div><h2>{authMode === "login" ? "Welcome back" : "Create your private workspace"}</h2><p>{authMode === "login" ? "Use your email and password to access saved information." : "No account is required for route planning, reporting, exporting, or anonymous SOS sharing."}</p><form onSubmit={authenticate}>{authMode === "register" && <><label>Your name<input value={auth.name} onChange={(e) => setAuth({ ...auth, name: e.target.value })} autoComplete="name" required minLength={2} /></label><label>Home emergency region <span className="optional">optional</span><input value={auth.countryCode} onChange={(e) => setAuth({ ...auth, countryCode: e.target.value.toUpperCase().slice(0, 2) })} placeholder="Two-letter code, e.g. IN or GB" maxLength={2} /></label></>}<label>Email address<input type="email" value={auth.email} onChange={(e) => setAuth({ ...auth, email: e.target.value })} autoComplete="email" required /></label><label>Password<input type="password" value={auth.password} onChange={(e) => setAuth({ ...auth, password: e.target.value })} autoComplete={authMode === "login" ? "current-password" : "new-password"} required minLength={authMode === "register" ? 10 : 1} />{authMode === "register" && <small>At least 10 characters, including a letter and number.</small>}</label><button className="button primary full" disabled={busy}>{busy ? "Please wait…" : authMode === "login" ? "Sign in securely" : "Create account"}</button></form><p className="privacy-note">Sessions use HTTP-only, SameSite cookies and cryptographically random tokens. Only SHA-256 session-token hashes are stored in PostgreSQL.</p></motion.section></main> : <main className="dashboard-main"><nav className="dashboard-tabs" aria-label="Dashboard sections">{[["contacts", "Trusted contacts", data.contacts?.length], ["journeys", "Saved journeys", data.routes?.length], ["reports", "My reports", data.reports?.length], ["shares", "SOS history", data.shares?.length], ["profile", "Profile", null]].map(([id, label, count]) => <button key={String(id)} className={tab === id ? "active" : ""} onClick={() => setTab(String(id))}>{label}{count !== null && <span>{count || 0}</span>}</button>)}{data.user.role === "admin" && <button className={tab === "moderation" ? "active" : ""} onClick={() => setTab("moderation")}>Moderation<span>{queue.length}</span></button>}</nav><AnimatePresence mode="wait"><motion.section key={tab} className="dashboard-content" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
      {tab === "contacts" && <><div className="dashboard-section-heading"><div><h2>Trusted contacts</h2><p>Used to prepare native share, SMS, or email actions. No automatic notification provider is configured.</p></div><button className="button primary" onClick={() => { setContact(emptyContact); setContactOpen(true); }}><Plus size={16} />Add contact</button></div><div className="contact-grid">{data.contacts?.map((item) => <article className="contact-card" key={item.id}><div className="contact-avatar">{item.name.slice(0, 1).toUpperCase()}</div><h3>{item.name}</h3>{item.phone && <a href={`tel:${item.phone}`}><Phone size={15} />{item.phone}</a>}{item.email && <a href={`mailto:${item.email}`}><Mail size={15} />{item.email}</a>}<div className="report-tags">{item.methods.map((method) => <span key={method}>{method}</span>)}</div><div className="card-actions"><button onClick={() => { setContact({ id: item.id, name: item.name, phone: item.phone, email: item.email, methods: item.methods }); setContactOpen(true); }}><Edit3 size={15} />Edit</button><button onClick={() => removeContact(item.id)}><Trash2 size={15} />Remove</button></div></article>)}{!data.contacts?.length && <div className="empty-state"><UserRound /><h3>No trusted contacts yet</h3><p>Add someone you would intentionally send an expiring location link to.</p></div>}</div></>}
      {tab === "journeys" && <><div className="dashboard-section-heading"><div><h2>Saved journeys</h2><p>Stored assessments are historical snapshots. Replan before travel for fresh routes and reports.</p></div><Link className="button primary" href="/">Plan a journey</Link></div><div className="saved-list">{data.routes?.map((saved) => <article key={saved.id}><span className="saved-icon"><Route /></span><div><h3>{saved.name}</h3><p>{saved.originLabel} → {saved.destinationLabel}</p><small>{saved.mode} · {saved.route.provider} · saved {new Date(saved.createdAt).toLocaleString()}</small></div><div className="saved-score"><b>{saved.route.safety.score ?? "—"}</b><span>{saved.route.safety.category}</span></div><button className="icon-button" onClick={() => exportSaved(saved)} title="Export GeoJSON"><Download size={17} /></button><button className="icon-button" onClick={() => removeRoute(saved.id)} title="Delete saved journey"><Trash2 size={17} /></button></article>)}{!data.routes?.length && <div className="empty-state"><Route /><h3>No saved journeys</h3><p>Plan and select a route, then choose Save. Export works without an account too.</p></div>}</div></>}
      {tab === "reports" && <><div className="dashboard-section-heading"><div><h2>My community reports</h2><p>Your identity stays private on public map responses. Moderation status remains visible here.</p></div><Link className="button primary" href="/map">Open report map</Link></div><div className="saved-list">{data.reports?.map((report) => <article key={report.id}><span className="saved-icon"><MapPin /></span><div><h3>{report.category.replaceAll("_", " ")}</h3><p>{report.description}</p><small>{report.address} · {new Date(report.occurredAt).toLocaleString()}</small></div><div className="report-tags"><span>{report.verification}</span><span>{report.confirmationCount} confirmations</span></div></article>)}{!data.reports?.length && <div className="empty-state"><MapPin /><h3>No account-linked reports</h3><p>Reports submitted while signed in appear here. Anonymous reports cannot be attached later.</p></div>}</div></>}
      {tab === "shares" && <><div className="dashboard-section-heading"><div><h2>Emergency share history</h2><p>Metadata only: raw sharing tokens and coordinate history are never listed here.</p></div><button className="button sos" onClick={() => setSosOpen(true)}><Siren size={16} />New SOS share</button></div><div className="saved-list">{data.shares?.map((share) => { const active = !share.revokedAt && new Date(share.expiresAt) > new Date(); return <article key={share.id}><span className="saved-icon"><Siren /></span><div><h3>{active ? "Active location share" : share.revokedAt ? "Revoked location share" : "Expired location share"}</h3><p>Created {new Date(share.createdAt).toLocaleString()}</p><small>Last update {new Date(share.updatedAt).toLocaleString()} · expires {new Date(share.expiresAt).toLocaleString()}</small></div><div className="report-tags"><span>{active ? "active" : share.revokedAt ? "revoked" : "expired"}</span><span>{share.countryCode || "region unknown"}</span></div>{active && <button className="button revoke" onClick={() => revokeShare(share.id)}>Revoke</button>}</article>; })}{!data.shares?.length && <div className="empty-state"><Siren /><h3>No SOS shares</h3><p>Shares you create while signed in appear here for owner-only revocation.</p></div>}</div></>}
      {tab === "moderation" && data.user.role === "admin" && <><div className="dashboard-section-heading"><div><h2>Report moderation queue</h2><p>Review observable detail and source quality. Verification is not a guarantee of safety.</p></div></div><div className="saved-list">{queue.map((item) => <article key={item.event.id}><span className="saved-icon"><ShieldCheck /></span><div><h3>{item.report.category.replaceAll("_", " ")} · severity {item.report.severity}/5</h3><p>{item.report.description}</p><small>{item.report.address} · {new Date(item.report.occurredAt).toLocaleString()} · {item.event.message}</small></div><button className="button primary" onClick={() => moderate(item.report.id, "verify")}>Verify</button><button className="button revoke" onClick={() => moderate(item.report.id, "reject")}>Reject</button></article>)}{!queue.length && <div className="empty-state"><ShieldCheck /><h3>Moderation queue is clear</h3><p>New report review events will appear here. Rejected reports leave public map and route analysis.</p></div>}</div></>}
      {tab === "profile" && <div className="profile-panel"><div><h2>Profile & emergency region</h2><p>Your home region provides a fallback emergency directory entry. Select the correct region manually during SOS when needed.</p></div><form onSubmit={updateProfile}><label>Name<input value={auth.name} onChange={(e) => setAuth({ ...auth, name: e.target.value })} /></label><label>Email<input value={data.user.email} disabled /></label><label>Home country code<input value={auth.countryCode} onChange={(e) => setAuth({ ...auth, countryCode: e.target.value.toUpperCase().slice(0, 2) })} maxLength={2} placeholder="IN, GB, US, JP…" /></label><button className="button primary"><Check size={16} />Update profile</button></form></div>}
    </motion.section></AnimatePresence></main>}
    <AnimatePresence>{contactOpen && <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><motion.form className="contact-dialog" onSubmit={submitContact} initial={{ scale: 0.96, y: 25 }} animate={{ scale: 1, y: 0 }}><header className="dialog-header"><div><h2>{contact.id ? "Edit trusted contact" : "Add trusted contact"}</h2><p>Contact details are visible only in your account and used for actions you initiate.</p></div><button type="button" className="icon-button" onClick={() => setContactOpen(false)}><X /></button></header><label>Name<input value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} required /></label><label>Phone<input value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} placeholder="+country code and number" /></label><label>Email<input type="email" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} /></label><fieldset><legend>Preferred communication methods</legend>{[["share", "Native device share"], ["sms", "SMS draft"], ["email", "Email draft"]].map(([id, label]) => <label className="check-label" key={id}><input type="checkbox" checked={contact.methods.includes(id)} onChange={() => setContact({ ...contact, methods: contact.methods.includes(id) ? contact.methods.filter((method) => method !== id) : [...contact.methods, id] })} />{label}</label>)}</fieldset><p className="privacy-note">These preferences do not send anything automatically. Your device or email client must complete the action.</p><button className="button primary full" disabled={busy}>{contact.id ? "Save contact changes" : "Add trusted contact"}</button></motion.form></motion.div>}</AnimatePresence>
    <SOSDialog open={sosOpen} onClose={() => { setSosOpen(false); if (data?.user) load(); }} />
  </div>;
}
