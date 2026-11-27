import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "leaflet/dist/leaflet.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "SafePath AI · Your Journey. Your Safety. Our Priority.",
  description: "Worldwide route alternatives, explainable reported-risk indicators, community hazard maps, and consent-first emergency location sharing.",
  applicationName: "SafePath AI",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0c1c1a" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
