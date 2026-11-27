import type { Metadata } from "next";
import SharedLocation from "@/components/SharedLocation";

export const metadata: Metadata = { title: "Shared Location · SafePath AI", robots: { index: false, follow: false }, referrer: "no-referrer" };
export default async function SharedLocationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <SharedLocation token={token} />;
}
