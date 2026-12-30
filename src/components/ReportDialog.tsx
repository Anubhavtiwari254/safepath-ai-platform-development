"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Camera, CheckCircle2, MapPin, ShieldAlert, X } from "lucide-react";
import LocationInput from "./LocationInput";
import SafetyMap from "./SafetyMap";
import { HAZARD_CATEGORIES, type Coordinate, type Hazard, type HazardCategory, type Place } from "@/lib/types";

function localDateTime(offsetHours = -1) {
  const date = new Date(Date.now() + offsetHours * 3600000);
  date.setSeconds(0, 0);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export default function ReportDialog({ open, onClose, onReported }: { open: boolean; onClose: () => void; onReported: (hazard: Hazard, message: string) => void }) {
  const [place, setPlace] = useState<Place | null>(null);
  const [location, setLocation] = useState<Coordinate | null>(null);
  const [category, setCategory] = useState<HazardCategory>("streetlight");
  const [severity, setSeverity] = useState(3);
  const [description, setDescription] = useState("");
  const [occurredAt, setOccurredAt] = useState(() => localDateTime(-1));
  const [maxOccurredAt, setMaxOccurredAt] = useState(() => localDateTime(0));
  const [photo, setPhoto] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState("");
  const [statusTone, setStatusTone] = useState<"info" | "error">("info");
  const [success, setSuccess] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      setOccurredAt(localDateTime(-1));
      setMaxOccurredAt(localDateTime(0));
      setSuccess("");
      setStatus("");
      setStatusTone("info");
    }, 0);
    return () => clearTimeout(timer);
  }, [open]);

  function showStatus(message: string, tone: "info" | "error" = "info") {
    setStatus(message);
    setStatusTone(tone);
  }

  async function pickLocation(coordinate: Coordinate) {
    setLocation(coordinate);
    setPlace({ id: "map-pin", label: `Map pin (${coordinate[0].toFixed(5)}, ${coordinate[1].toFixed(5)})`, shortLabel: "Selected map pin", latitude: coordinate[0], longitude: coordinate[1], source: "Interactive map" });
    showStatus("Finding an approximate address…", "info");
    try {
      const response = await fetch(`/api/geocode/reverse?lat=${coordinate[0]}&lng=${coordinate[1]}`);
      const data = await response.json();
      if (response.ok && data.result) setPlace(data.result);
      showStatus(response.ok ? "Approximate address added; the pin remains authoritative." : "Map pin selected; address lookup unavailable.", "info");
    } catch {
      showStatus("Map pin selected; address lookup unavailable.", "info");
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!location) return showStatus("Select the report location on the map or search for an address.", "error");
    if (description.trim().length < 20) return showStatus("Add at least 20 characters describing what you directly observed.", "error");
    const parsedDate = new Date(occurredAt);
    if (!occurredAt || Number.isNaN(parsedDate.getTime())) return showStatus("Enter a valid incident date and time.", "error");

    setSubmitting(true);
    showStatus("Validating and saving report…", "info");
    setSuccess("");
    const form = new FormData();
    form.set("category", category);
    form.set("description", description.trim());
    form.set("latitude", String(location[0]));
    form.set("longitude", String(location[1]));
    form.set("address", place?.label || "");
    form.set("occurredAt", parsedDate.toISOString());
    form.set("severity", String(severity));
    if (photo) form.set("photo", photo);
    try {
      const response = await fetch("/api/hazards", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Report could not be saved");
      setStatus("");
      setSuccess(data.message);
      onReported(data.report, data.message);
      setDescription("");
      setPhoto(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (error) {
      showStatus(error instanceof Error ? error.message : "Submission failed", "error");
    } finally {
      setSubmitting(false);
    }
  }

  return <AnimatePresence>{open && <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <motion.section className="report-dialog" role="dialog" aria-modal="true" aria-labelledby="report-title" initial={{ opacity: 0, y: 40, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 30, scale: 0.98 }} transition={{ type: "spring", stiffness: 280, damping: 28 }}>
      <header className="dialog-header"><div><span className="eyebrow"><ShieldAlert size={14} /> Community observation</span><h2 id="report-title">Report a safety concern</h2><p>Share observable facts. Reports are public without your identity and begin as pending.</p></div><button type="button" className="icon-button" onClick={onClose} aria-label="Close report form"><X /></button></header>
      <form onSubmit={submit} className="report-layout">
        <div className="report-map-column">
          <LocationInput label="Report address or place" value={place} onChange={(selected) => { setPlace(selected); setLocation(selected ? [selected.latitude, selected.longitude] : null); }} placeholder="Search any worldwide address" compact />
          <SafetyMap worldView reportLocation={location} onMapClick={pickLocation} className="report-map" />
          <p className="map-instruction"><MapPin size={14} /> Click the map or drag the pin. Public coordinates are rounded to approximately 100 m.</p>
        </div>
        <div className="report-fields">
          <label>Incident category<select value={category} onChange={(event) => setCategory(event.target.value as HazardCategory)}>{HAZARD_CATEGORIES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
          <label>What did you observe?<textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Example: Two streetlights beside the north entrance are not working. The nearby footpath is dark, but the main road is lit." maxLength={1200} required /><small>{description.length}/1,200 · Avoid names, accusations, number plates, or private details.</small></label>
          <div className="field-grid"><label>Incident date & time<input type="datetime-local" value={occurredAt} max={maxOccurredAt} onChange={(event) => setOccurredAt(event.target.value)} required /></label><label>Photo <span className="optional">optional</span><span className="file-input"><Camera size={16} /><input ref={fileInputRef} type="file" aria-label="Upload optional report photograph" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files?.[0] || null; if (file && file.size > 5 * 1024 * 1024) { showStatus("Photo must be 5 MB or smaller.", "error"); event.target.value = ""; setPhoto(null); } else setPhoto(file); }} /><span>{photo ? photo.name : "JPEG, PNG, WebP · 5 MB"}</span></span></label></div>
          <fieldset className="severity-field"><legend>Observed severity</legend><div>{[1, 2, 3, 4, 5].map((level) => <button key={level} type="button" className={severity === level ? "active" : ""} onClick={() => setSeverity(level)} aria-pressed={severity === level}><b>{level}</b><span>{["Minor", "Low", "Moderate", "Serious", "Critical"][level - 1]}</span></button>)}</div><small>Severity describes the reported conditions, not a validated threat assessment.</small></fieldset>
          {status && <p className={`form-status ${statusTone}`} role={statusTone === "error" ? "alert" : "status"}>{status}</p>}
          {success && <p className="form-status success" role="status"><CheckCircle2 size={17} />{success}</p>}
          <div className="dialog-actions"><button type="button" className="button secondary" onClick={onClose}>{success ? "Close" : "Cancel"}</button><button type="submit" className="button primary" disabled={submitting || Boolean(success)}>{submitting ? <><span className="loader" />Saving…</> : "Submit for review"}</button></div>
          <p className="privacy-note">Location is approximate. EXIF/GPS photo metadata is stripped. Submissions are rate-limited, checked for duplicates, and queued for moderation. No external administrator delivery is claimed.</p>
        </div>
      </form>
    </motion.section>
  </motion.div>}</AnimatePresence>;
}
