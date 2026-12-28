import type { Metadata, Viewport } from "next";
import { Space_Grotesk, Space_Mono } from "next/font/google";
import "./globals.css";
import Analytics from "@/components/Analytics";
import { ThemeProvider } from "@/components/ThemeProvider";

import { applyPageTheme } from "@/lib/page-theme";

const NO_FLASH_THEME = `(${applyPageTheme.toString()})(location.pathname)`;

const spaceGrotesk = Space_Grotesk({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

const spaceMono = Space_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "700"],
});

const title = "Wieman OS — Operations Software for Solo Service Founders";
const description =
  "Track client follow-ups, open invoices, and daily tasks in one private console. Wieman OS is an operations platform built by Wieman Systems, LLC.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: {
    title,
    description,
    url: "https://www.wiemansystems.com",
    siteName: "Wieman Systems",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
  // Serve on www (apex 308-redirects to www); keep canonical + metadataBase on the
  // same host so search/social don't split signal between apex and www.
  alternates: { canonical: "https://www.wiemansystems.com" },
  metadataBase: new URL("https://www.wiemansystems.com"),
};

// Organization structured data for richer search results (house trust baseline).
const ORG_JSONLD = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Wieman Systems",
  url: "https://www.wiemansystems.com",
  email: "caleb@wiemansystems.com",
  logo: "https://www.wiemansystems.com/icon.png",
  founder: { "@type": "Person", name: "Caleb Wieman" },
  legalName: "Wieman Systems, LLC",
  description: "Wieman Systems builds Wieman OS, a private operations platform for solo service founders.",
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  colorScheme: "light dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${spaceMono.variable}`}
      suppressHydrationWarning
    >
      <body>
        <script dangerouslySetInnerHTML={{ __html: NO_FLASH_THEME }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(ORG_JSONLD) }}
        />
        <Analytics />
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
