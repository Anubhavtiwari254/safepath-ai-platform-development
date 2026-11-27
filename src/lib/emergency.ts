import type { EmergencyNumbers } from "./types";

/** Maintained starter directory. Verify locally before travel; configuration can override entries. */
const DIRECTORY: EmergencyNumbers[] = [
  { country: "India", countryCode: "IN", police: "112", ambulance: "112", fire: "101", general: "112", note: "112 is the national emergency response number." },
  { country: "United Kingdom", countryCode: "GB", police: "999", ambulance: "999", fire: "999", general: "999 / 112", note: "101 is the non-emergency police number." },
  { country: "United States", countryCode: "US", police: "911", ambulance: "911", fire: "911", general: "911" },
  { country: "Canada", countryCode: "CA", police: "911", ambulance: "911", fire: "911", general: "911" },
  { country: "Japan", countryCode: "JP", police: "110", ambulance: "119", fire: "119", note: "Police and fire/ambulance use different numbers." },
  { country: "Kenya", countryCode: "KE", police: "999", ambulance: "999", fire: "999", general: "999 / 112", note: "Availability can vary by area." },
  { country: "Brazil", countryCode: "BR", police: "190", ambulance: "192", fire: "193", note: "SAMU ambulance: 192; Military Police: 190." },
  { country: "Australia", countryCode: "AU", police: "000", ambulance: "000", fire: "000", general: "000", note: "112 works from mobile phones where coverage exists." },
  { country: "Germany", countryCode: "DE", police: "110", ambulance: "112", fire: "112", general: "112" },
  { country: "France", countryCode: "FR", police: "17", ambulance: "15", fire: "18", general: "112" },
  { country: "Spain", countryCode: "ES", police: "091", ambulance: "112", fire: "112", general: "112" },
  { country: "South Africa", countryCode: "ZA", police: "10111", ambulance: "10177", fire: "10177", general: "112 (mobile)", note: "112 from a mobile connects to emergency services." },
  { country: "Mexico", countryCode: "MX", police: "911", ambulance: "911", fire: "911", general: "911" },
  { country: "Singapore", countryCode: "SG", police: "999", ambulance: "995", fire: "995" },
  { country: "United Arab Emirates", countryCode: "AE", police: "999", ambulance: "998", fire: "997" },
  { country: "New Zealand", countryCode: "NZ", police: "111", ambulance: "111", fire: "111", general: "111" },
  { country: "Netherlands", countryCode: "NL", police: "112", ambulance: "112", fire: "112", general: "112" },
  { country: "Italy", countryCode: "IT", police: "113", ambulance: "118", fire: "115", general: "112" },
  { country: "Indonesia", countryCode: "ID", police: "110", ambulance: "118 / 119", fire: "113", general: "112 (selected areas)", note: "Coverage differs by locality." },
  { country: "Argentina", countryCode: "AR", police: "911", ambulance: "107", fire: "100", general: "911 (many areas)" },
];

export function emergencyNumbers(countryCode = ""): EmergencyNumbers {
  const normalized = countryCode.toUpperCase();
  const found = DIRECTORY.find((entry) => entry.countryCode === normalized);
  if (found) return found;
  return {
    country: "Region not identified",
    countryCode: normalized || "—",
    police: "112 / 911",
    ambulance: "112 / 911",
    fire: "112 / 911",
    general: "112 or 911",
    note: "No verified regional entry was found. Check the local official emergency number before relying on this fallback; 112 and 911 are not universal.",
  };
}

export const emergencyDirectory = DIRECTORY;
