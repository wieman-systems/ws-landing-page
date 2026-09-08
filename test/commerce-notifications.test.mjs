import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { registerHooks } from 'node:module';
registerHooks({resolve(specifier,context,next){if(specifier==='./index'&&context.parentURL.endsWith('/commerce/notifications.ts'))return {url:new URL('./index.ts',context.parentURL).href,shortCircuit:true};return next(specifier,context);}});
const {deliverPurchaseNotification,purchaseEmail,PURCHASE_NOTIFICATION_KIND}=await import('../lib/commerce/notifications.ts');
const hasCode=(code)=>error=>error.code===code;
function fixture(){
  const order={id:randomUUID(),email:'buyer@example.test',tier_id:'assisted',offer_version:'2026-09-07',release_version:'2026.09.07.1',status:'paid',license_id:randomUUID(),livemode:false,amount_cents:249900,amount_tax_cents:12495,amount_total_cents:262395,currency:'usd',updates_until:'2027-09-07T00:00:00.000Z',access_hash:'NEVER-SEND',recovery_hash:'NEVER-SEND'};
  const outbox={order_id:order.id,kind:PURCHASE_NOTIFICATION_KIND,payload:null,sent_at:null};
  const calls=[];const accepted=new Map();const failures={prepare:false,network:false,status:200,ack:false,empty:false};
  const store={
    async get(id){return id===order.id?structuredClone(order):null;},
    async prepareNotification(id,mode,payload){if(failures.prepare)throw new Error('sensitive DB error');if(outbox.sent_at||order.status!=='paid'||mode!==order.livemode)return null;if(outbox.requires_review)return {requires_review:true};outbox.payload??=structuredClone(payload);return structuredClone(outbox);},
    async markNotificationSent(id,providerId){if(failures.ack)throw new Error('sensitive DB error');outbox.sent_at='now';outbox.provider_id=providerId;return true;},
  };
  const fetcher=async(url,init)=>{calls.push({url,init});const key=init.headers['Idempotency-Key'];if(failures.network)throw new Error('sensitive provider error');if(failures.status!==200)return new Response('{}',{status:failures.status});if(!accepted.has(key))accepted.set(key,{id:randomUUID(),body:init.body});assert.equal(accepted.get(key).body,init.body);return Response.json(failures.empty?{}:{id:accepted.get(key).id});};
  const options={store,orderId:order.id,livemode:false,siteUrl:'https://store.example',from:'Wieman Systems <support@example.test>',apiKey:'re_test_only',fetch:fetcher};
  return {order,outbox,calls,accepted,failures,options,run:()=>deliverPurchaseNotification(options)};
}
test('welcome is a bounded transaction message with static HTTPS setup/recovery links and exact gross/tax',async()=>{
  const f=fixture();assert.deepEqual(await f.run(),{sent:true});assert.ok(f.outbox.sent_at);assert.equal(f.calls.length,1);
  const request=f.calls[0];const body=JSON.parse(request.init.body);assert.equal(request.url,'https://api.resend.com/emails');assert.equal(request.init.redirect,'error');assert.equal(request.init.cache,'no-store');
  assert.deepEqual(body.to,[f.order.email]);assert.ok(body.subject.startsWith('[Test]'));assert.ok(body.text.includes('Assisted setup'));assert.ok(body.text.includes('USD 2623.95'));assert.ok(body.text.includes('USD 124.95'));assert.ok(body.text.includes('included setup sessions'));
  assert.deepEqual(body.text.match(/https:\/\/\S+/g),['https://store.example/wieman-os/onboarding','https://store.example/wieman-os/recover']);
  for(const secret of ['NEVER-SEND',f.order.license_id,'session_id=','.zip','#'])assert.ok(!body.text.includes(secret));
});
test('duplicate/concurrent delivery uses one provider idempotency key and saved payload across config changes',async()=>{
  const f=fixture();f.failures.ack=true;await assert.rejects(f.run());assert.equal(f.accepted.size,1);
  f.failures.ack=false;f.options.from='Changed sender <other@example.test>';f.options.siteUrl='https://changed.example';
  await Promise.all([f.run(),f.run()]);assert.equal(f.accepted.size,1);const count=f.calls.length;await f.run();assert.equal(f.calls.length,count);
  assert.equal(new Set(f.calls.map(call=>call.init.body)).size,1);assert.equal(new Set(f.calls.map(call=>call.init.headers['Idempotency-Key'])).size,1);
});
test('welcome itemizes only an actually itemized saved order, never inventing a split for historical bundles', () => {
  const f = fixture(); const legacy = purchaseEmail(f.order, f.options.siteUrl, f.options.from);
  assert.doesNotMatch(legacy.text, /Software license:|Optional assisted setup\/support:/);
  f.order.stripe_line_items = [
    { id: 'software', stripe_price_id: 'price_software', amount_cents: 79900, currency: 'usd' },
    { id: 'assistance', stripe_price_id: 'price_assistance', amount_cents: 170000, currency: 'usd' },
  ];
  const itemized = purchaseEmail(f.order, f.options.siteUrl, f.options.from);
  assert.match(itemized.text, /Software license: USD 799.00/);
  assert.match(itemized.text, /Optional assisted setup\/support: USD 1700.00/);
  assert.doesNotMatch(itemized.text, /price_software|price_assistance/);
});
test('durable outbox failure never sends; provider failure and uncertain acceptance retry without another message',async()=>{
  const f=fixture();f.failures.prepare=true;await assert.rejects(f.run());assert.equal(f.calls.length,0);f.failures.prepare=false;
  f.failures.network=true;await assert.rejects(f.run(),hasCode('notification_provider_unavailable'));assert.equal(f.outbox.sent_at,null);f.failures.network=false;
  f.failures.status=429;await assert.rejects(f.run(),hasCode('notification_provider_failed'));f.failures.status=200;
  f.failures.empty=true;await assert.rejects(f.run(),hasCode('notification_provider_invalid_response'));assert.equal(f.outbox.sent_at,null);f.failures.empty=false;
  await f.run();assert.equal(f.accepted.size,1);assert.ok(f.outbox.sent_at);
});
test('revoked, unpaid, wrong-mode and missing orders cannot send welcome; aged uncertain retries require review',async()=>{
  const f=fixture();for(const status of ['pending','refunded','disputed']){f.order.status=status;assert.deepEqual(await f.run(),{sent:false});}
  f.order.status='paid';f.options.livemode=true;assert.deepEqual(await f.run(),{sent:false});f.options.livemode=false;
  f.options.orderId=randomUUID();assert.deepEqual(await f.run(),{sent:false});f.options.orderId=f.order.id;
  f.outbox.requires_review=true;await assert.rejects(f.run(),hasCode('notification_delivery_review_required'));assert.equal(f.calls.length,0);
});
test('mail rejects unsafe site URLs, missing sender/key and another buyer payload',async()=>{
  const f=fixture();for(const site of ['http://localhost:3000','https://evil.example/path','https://u:p@evil.example','https://store.example?token=x'])assert.throws(()=>purchaseEmail(f.order,site,f.options.from),hasCode('notification_configuration'));
  f.options.apiKey='';await assert.rejects(f.run(),hasCode('notification_configuration'));f.options.apiKey='re_test';f.options.from='Injected\nBcc: attacker@example.test';await assert.rejects(f.run(),hasCode('notification_configuration'));
  f.options.from='support@example.test';f.outbox.payload={...purchaseEmail(f.order,f.options.siteUrl,f.options.from),to:['other@example.test']};await assert.rejects(f.run(),hasCode('notification_order_mismatch'));assert.equal(f.calls.length,0);
});
