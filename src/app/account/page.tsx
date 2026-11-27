import type { Metadata } from "next";
import AccountDashboard from "@/components/AccountDashboard";

export const metadata: Metadata = { title: "Your Safety Workspace · SafePath AI", description: "Manage trusted contacts, saved journeys, reports, and emergency sharing." };
export default function AccountPage() { return <AccountDashboard />; }
