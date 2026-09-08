// The single source of truth for the Wieman OS demo funnel. Always a plain
// link-out — never an iframe or a cross-origin fetch; the site's CSP stays
// strict. Shared by /wieman-os and the homepage product band.
export const TRIAL_URL = "https://try.wiemansystems.com";

// Public pricing, purchase review, and checkout consume this same versioned
// offer. This module must stay browser-safe: no credentials or Stripe IDs.
export const WIEMAN_OS_OFFER = {
  version: "2026-09-08-itemized",
  currency: "usd",
  paymentMode: "payment",
  tiers: [
    {
      id: "self-serve",
      name: "Self-serve",
      tagline: "Your console. Your accounts. Your pace.",
      amountCents: 79900,
      lineItems: [{ id: 'software', amountCents: 79900 }],
      featured: false,
      features: [
        "One private console per business, in your hosting accounts",
        "Source package, installation tools, and step-by-step setup guide",
        "Client pipeline, todos, and supported tool connections",
        "Perpetual use of the version you receive",
        "12 months of released updates",
        "30 days of installation email support",
      ],
    },
    {
      id: "assisted",
      name: "Assisted setup",
      tagline: "The same product, with setup help.",
      amountCents: 249900,
      lineItems: [{ id: 'software', amountCents: 79900 }, { id: 'assistance', amountCents: 170000 }],
      featured: true,
      features: [
        "Everything in Self-serve, included in this total price",
        "Help configuring your hosting and database",
        "Up to three supported integrations connected with you",
        "Two 60-minute setup and walkthrough sessions",
        "14 days of follow-through after your setup sessions",
        "A defined setup scope; custom development is separate",
      ],
    },
  ],
} as const;

export const WIEMAN_OS_TIERS = WIEMAN_OS_OFFER.tiers;

export type WiemanOsTier = (typeof WIEMAN_OS_TIERS)[number]["name"];
export type WiemanOsTierId = (typeof WIEMAN_OS_TIERS)[number]["id"];
export const WIEMAN_OS_TIER_NAMES = WIEMAN_OS_TIERS.map((tier) => tier.name) as WiemanOsTier[];

export function formatUsd(amountCents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: WIEMAN_OS_OFFER.currency,
    minimumFractionDigits: amountCents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amountCents / 100);
}

// Compatibility for existing application links and form submissions only.
// Checkout must validate the current, exact IDs and server-owned amount.
export function normalizeWiemanOsTierId(value: unknown): WiemanOsTierId | null {
  if (typeof value !== "string") return null;
  switch (value.trim().toLowerCase()) {
    case "self-serve":
    case "self-serve install":
    case "install":
      return "self-serve";
    case "assisted":
    case "assisted setup":
    case "guided":
    case "partner":
      return "assisted";
    default:
      return null;
  }
}
