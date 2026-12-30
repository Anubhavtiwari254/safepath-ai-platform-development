"use client";

import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="invalid-share" style={{ minHeight: "100svh", display: "grid", placeContent: "center" }}>
      <AlertTriangle style={{ margin: "0 auto 12px" }} />
      <span className="eyebrow" style={{ justifyContent: "center" }}>Unexpected error</span>
      <h2>Something went wrong.</h2>
      <p>{error.message || "SafePath AI encountered an unexpected issue while rendering this page."}</p>
      {error.digest && <p className="privacy-note">Reference ID: {error.digest}</p>}
      <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap", marginTop: 20 }}>
        <button type="button" className="button primary" onClick={() => reset()}><RefreshCw size={16} />Try again</button>
        <Link className="button secondary" href="/">Go home</Link>
      </div>
    </main>
  );
}
