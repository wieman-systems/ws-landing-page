import { CommerceError, type CommerceStore, type Order, type PurchaseEmail } from './index';

export const PURCHASE_NOTIFICATION_KIND = 'purchase-welcome-v1';

export function purchaseEmail(order: Order, siteUrl: string, from: string): PurchaseEmail {
  let site: URL;
  try { site = new URL(siteUrl); } catch { throw new CommerceError(503, 'notification_configuration'); }
  if (site.protocol !== 'https:' || site.origin !== siteUrl || !from || from.length > 320 || /[\r\n]/.test(from)) throw new CommerceError(503, 'notification_configuration');
  const edition = ({ 'self-serve': 'Self-serve', assisted: 'Assisted setup' } as Record<string, string>)[order.tier_id];
  const total = order.amount_total_cents ?? order.amount_cents;
  const tax = order.amount_tax_cents ?? 0;
  if (!edition || order.status !== 'paid' || !order.license_id || !Number.isSafeInteger(total) || !Number.isSafeInteger(tax) || total !== order.amount_cents + tax) throw new CommerceError(503, 'notification_order_mismatch');
  const money = (cents: number) => `${order.currency.toUpperCase()} ${(cents / 100).toFixed(2)}`;
  const breakdown = order.stripe_line_items?.length === 2 && order.tier_id === 'assisted'
    ? `\nSoftware license: ${money(order.stripe_line_items[0].amount_cents)}\nOptional assisted setup/support: ${money(order.stripe_line_items[1].amount_cents)}` : '';
  return {
    from, to: [order.email], subject: `${order.livemode ? '' : '[Test] '}Your Wieman OS purchase is ready`,
    text: `Thanks for purchasing Wieman OS. Your source release and setup guide are ready.\n\nOrder: ${order.id}\nEdition: ${edition}${breakdown}\nTotal paid: ${money(total)} (including ${money(tax)} tax)\nRelease: ${order.release_version}\n\nOpen your purchase in the browser you used at checkout:\n${site.origin}/wieman-os/onboarding\n\nUsing a different browser or device? Request a one-use access link with your purchase email:\n${site.origin}/wieman-os/recover\n\nYour license covers one business and one operator, with perpetual use of the delivered version. Hosting and provider usage are paid separately.${order.updates_until ? ` Released updates are included through ${order.updates_until.slice(0, 10)}.` : ''}\n\nFor installation help${order.tier_id === 'assisted' ? ' or to schedule your included setup sessions' : ''}, reply to this email with your order ID. The support scope accepted with offer ${order.offer_version} applies. Never email passwords, API keys, recovery archives, or customer records.\n\nWieman Systems`,
  };
}

/** Called only after authoritative payment reconciliation. DB state, not the event's
 * newlyFulfilled flag, decides whether a delivery remains due. Never log the payload. */
export async function deliverPurchaseNotification(options: {
  store: CommerceStore; orderId: string; livemode: boolean; siteUrl: string; from: string;
  apiKey: string; fetch?: typeof fetch;
}) {
  const order = await options.store.get(options.orderId);
  if (!order || order.livemode !== options.livemode || order.status !== 'paid') return { sent: false };
  if (!options.apiKey) throw new CommerceError(503, 'notification_configuration');
  const notification = await options.store.prepareNotification(order.id, options.livemode, purchaseEmail(order, options.siteUrl, options.from));
  if (!notification) return { sent: false };
  if (notification.requires_review) throw new CommerceError(503, 'notification_delivery_review_required');
  if (notification.order_id !== order.id || notification.kind !== PURCHASE_NOTIFICATION_KIND || notification.payload?.to?.length !== 1 || notification.payload.to[0] !== order.email) throw new CommerceError(503, 'notification_order_mismatch');
  let sent: Response;
  try {
    sent = await (options.fetch ?? fetch)('https://api.resend.com/emails', {
      method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Bearer ${options.apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': `os-${PURCHASE_NOTIFICATION_KIND}-${order.id}` },
      body: JSON.stringify(notification.payload),
    });
  } catch { throw new CommerceError(503, 'notification_provider_unavailable'); }
  if (!sent.ok || sent.redirected) throw new CommerceError(503, 'notification_provider_failed');
  let receipt: { id?: unknown };
  try { receipt = await sent.json(); } catch { throw new CommerceError(503, 'notification_provider_invalid_response'); }
  if (typeof receipt.id !== 'string' || !/^[A-Za-z0-9_-]{1,200}$/.test(receipt.id)) throw new CommerceError(503, 'notification_provider_invalid_response');
  if (await options.store.markNotificationSent(order.id, receipt.id) !== true) throw new CommerceError(503, 'notification_not_saved');
  return { sent: true };
}
