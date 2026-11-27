"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Check, Clipboard, Clock3, Mail, MessageSquare, Phone, Send, ShieldX, X } from "lucide-react";
import type { EmergencyContact, EmergencyNumbers } from "@/lib/types";

interface ShareResult { id: string; token: string; url: string; expiresAt: string; emergency: EmergencyNumbers; delivery: { message: string }; warning: string }
interface Coordinates { latitude: number; longitude: number; accuracy: number }

export default function SOSDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [coordinates, setCoordinates] = useState<Coordinates | null>(null);
  const [countryCode, setCountryCode] = useState("");
  const [countries, setCountries] = useState<EmergencyNumbers[]>([]);
  const [duration, setDuration] = useState(30);
  const [share, setShare] = useState<ShareResult | null>(null);
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [status, setStatus] = useState("No location has been requested or shared.");
  const [sharingState, setSharingState] = useState("Not shared");
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  const lastUpdate = useRef(0);

  useEffect(() => {
    if (!open) return;
    fetch("/api/emergency/numbers").then((r) => r.json()).then((data) => setCountries(data.directory || [])).catch(() => undefined);
    fetch("/api/contacts").then((r) => r.ok ? r.json() : null).then((data) => data && setContacts(data.contacts || [])).catch(() => undefined);
  }, [open]);

  useEffect(() => {
    if (!live || !share || !navigator.geolocation) return;
    const watch = navigator.geolocation.watchPosition((position) => {
      if (Date.now() - lastUpdate.current < 20000) return;
      lastUpdate.current = Date.now();
      const next = { latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy };
      setCoordinates(next);
      fetch("/api/emergency/update", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: share.token, ...next }) }).then(async (response) => {
        const data = await response.json();
        setStatus(response.ok ? `Live location updated at ${new Date(data.updatedAt).toLocaleTimeString()}.` : `Live update failed: ${data.error}`);
      }).catch(() => setStatus("Live update failed: network unavailable. The previous shared location remains until expiry."));
    }, (error) => setStatus(`Live update unavailable: ${error.message}`), { enableHighAccuracy: true, maximumAge: 15000, timeout: 15000 });
    return () => navigator.geolocation.clearWatch(watch);
  }, [live, share]);

  function requestLocation() {
    if (!navigator.geolocation) return setStatus("Geolocation is unavailable. SafePath cannot create a location link without coordinates.");
    setBusy(true); setStatus("Waiting for your browser location permission…");
    navigator.geolocation.getCurrentPosition(async (position) => {
      const next = { latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy };
      setCoordinates(next);
      setStatus(`Location obtained at ±${Math.round(next.accuracy)} m. It has not been sent to SafePath yet.`);
      setBusy(false);
      // Deliberately do not reverse geocode here: before the consent step,
      // coordinates remain in the browser and are not sent to SafePath or OSM.
    }, (error) => { setBusy(false); setStatus(`Location was not obtained: ${error.message}. Nothing was shared.`); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }

  async function createShare() {
    if (!coordinates) return;
    setBusy(true); setStatus("Creating a cryptographically secure, expiring link…");
    try {
      const response = await fetch("/api/emergency/share", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...coordinates, countryCode, durationMinutes: duration, consent: true }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setShare(data); setSharingState("Secure link created; not sent"); setStatus(data.delivery.message);
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not create sharing link"); }
    finally { setBusy(false); }
  }

  async function nativeShare() {
    if (!share) return;
    const text = `SafePath AI: my consented location is available until ${new Date(share.expiresAt).toLocaleString()}. This link can be revoked.`;
    if (navigator.share) {
      try { await navigator.share({ title: "My SafePath location", text, url: share.url }); setSharingState("Native share completed; delivery not independently confirmed"); }
      catch (error) { if ((error as Error).name !== "AbortError") setStatus("Native sharing failed. Copy the link instead."); }
    } else await copyLink();
  }

  async function copyLink() {
    if (!share) return;
    try { await navigator.clipboard.writeText(share.url); setSharingState("Link copied; not delivered"); setStatus("Link copied to your clipboard. Send it to a trusted contact yourself."); }
    catch { setStatus(`Copy this link manually: ${share.url}`); }
  }

  async function revoke() {
    if (!share) return;
    setBusy(true);
    const response = await fetch("/api/emergency/revoke", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: share.token }) });
    const data = await response.json();
    setStatus(data.message || data.error); setBusy(false);
    if (response.ok) { setShare(null); setLive(false); setSharingState("Revoked; coordinates no longer accessible"); }
  }

  const emergency = share?.emergency || countries.find((item) => item.countryCode === countryCode);

  return <AnimatePresence>{open && <motion.div className="modal-backdrop sos-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
    <motion.section className="sos-dialog" role="alertdialog" aria-modal="true" aria-labelledby="sos-title" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}>
      <header className="dialog-header"><div><span className="eyebrow"><AlertTriangle size={14} /> Consent required</span><h2 id="sos-title">Emergency location sharing</h2><p>SafePath AI is not a replacement for emergency services.</p></div><button className="icon-button" onClick={onClose} aria-label="Close SOS panel"><X /></button></header>
      <div className="sos-body">
        <div className="sos-main">
          {!share ? <>
            <div className="sos-step"><span>01</span><div><h3>Understand what will be shared</h3><p>Only your current coordinates, accuracy, update time, and regional emergency numbers. The link expires after {duration} minutes and can be revoked. No permanent public location page is created.</p></div></div>
            <div className="sos-step"><span>02</span><div><h3>Request your current location</h3><p>Your browser will ask permission. Coordinates are not submitted until you explicitly choose “Create secure link”.</p><button className="button sos" onClick={requestLocation} disabled={busy}>{busy ? "Waiting…" : coordinates ? "Refresh current location" : "Allow location access"}</button></div></div>
            {coordinates && <motion.div className="location-consent" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}><div><small>Latitude</small><strong>{coordinates.latitude.toFixed(6)}</strong></div><div><small>Longitude</small><strong>{coordinates.longitude.toFixed(6)}</strong></div><div><small>Accuracy</small><strong>±{Math.round(coordinates.accuracy)} m</strong></div><label>Link expires after<select value={duration} onChange={(e) => setDuration(Number(e.target.value))}><option value={15}>15 minutes</option><option value={30}>30 minutes</option><option value={60}>60 minutes</option></select></label><label>Emergency region<select value={countryCode} onChange={(e) => setCountryCode(e.target.value)}><option value="">Not identified</option>{countries.map((country) => <option key={country.countryCode} value={country.countryCode}>{country.country}</option>)}</select></label><button className="button sos full" onClick={createShare} disabled={busy}>Create secure link — I consent</button></motion.div>}
          </> : <motion.div className="share-created" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }}><span className="success-seal"><Check /></span><h3>Secure location link created</h3><p className="share-url">{share.url}</p><div className="expiry"><Clock3 size={16} /> Expires {new Date(share.expiresAt).toLocaleString()}</div><p className="delivery-state"><b>{sharingState}</b><br />Link creation does not mean an alert was delivered.</p><div className="share-actions"><button className="button sos" onClick={nativeShare}><Send size={17} /> Share from device</button><button className="button secondary" onClick={copyLink}><Clipboard size={17} /> Copy link</button></div><label className="live-toggle"><input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} /><span><b>Update this link with my live location</b><small>Updates at most every 20 seconds while this panel is open. Stop updates or revoke at any time.</small></span></label><button className="button revoke" onClick={revoke} disabled={busy}><ShieldX size={17} /> Revoke location access now</button></motion.div>}
          <p className="sos-status" role="status">{status}</p>
        </div>
        <aside className="emergency-aside"><h3><Phone size={18} /> Call emergency services</h3>{emergency ? <><p>{emergency.country}</p><a href={`tel:${emergency.general || emergency.police}`} className="emergency-number"><small>General / police</small><strong>{emergency.general || emergency.police}</strong></a><div className="emergency-grid"><a href={`tel:${emergency.ambulance}`}>Ambulance <b>{emergency.ambulance}</b></a><a href={`tel:${emergency.fire}`}>Fire <b>{emergency.fire}</b></a></div>{emergency.note && <small>{emergency.note}</small>}</> : <p>Select a region to view maintained emergency numbers. Verify the official local number where you are.</p>}<hr /><h3>Trusted contacts</h3>{contacts.length ? <ul className="sos-contacts">{contacts.map((contact) => <li key={contact.id}><div><b>{contact.name}</b><small>{contact.methods.join(" · ")}</small></div>{share && contact.phone && <a href={`sms:${contact.phone}?body=${encodeURIComponent(`My SafePath location: ${share.url}`)}`} aria-label={`Text ${contact.name}`}><MessageSquare size={16} /></a>}{share && contact.email && <a href={`mailto:${contact.email}?subject=My SafePath location&body=${encodeURIComponent(share.url)}`} aria-label={`Email ${contact.name}`}><Mail size={16} /></a>}</li>)}</ul> : <p className="muted">Sign in and add contacts in your dashboard for quick SMS/email drafts. Automatic delivery is not configured.</p>}<div className="emergency-warning"><AlertTriangle size={16} /><span>If there is immediate danger, contact local emergency services directly. Do not wait for a SafePath link.</span></div></aside>
      </div>
    </motion.section>
  </motion.div>}</AnimatePresence>;
}
