# Wieman OS commerce operations

This storefront sells a source-code license, not managed hosting. The canonical offer
is `lib/product.ts`: $799 self-serve and $2,499 total assisted, one-time USD, plus
applicable tax. Customer provider bills are separate. Do not change an issued
Stripe Price or replace a delivered release in place.

Assisted checkout is itemized as the same $799 software license plus $1,700 optional
setup/support, totaling $2,499 before tax. The DIY choice remains available. Both
line items have quantity one; custom work and provider charges are not included.

## Boundaries

- Storefront: `ws-landing-page`, Wieman Systems Vercel team.
- Commerce database: dedicated `wieman-os-commerce`, never the internal dashboard
  or a client database. The customer installer always creates its own resources.
- Secrets: provider secret managers or private local environment only. No customer
  credentials, order cookies, recovery links, source archives, or management tokens
  in public Git, screenshots, logs, support tickets, or frontend environment values.
- `OS_COMMERCE_ENABLED=0` pauses **new sales only**. Keep the backend credentials
  configured so paid access, refunds, downloads, and recovery continue to work.

## Release and launch checklist

1. Run `npm run test:release`, `npm run lint`, `npx tsc --noEmit`, and `npm run build`.
   Before release testing, provision `@electric-sql/pglite` in a separate temporary
   tooling directory and set `COMMERCE_PGLITE_PATH` to its installed `dist/index.js`
   file. Relative paths resolve from this repository's root; spaces are supported.
   The release command performs no dependency installation or provider operations.
   It runs the complete storefront test suite and fails if the runtime cannot run,
   the independent PostgreSQL suite does not execute successfully, or any tests are
   failed, cancelled, skipped, or TODO. Ordinary `npm test` remains available for
   development and still skips the database test when the path is unset; that is
   not a release pass. Local release tests do not replace the live checks below.
2. Check the existing schema before changing it. For a new commerce project or a
   verified missing migration, apply `db/commerce.sql` then `db/rate-limit.sql` to
   the dedicated commerce project. Do not rerun migrations simply because there
   is a new storefront release. Verify RLS and denied anonymous/authenticated
   table and RPC access without altering customer records.
3. Run the product's complete tests and installer/release tests, plus
   `node tools/sync-offer.mjs --check` with the matching storefront checkout beside
   the product repository. Cut the release
   with `node tools/package-release.mjs --output ABSOLUTE_PRIVATE_ZIP --version VERSION`
   in the product repository. Its allowlist
   must include every runtime/setup import, the commercial license, third-party
   notices, integrations guide, and encrypted recovery workflow. Inspect the actual
   ZIP and perform a fresh installation from the delivered files.
4. Upload the immutable versioned ZIP to private bucket `wieman-os-releases`, object
   `<OS_RELEASE_VERSION>.zip`, MIME `application/zip`, maximum 32 MiB. Verify its SHA256
   after download and verify anonymous access is denied. Do not make this bucket public.
5. Create mode-matching one-time Stripe Prices with the exact canonical amounts,
   USD currency, and exclusive tax behavior. Configure the server-only settings in
   `.env.example`. `OS_RELEASE_VERIFIED=1` asserts the release checks actually passed;
   checkout additionally verifies the private object exists before creating a payment.
6. Register `/api/commerce/webhook` for `checkout.session.completed`,
   `checkout.session.async_payment_succeeded`, `charge.refunded`,
   `charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.closed`,
   `refund.created`, `refund.updated`, and `refund.failed`. Use the secret issued for
   this endpoint and Stripe mode. Unrelated events are ignored; signatures are verified.
7. Test real hosted Stripe **test-mode** checkout, webhook delivery, browser return,
   exact ZIP download, a separate-browser denial, recovery email, one-use recovery,
   repeated events, full refund, and denial after refund. No real customer charge is
   necessary for QA. Private test checkout requires `x-wieman-test-key` matching the
   server-only `OS_TEST_ACCESS_TOKEN`. Never place the token in frontend code.
8. Confirm business tax location, registrations and selling geography. Automatic
   Tax requires correctly configured Stripe Tax settings and registrations where
   applicable. An empty registrations list is not proof no obligation exists.
   Tax changes apply to new orders; existing orders keep their original snapshots.
   Initial new orders also snapshot a U.S. business-location restriction. Stripe
   collects only U.S. business/use locations with explicit digital-license wording;
   no physical shipping charge is added. Fulfillment checks the fresh Stripe address.
   This is a declared customer location, not independent proof of residency. Legacy
   orders keep their original unrestricted country snapshot.
