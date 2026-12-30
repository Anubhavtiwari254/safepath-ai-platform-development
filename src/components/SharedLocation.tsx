"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, Clock3, Phone, RefreshCw, ShieldX } from "lucide-react";
import SafetyMap from "./SafetyMap";
import type { EmergencyNumbers } from "@/lib/types";

interface LocationData { location: { latitude: number; longitude: number; accuracy: number; updatedAt: string; expiresAt: string }; emergency: EmergencyNumbers; privacy: string; warning: string }

export default function SharedLocation({ token }: { token: string }) {
  const [data, setData] = useState<LocationData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const response = await fetch(`/api/emergency/location/${encodeURIComponent(token)}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Location unavailable"); setData(null); }
      else { setData(result); setError(""); }
    } catch { if (!silent) setError("Network unavailable. No location could be retrieved."); }
    finally { setLoading(false); }
  }, [token]);
  useEffect(() => {
    const kick = setTimeout(() => { void load(); }, 0);
    const refresh = setInterval(() => { void load(true); }, 30000);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearTimeout(kick); clearInterval(refresh); clearInterval(clock); };
  }, [load]);
  const remaining = data ? Math.max(0, new Date(data.location.expiresAt).getTime() - now) : 0;
  const minutes = Math.floor(remaining / 60000); const seconds = Math.floor((remaining % 60000) / 1000);

  return <div className="shared-shell"><header className="account-header"><Link href="/" className="explorer-back"><ArrowLeft size={17} />SafePath AI</Link><div><span className="eyebrow">Expiring, consented location</span><h1>Someone shared their location with you.</h1></div><button className="button secondary" onClick={() => load()}><RefreshCw size={16} />Refresh</button></header>{loading ? <div className="account-loading"><span className="loader dark" />Validating sharing token…</div> : error || !data ? <main className="invalid-share"><ShieldX /><h2>Location no longer available</h2><p>{error}</p><p>SafePath does not provide a permanent public location URL. Ask the person to create a new link only if they choose to.</p><Link className="button primary" href="/">Open SafePath AI</Link></main> : <main className="shared-layout"><section className="shared-map"><SafetyMap liveLocation={data.location} /><div className="shared-expiry"><Clock3 size={18} /><div><b>{minutes}m {seconds.toString().padStart(2, "0")}s remaining</b><span>Expires {new Date(data.location.expiresAt).toLocaleString()}</span></div></div></section><aside className="shared-details"><span className="eyebrow">Latest available snapshot</span><h2>{data.location.latitude.toFixed(5)}, {data.location.longitude.toFixed(5)}</h2><p>Updated {new Date(data.location.updatedAt).toLocaleString()} · accuracy approximately ±{Math.round(data.location.accuracy)} metres.</p><div className="data-notice"><AlertTriangle size={16} />This page refreshes every 30 seconds. An old timestamp may mean updates stopped, the device is offline, or the owner closed their SOS panel.</div><dl><div><dt>Access</dt><dd>Token validated; not revoked or expired</dd></div><div><dt>History</dt><dd>Not available; latest consented location only</dd></div><div><dt>Region</dt><dd>{data.emergency.country}</dd></div></dl><h3><Phone size={17} />Local emergency numbers</h3><a className="emergency-number" href={`tel:${data.emergency.general || data.emergency.police}`}><small>General / police</small><strong>{data.emergency.general || data.emergency.police}</strong></a><div className="emergency-grid"><a href={`tel:${data.emergency.ambulance}`}>Ambulance <b>{data.emergency.ambulance}</b></a><a href={`tel:${data.emergency.fire}`}>Fire <b>{data.emergency.fire}</b></a></div><p className="emergency-warning"><AlertTriangle size={16} />{data.warning} If someone is in immediate danger, contact local emergency services directly.</p><p className="privacy-note">{data.privacy} Do not republish this link without the person’s consent.</p></aside></main>}</div>;
}
