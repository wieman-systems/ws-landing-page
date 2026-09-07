import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Wieman OS — Your Private Business Console",
  description:
    "Client follow-ups, open invoices, and daily work in one private console for solo service founders. A one-time purchase, installed in your own hosting accounts. Explore the demo.",
  // The root layout canonicalizes to the homepage; this page must claim its
  // own URL (on the www host, matching metadataBase) or search engines fold
  // it into "/".
  alternates: { canonical: "https://www.wiemansystems.com/wieman-os" },
  openGraph: {
    title: "Wieman OS — Your Private Business Console",
    description:
      "Keep clients, revenue, and daily work in view. One private console per business, with Self-serve or Assisted setup. Hosting and AI are billed separately.",
    url: "https://www.wiemansystems.com/wieman-os",
    siteName: "Wieman Systems",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Wieman OS — Your Private Business Console",
    description:
      "A console you own for client follow-ups, open invoices, and daily work. One-time purchase; your hosting and AI accounts. Explore the browser demo.",
  },
};

// Describe the product without asserting live purchasing availability.
// The purchase route enforces payment and delivery readiness separately.
const PRODUCT_JSONLD = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Wieman OS",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  url: "https://www.wiemansystems.com/wieman-os",
  description:
    "A private console for a solo service founder: client pipeline, todos, and supported revenue, email, calendar, and hosting connections. Installed in customer-owned accounts, with optional metered AI.",
  publisher: {
    "@type": "Organization",
    name: "Wieman Systems",
    url: "https://www.wiemansystems.com",
  },
};

export default function WiemanOsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(PRODUCT_JSONLD) }}
      />
      {children}
    </>
  );
}
