import type { Metadata } from "next";
import Gallery from "./Gallery";

export const metadata: Metadata = {
  title: "Selected edits — Wieman Systems",
  description: "A selection of short films and social edits by Caleb Wieman.",
  robots: { index: false, follow: false, noarchive: true },
  alternates: { canonical: null },
  openGraph: { title: "Selected edits — Wieman Systems", description: "Video work by Caleb Wieman.", type: "website" },
  twitter: { card: "summary", title: "Selected edits — Wieman Systems" },
};

export default function ContentPage() {
  return <Gallery />;
}
