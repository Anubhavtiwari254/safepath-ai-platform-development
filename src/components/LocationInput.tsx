"use client";

import { useEffect, useRef, useState } from "react";
import { LocateFixed, MapPin, Search } from "lucide-react";
import type { Place } from "@/lib/types";

interface Props {
  label: string;
  value: Place | null;
  onChange: (place: Place | null) => void;
  placeholder?: string;
  allowCurrentLocation?: boolean;
  compact?: boolean;
}

export default function LocationInput({ label, value, onChange, placeholder = "City, address, landmark or place", allowCurrentLocation = true, compact = false }: Props) {
  const [query, setQuery] = useState(value?.shortLabel || "");
  const [prevValue, setPrevValue] = useState(value);
  const [results, setResults] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const requestNumber = useRef(0);

  if (value !== prevValue) {
    setPrevValue(value);
    if (value) {
      setQuery(value.shortLabel || value.label);
      setResults([]);
      setOpen(false);
    }
  }

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 3 || (value && trimmed === (value.shortLabel || value.label))) {
      return;
    }
    const current = ++requestNumber.current;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setStatus("Searching worldwide places…");
      try {
        const response = await fetch(`/api/geocode/search?q=${encodeURIComponent(trimmed)}&limit=6`, { signal: controller.signal });
        const data = await response.json();
        if (current !== requestNumber.current) return;
        if (!response.ok) throw new Error(data.error || "Search failed");
        setResults(data.results || []);
        setOpen(true);
        setActive(-1);
        setStatus(data.results?.length ? `${data.results.length} suggestions · ${data.provider}` : "No matching places found. Try a region or country name.");
      } catch (error) {
        if ((error as Error)?.name === "AbortError") return;
        if (current === requestNumber.current) setStatus(error instanceof Error ? error.message : "Search unavailable");
      } finally { if (current === requestNumber.current) setLoading(false); }
    }, 380);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, value]);

  function select(place: Place) {
    setQuery(place.shortLabel || place.label);
    setOpen(false);
    setResults([]);
    setStatus(`Selected ${place.label}`);
    onChange(place);
  }

  function currentLocation() {
    if (!navigator.geolocation) return setStatus("This browser does not support geolocation.");
    setStatus("Requesting your permission to use location…");
    navigator.geolocation.getCurrentPosition(async (position) => {
      const { latitude, longitude } = position.coords;
      try {
        const response = await fetch(`/api/geocode/reverse?lat=${latitude}&lng=${longitude}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        select(data.result);
      } catch {
        select({ id: `coordinate-${latitude}-${longitude}`, label: `Current location (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`, shortLabel: "Current location", latitude, longitude, source: "Browser geolocation" });
      }
    }, (error) => setStatus(`Location not used: ${error.message}. You can search by address instead.`), { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
  }

  function keyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" && results.length) { event.preventDefault(); setOpen(true); setActive((active + 1) % results.length); }
    if (event.key === "ArrowUp" && results.length) { event.preventDefault(); setActive((active - 1 + results.length) % results.length); }
    if (event.key === "Enter" && open && active >= 0) { event.preventDefault(); select(results[active]); }
    if (event.key === "Escape") { setOpen(false); setActive(-1); }
  }

  return (
    <div className={`location-field ${compact ? "compact" : ""}`}>
      <label htmlFor={`place-${label.replace(/\W/g, "")}`}>{label}</label>
      <div className="location-input-row">
        <MapPin size={17} aria-hidden="true" />
        <input
          id={`place-${label.replace(/\W/g, "")}`}
          value={query}
          onChange={(event) => {
            const nextQuery = event.target.value;
            setQuery(nextQuery);
            if (nextQuery.trim().length < 3) { setResults([]); setOpen(false); }
            onChange(null);
          }}
          onFocus={() => results.length && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 160)}
          onKeyDown={keyDown}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls={`suggestions-${label.replace(/\W/g, "")}`}
          aria-activedescendant={active >= 0 ? `place-option-${label.replace(/\W/g, "")}-${active}` : undefined}
        />
        {loading ? <span className="input-spinner" aria-label="Searching" /> : <Search size={15} className="input-search" aria-hidden="true" />}
        {allowCurrentLocation && <button type="button" onClick={currentLocation} className="locate-input" aria-label={`Use current location for ${label}`} title="Use current location"><LocateFixed size={17} /></button>}
      </div>
      {open && results.length > 0 && (
        <ul className="place-suggestions" id={`suggestions-${label.replace(/\W/g, "")}`} role="listbox">
          {results.map((place, index) => <li key={place.id} id={`place-option-${label.replace(/\W/g, "")}-${index}`} role="option" aria-selected={index === active}>
            <button type="button" className={index === active ? "active" : ""} onMouseDown={(event) => event.preventDefault()} onClick={() => select(place)} onMouseEnter={() => setActive(index)}>
              <strong>{place.shortLabel}</strong><span>{place.label}</span><small>{place.source}</small>
            </button>
          </li>)}
        </ul>
      )}
      <div className="location-status" aria-live="polite">{status}</div>
    </div>
  );
}