9. Switch to verified live keys, live Prices and live endpoint secret. Enable new
   sales only after the exact deployed configuration is checked. Independently
   verify the public price, checkout amount/mode, security headers, and runtime logs.
   Record deployment and release IDs privately for rollback.

## Purchase and access

### Itemized assisted rollout

1. With new sales paused, apply the additive `db/commerce.sql` migration first.
   `stripe_line_items` is a nullable, validated JSONB snapshot. Do not backfill a
   split onto old orders: NULL means the original single combined price and amount.
2. Keep `OS_STRIPE_PRICE_SELF_SERVE` pointing to the $799 one-time software Price.
   Create a separate one-time $1,700 setup/support Price and configure
   `OS_STRIPE_PRICE_ASSISTANCE`. Use mode-matching USD/exclusive-tax Prices.
   The existing `OS_STRIPE_PRICE_ASSISTED` $2,499 Price is not used for new sales;
   do not edit/delete it or rebind existing orders. Existing order reconciliation
   needs the saved Price IDs, not this legacy environment variable.
3. Product tax codes belong to the separate Stripe Products: downloaded business
   software `txcd_10202003`; labor-only technical support `txcd_20060017` fits
   configuring/testing/troubleshooting. Confirm the actual delivery matches those
   descriptions; itemization does not establish universal tax exemption.
4. Deploy the matching storefront offer and test both new two-line assisted checkout
   and old one-line order payment/download/refund. Validate every component ID,
   amount, currency, quantity, mode, and tax behavior; extra/missing/duplicate lines
   must fail. The database settlement must match the exact saved component array.
5. Rollback can leave the additive column in place, but old storefront code cannot
   fulfill new itemized orders. Keep the itemization-capable backend available once
   any such order exists; use the sales-pause flag for containment.

The checkout sets an HttpOnly, SameSite=Lax capability cookie. A Stripe session ID
alone never grants a license. Payment state, currency, exact line items, captured charge,
tax, refund and dispute state are checked against the original server-side order.
Fulfillment is atomic and repeated or delayed events cannot duplicate the license
or restore revoked access. Download requests recheck paid state with Stripe.

Purchase recovery is a 15-minute single-use email link. The browser removes its
fragment before exchanging it for a fresh cookie; the old order cookie is rotated.
Recovery must be tested against the real configured mail sender. Responses never
confirm whether an email matches a purchase. If mail fails, inspect provider status
and sanitized logs; do not reveal tokens to diagnose delivery.

A successful payment also queues a transactional welcome email with static links
to the purchase workspace and recovery page. It contains no capability token or
source download URL. The durable outbox records the payload and send state; payment
webhook retries also retry unsent mail even when browser reconciliation granted the
license first. Provider idempotency prevents repeat sends within its retention
window. An uncertain send older than 23 hours needs operator review of Resend's
delivery history before retrying; never blindly clear that safeguard or the sent flag.

The purchase workspace stores only order metadata and the buyer's checklist. A
checked box is self-reported progress, not automatic proof of installation security.

## Support, updates, refunds

- One business and one operator; customer-owned hosting and provider costs.
- Self-serve: 30 days of installation email support. Assisted: two 60-minute sessions,
  up to three supported integrations and 14 days of setup follow-through. Custom
  implementation, additional operators and ongoing operations are separate work.
- Released updates are included for 12 months from first fulfillment (`updates_until`).
  The purchased release remains available afterward. There is no promise of a release
  schedule or lifetime updates. At launch, eligibility is recorded automatically but
  delivery of a newer release is handled by support: verify ownership and entitlement,
  deliver privately, and retain the original version. No automatic updater is claimed.
- The published policy is a full refund within 14 calendar days, including the assisted
  edition even if a session was used. Verify the exact order, original payment, amount
  including tax, and remaining refundable balance before a refund. Do not issue a
  duplicate refund. Customer provider fees are outside Wieman's refund.
- Full refunds revoke license and new downloads. Disputes suspend access for review.
  Never remotely erase a customer's deployment, source copy, database or history.
- A sales pause is the first containment step for a release or payment incident;
  preserve existing order data and backend access, then investigate and fix.

## Profit review

Use `docs/pricing-rationale.md` as a launch hypothesis, not a guarantee. Track actual
qualified visitors, checkout starts, completed purchases, activation, support time,
provider/payment/tax costs, refunds and acquisition cost. Review the first five
customers before widening the offer or spending on ads. Do not promise unbounded
support, customer revenue outcomes, unlimited AI or effortless provider approval.
