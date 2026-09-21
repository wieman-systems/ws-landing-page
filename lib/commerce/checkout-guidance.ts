// Client-safe, allowlisted guidance; never expose provider error text or order data.
export function checkoutGuidance(code: string) {
  switch (code) {
    case 'order_access_required':
      return { message: 'This browser no longer has valid purchase access. Recover access by email before continuing. If you never completed payment or cannot recover access, contact support so we can check the earlier checkout.', recovery: true, workspace: false, resetRefunded: false };
    case 'recover_paid_order':
      return { message: 'This purchase is already paid. Open your setup workspace instead of paying again, or recover access by email.', recovery: true, workspace: true, resetRefunded: false };
    case 'order_refunded':
      return { message: 'This purchase was refunded and its access is revoked. You can explicitly start a new purchase below. This does not restore the refunded license.', recovery: false, workspace: false, resetRefunded: true };
    case 'order_disputed':
      return { message: 'This purchase has a payment dispute and its access is suspended. Contact support to resolve it before attempting another payment.', recovery: false, workspace: false, resetRefunded: false };
    case 'checkout_recovery_required':
    case 'checkout_already_complete':
    case 'checkout_state_conflict':
      return { message: 'An earlier checkout needs to be checked before another payment can be started. Open your purchase workspace or contact support. Do not submit a second payment.', recovery: true, workspace: true, resetRefunded: false };
    default:
      return null;
  }
}
