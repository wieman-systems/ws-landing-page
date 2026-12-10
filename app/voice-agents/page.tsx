import type { Metadata } from "next";
import VoicePage from "./VoicePage";

const title = "AI Voice Agents & Receptionists | Wieman Systems";
const description = "Hear an AI receptionist book a service visit, follow up on a quote and hand a question to a technician. Explore a call flow built around your business.";
export const metadata: Metadata = {
  title, description,
  alternates: { canonical: "/voice-agents" },
  openGraph: { title, description, url: "/voice-agents", type: "website", siteName: "Wieman Systems" },
  twitter: { title, description, card: "summary_large_image" },
};

export default function Page() {
  return <VoicePage />;
}
