import Link from "next/link";
import { ArrowLeft, MapPin, ShieldAlert } from "lucide-react";

export default function NotFound() {
  return (
    <main className="invalid-share" style={{ minHeight: "100svh", display: "grid", placeContent: "center" }}>
      <ShieldAlert style={{ margin: "0 auto 12px" }} />
      <span className="eyebrow" style={{ justifyContent: "center" }}>404 · Page not found</span>
      <h2>This route does not exist.</h2>
      <p>The link may be outdated, moved, or mistyped. Return to the SafePath AI planner or explore the community safety map.</p>
      <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap", marginTop: 20 }}>
        <Link className="button primary" href="/"><ArrowLeft size={16} />Back to planner</Link>
        <Link className="button secondary" href="/map"><MapPin size={16} />Open safety map</Link>
      </div>
    </main>
  );
}
