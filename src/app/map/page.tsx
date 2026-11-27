import type { Metadata } from "next";
import HazardExplorer from "@/components/HazardExplorer";

export const metadata: Metadata = { title: "Community Safety Map · SafePath AI", description: "Explore filtered, viewport-loaded community safety reports worldwide." };
export default function MapPage() { return <HazardExplorer />; }
