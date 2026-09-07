import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Ask a Setup Question — Wieman OS",
  description:
    "Ask whether Wieman OS fits your tools and setup needs. Choose Self-serve or Assisted setup; a question is optional and is not a purchase or booking.",
  // The root layout canonicalizes to the homepage; this page must claim its
  // own URL (on the www host, matching metadataBase) or search engines fold
  // it into "/".
  alternates: { canonical: "https://www.wiemansystems.com/wieman-os/apply" },
  openGraph: {
    title: "Ask a Setup Question — Wieman OS",
    description:
      "Tell us which tools you use and where you want setup help. An optional conversation before choosing your Wieman OS installation.",
    url: "https://www.wiemansystems.com/wieman-os/apply",
    siteName: "Wieman Systems",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Ask a Setup Question — Wieman OS",
    description:
      "Questions about Self-serve or Assisted setup? Tell us what your business runs today.",
  },
};

export default function ApplyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
