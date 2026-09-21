import test from 'node:test';
import assert from 'node:assert/strict';
import { checkoutGuidance } from '../lib/commerce/checkout-guidance.ts';

test('checkout help gives rotated and paid buyers concrete recovery paths, not a payment reset', () => {
  const stale = checkoutGuidance('order_access_required'); assert.equal(stale.recovery, true); assert.equal(stale.resetRefunded, false); assert.match(stale.message, /never completed payment.*contact support/);
  const paid = checkoutGuidance('recover_paid_order'); assert.equal(paid.workspace, true); assert.equal(paid.recovery, true); assert.equal(paid.resetRefunded, false); assert.match(paid.message, /instead of paying again/);
});

test('only confirmed refund guidance exposes restart; unresolved payments remain blocked', () => {
  assert.equal(checkoutGuidance('order_refunded').resetRefunded, true);
  for (const code of ['order_disputed', 'checkout_recovery_required', 'checkout_already_complete', 'checkout_state_conflict']) {
    const help = checkoutGuidance(code); assert.equal(help.resetRefunded, false); assert.match(help.message, /support/);
  }
  assert.equal(checkoutGuidance('unknown_provider_failure'), null); assert.equal(checkoutGuidance(''), null);
});
