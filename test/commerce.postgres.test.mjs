import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { randomUUID, randomBytes } from "node:crypto";

// Optional independent database verification. Install PGlite in a TEMP directory (not this
// project's dependencies) and set COMMERCE_PGLITE_PATH to its dist/index.js before running.
// This executes the actual migration/functions on PostgreSQL WASM, not the in-memory test fake.
test("real PostgreSQL commerce migration and authorization", { skip: !process.env.COMMERCE_PGLITE_PATH }, async (t) => {
  const { PGlite } = await import(pathToFileURL(process.env.COMMERCE_PGLITE_PATH).href);
  const db = new PGlite();
  try {
    await db.exec("create role anon; create role authenticated; create role service_role bypassrls;");
    const sql = await readFile(new URL("../db/commerce.sql", import.meta.url), "utf8");
    await db.exec(sql); await db.exec(sql);
    const rateSql = await readFile(new URL("../db/rate-limit.sql", import.meta.url), "utf8");
    await db.exec(rateSql); await db.exec(rateSql);
    const query = async (sql, args = []) => (await db.query(sql, args)).rows;
    const scalar = async (sql, args = []) => Object.values((await query(sql, args))[0])[0];
    async function insert() {
      const id = randomUUID();
      await query(`insert into public.os_commerce_orders(id,email,tier_id,offer_version,release_version,amount_cents,currency,stripe_price_id,livemode,access_hash,access_expires_at,terms_accepted_at)
        values($1,$2,'self-serve','v1','release1',79900,'usd','price_one',false,$3,now()+interval '90 days',now())`, [id, `${id}@example.test`, "a".repeat(64)]);
      return { order_id: id, checkout_session_id: `cs_test_${id.replaceAll("-", "")}`, payment_intent_id: `pi_${id.replaceAll("-", "")}`, charge_id: `ch_${id.replaceAll("-", "")}`,
        status: "paid", amount_cents: 79900, currency: "usd", stripe_price_id: "price_one", offer_version: "v1", livemode: false };
    }
    const settle = (id, snapshot) => scalar("select public.os_commerce_settle($1,$2::jsonb)", [id, JSON.stringify(snapshot)]);
    await t.test("migration is idempotent and anonymous/authenticated roles cannot read orders or execute privileged RPCs", async () => {
      for (const role of ["anon", "authenticated"]) {
        await db.exec(`set role ${role}`);
        try {
          await assert.rejects(query("select * from public.os_commerce_orders"), /permission denied/);
          await assert.rejects(query("select public.os_commerce_settle('evt_x','{}'::jsonb)"), /permission denied/);
          await assert.rejects(query("select * from public.os_commerce_events"), /permission denied/);
          await assert.rejects(query("select * from public.os_commerce_notifications"), /permission denied/);
          await assert.rejects(query("select public.os_commerce_prepare_notification(gen_random_uuid(),false,'{}'::jsonb)"), /permission denied/);
          await assert.rejects(query("select public.os_commerce_mark_notification_sent(gen_random_uuid(),'mail_one')"), /permission denied/);
        } finally { await db.exec("reset role"); }
      }
      const rows = await query("select relname, relrowsecurity from pg_class where relname in ('os_commerce_orders','os_commerce_events','os_commerce_notifications')");
      assert.equal(rows.length, 3); assert.ok(rows.every((row) => row.relrowsecurity));
    });
    await t.test("service role atomically fulfills one license and duplicate/reordered events never duplicate it", async () => {
      const snapshot = await insert(); await db.exec("set role service_role");
      try {
        const first = await settle("evt_first", snapshot); assert.equal(first.newlyFulfilled, true); assert.ok(first.order.license_id);
        assert.ok(Date.parse(first.order.updates_until)>Date.parse(first.order.fulfilled_at)+364*86400000);
        const again = await settle("evt_first", snapshot); const next = await settle("evt_second", snapshot);
        assert.equal(again.newlyFulfilled, false); assert.equal(next.order.license_id, first.order.license_id);
        const refunded = await settle("evt_refund", { ...snapshot, status: "refunded" }); assert.equal(refunded.order.status, "refunded");
        const late = await settle("evt_late", snapshot); assert.equal(late.order.status, "refunded"); assert.equal(late.newlyFulfilled, false);
      } finally { await db.exec("reset role"); }
    });
    await t.test("durable rate limit allows the configured window and is callable only by service role", async () => {
      const key = "f".repeat(64);
      await db.exec("set role anon");
      try { await assert.rejects(scalar("select public.os_commerce_rate_limit($1,2,3600)", [key]), /permission denied/); }
      finally { await db.exec("reset role"); }
      await db.exec("set role service_role");
      try {
        assert.equal(await scalar("select public.os_commerce_rate_limit($1,2,3600)", [key]), true);
        assert.equal(await scalar("select public.os_commerce_rate_limit($1,2,3600)", [key]), true);
        assert.equal(await scalar("select public.os_commerce_rate_limit($1,2,3600)", [key]), false);
      } finally { await db.exec("reset role"); }
    });
    await t.test("mismatch rolls back and retry works, including refund before first payment event", async () => {
      const snapshot = await insert(); await assert.rejects(settle("evt_bad", { ...snapshot, amount_cents: 1 }), /snapshot mismatch/);
      assert.equal(await scalar("select count(*)::int from public.os_commerce_events where event_id='evt_bad'"), 0);
      const revoked = await settle("evt_bad", { ...snapshot, status: "refunded" }); assert.equal(revoked.order.license_id, null);
      assert.equal((await settle("evt_paidafterrefund", snapshot)).order.status, "refunded");
    });
    await t.test("automatic tax snapshot validates net/gross math and legacy calls remain zero-tax",async()=>{
      const snapshot=await insert();await query("update public.os_commerce_orders set tax_mode='automatic',amount_total_cents=null where id=$1",[snapshot.order_id]);
      const taxable={...snapshot,tax_mode:"automatic",amount_tax_cents:5993,amount_total_cents:85893};
      await assert.rejects(settle("evt_taxbad",{...taxable,amount_total_cents:79900}),/snapshot mismatch/);
      const paid=await settle("evt_taxgood",taxable);assert.equal(paid.order.amount_tax_cents,5993);assert.equal(paid.order.amount_total_cents,85893);
      await assert.rejects(settle("evt_taxchange",{...taxable,amount_tax_cents:0,amount_total_cents:79900}),/snapshot mismatch/);
      const legacy=await insert();const old=await settle("evt_oldcaller",legacy);assert.equal(old.order.tax_mode,"none");assert.equal(old.order.amount_total_cents,79900);
    });
    await t.test('US-business country restriction is per-order, additive and enforced by settlement without rewriting legacy purchases',async()=>{
      const legacy=await insert();const old=(await settle('evt_legacycountry',legacy)).order;assert.equal(old.business_country,null);
      const snapshot=await insert();await query("update public.os_commerce_orders set business_country='US' where id=$1",[snapshot.order_id]);
      await assert.rejects(settle('evt_countrymissing',snapshot),/snapshot mismatch/);
      await assert.rejects(settle('evt_countryforeign',{...snapshot,business_country:'CA'}),/snapshot mismatch/);
      const paid=(await settle('evt_countryverified',{...snapshot,business_country:'US'})).order;assert.equal(paid.status,'paid');assert.equal(paid.business_country,'US');
      await db.exec(sql);assert.equal(await scalar('select business_country from public.os_commerce_orders where id=$1',[legacy.order_id]),null);
      assert.equal(await scalar('select business_country from public.os_commerce_orders where id=$1',[snapshot.order_id]),'US');
    });
    await t.test('itemized snapshot validates each saved component, is required for settlement and preserves legacy NULL', async () => {
      const snapshot = await insert(); const id = snapshot.order_id;
      const lines = [
        { id: 'software', stripe_price_id: 'price_one', amount_cents: 79900, currency: 'usd' },
        { id: 'assistance', stripe_price_id: 'price_assistance', amount_cents: 170000, currency: 'usd' },
      ];
      await query("update public.os_commerce_orders set tier_id='assisted',amount_cents=249900,amount_total_cents=249900,stripe_line_items=$2::jsonb where id=$1", [id, JSON.stringify(lines)]);
      const current = { ...snapshot, amount_cents: 249900, stripe_line_items: lines };
      for (const variant of ['missing', 'null', 'wrong-price', 'wrong-amount', 'extra']) {
        const wrong = structuredClone(current);
        if (variant === 'missing') delete wrong.stripe_line_items;
        if (variant === 'null') wrong.stripe_line_items = null;
        if (variant === 'wrong-price') wrong.stripe_line_items[1].stripe_price_id = 'price_other';
        if (variant === 'wrong-amount') wrong.stripe_line_items[1].amount_cents--;
        if (variant === 'extra') wrong.stripe_line_items.push(lines[1]);
        await assert.rejects(settle(`evt_itembad${variant.replaceAll('-', '')}`, wrong), /snapshot mismatch/);
      }
      for (const value of [null, {}, [], [lines[0]], [...lines, lines[1]], [lines[0], { ...lines[1], stripe_price_id: 'price_one' }],
        [lines[0], { ...lines[1], currency: 'eur' }], [lines[0], { ...lines[1], amount_cents: '170000' }],
        [{ ...lines[0], amount_cents: 79900.5 }, { ...lines[1], amount_cents: 169999.5 }],
        [lines[0], { ...lines[1], quantity: 1 }], [lines[0], { ...lines[1], id: 'software' }]]) {
        await assert.rejects(query('update public.os_commerce_orders set stripe_line_items=$2::jsonb where id=$1', [id, JSON.stringify(value)]), /check constraint/);
      }
      await db.exec('set role service_role');
      try {
        const paid = await settle('evt_itemizedpaid', current); assert.equal(paid.order.status, 'paid'); assert.deepEqual(paid.order.stripe_line_items, lines);
        const again = await settle('evt_itemizedpaid', current); assert.equal(again.order.license_id, paid.order.license_id);
        assert.equal((await settle('evt_itemizedrefund', { ...current, status: 'refunded' })).order.status, 'refunded');
        assert.equal((await settle('evt_itemizedlate', current)).order.status, 'refunded');
      } finally { await db.exec('reset role'); }
      const legacy = await insert(); await db.exec(sql);
      assert.equal((await settle('evt_legacyunitemized', legacy)).order.stripe_line_items, null);
      assert.deepEqual(await scalar('select stripe_line_items from public.os_commerce_orders where id=$1', [id]), lines);
    });
    await t.test("session, payment and event identity cannot be rebound to another order", async () => {
      const a = await insert(); const b = await insert(); await settle("evt_owner", a);
      await assert.rejects(settle("evt_otherorder", { ...b, checkout_session_id: a.checkout_session_id }), /unique constraint/);
      await assert.rejects(settle("evt_owner", b), /another order/);
      await assert.rejects(settle("evt_wrongpi", { ...a, payment_intent_id: "pi_other" }), /snapshot mismatch/);
      await assert.rejects(scalar("select public.os_commerce_attach_session($1,$2)", [a.order_id, "cs_test_different"]), /Checkout conflict/);
    });
    await t.test("progress permits only paid orders and known keys", async () => {
      const snapshot = await insert(); await assert.rejects(scalar("select public.os_commerce_progress($1,$2::text[])", [snapshot.order_id, ["owner"]]), /Paid order required/);
      await settle("evt_progress", snapshot);
      await assert.rejects(scalar("select public.os_commerce_progress($1,$2::text[])", [snapshot.order_id, ["admin"]]), /Invalid onboarding/);
      const result = await scalar("select public.os_commerce_progress($1,$2::text[])", [snapshot.order_id, ["owner", "downloaded", "owner"]]); assert.deepEqual(result.progress, ["downloaded", "owner"]);
    });
    await t.test("recovery is rate-limited, mode-isolated, expires, consumes once and rotates access atomically", async () => {
      const snapshot = await insert(); const order = (await settle("evt_recovery", snapshot)).order; const token = randomBytes(32).toString("hex");
      const issue = (mode) => scalar("select public.os_commerce_issue_recovery($1,$2,now()+interval '15 minutes',$3)", [order.email, token, mode]);
      assert.equal(await issue(true), null); assert.ok(await issue(false)); assert.equal(await issue(false), null);
      const consume = (mode) => scalar("select public.os_commerce_consume_recovery($1,$2,$3,now()+interval '90 days',$4)", [order.id, token, "b".repeat(64), mode]);
      assert.equal(await consume(true), null); const recovered = await consume(false); assert.equal(recovered.access_hash, "b".repeat(64)); assert.equal(recovered.recovery_hash, null); assert.equal(await consume(false), null);
    });
    await t.test("welcome outbox is atomic, unique across browser-first/duplicate settlement and denies invalid recipients",async()=>{
      const snapshot=await insert();const id=snapshot.order_id;
      assert.equal(await scalar('select count(*)::int from public.os_commerce_notifications where order_id=$1',[id]),0);
      await assert.rejects(settle('evt_mail_rollback',{...snapshot,amount_cents:1}),/snapshot mismatch/);
      assert.equal(await scalar('select count(*)::int from public.os_commerce_notifications where order_id=$1',[id]),0);
      await db.exec("create function public.test_fail_outbox() returns trigger language plpgsql as $$ begin raise exception 'Test outbox insert failed'; end; $$; create trigger test_outbox_insert before insert on public.os_commerce_notifications for each row execute function public.test_fail_outbox();");
      try {
        await assert.rejects(settle('evt_outbox_write_failed',snapshot),/outbox insert failed/);
        assert.equal(await scalar('select status from public.os_commerce_orders where id=$1',[id]),'pending');
        assert.equal(await scalar("select count(*)::int from public.os_commerce_events where event_id='evt_outbox_write_failed'"),0);
      } finally {await db.exec('drop trigger test_outbox_insert on public.os_commerce_notifications; drop function public.test_fail_outbox();');}
      const order=(await settle('reconcile_browser_first',snapshot)).order;
      await settle('evt_mail_duplicate',snapshot);await settle('evt_mail_duplicate',snapshot);
      assert.equal(await scalar('select count(*)::int from public.os_commerce_notifications where order_id=$1',[id]),1);
      const payload={from:'support@example.test',to:[order.email],subject:'Purchase ready',text:'Static setup and recovery instructions'};
      const prepare=(body=payload,mode=false)=>scalar('select public.os_commerce_prepare_notification($1,$2,$3::jsonb)',[id,mode,JSON.stringify(body)]);
      assert.equal(await prepare(payload,true),null);
      await assert.rejects(prepare({...payload,to:['different@example.test']}),/Invalid purchase notification/);
      const first=await prepare();assert.deepEqual(first.payload,payload);assert.equal(first.attempt_count,1);
      const retry=await prepare({...payload,from:'changed@example.test'});assert.deepEqual(retry.payload,payload);assert.equal(retry.attempt_count,2);
      assert.equal(await scalar('select public.os_commerce_mark_notification_sent($1,$2)',[id,'mail_receipt']),true);
      assert.equal(await scalar('select public.os_commerce_mark_notification_sent($1,$2)',[id,'mail_receipt']),true);
      await assert.rejects(scalar('select public.os_commerce_mark_notification_sent($1,$2)',[id,'mail_different']),/receipt conflict/);
      assert.equal(await prepare(),null);
      await db.exec(sql);assert.equal(await scalar('select count(*)::int from public.os_commerce_notifications where order_id=$1',[id]),1);
      assert.equal((await query('select provider_id from public.os_commerce_notifications where order_id=$1',[id]))[0].provider_id,'mail_receipt');
    });
    await t.test("notification revocation and retry retention fail closed without changing entitlement",async()=>{
      const snapshot=await insert();const id=snapshot.order_id;const order=(await settle('evt_mail_age',snapshot)).order;
      const payload={from:'support@example.test',to:[order.email],subject:'Ready',text:'Setup'};
      const prepare=()=>scalar('select public.os_commerce_prepare_notification($1,false,$2::jsonb)',[id,JSON.stringify(payload)]);
      await prepare();await query("update public.os_commerce_notifications set first_attempt_at=now()-interval '23 hours' where order_id=$1",[id]);
      assert.deepEqual(await prepare(),{requires_review:true});
      await settle('evt_mail_refund',{...snapshot,status:'refunded'});assert.equal(await prepare(),null);
      assert.ok((await query('select canceled_at from public.os_commerce_notifications where order_id=$1',[id]))[0].canceled_at);
      const unpaid=await insert();await settle('evt_mail_refund_first',{...unpaid,status:'refunded'});
      assert.equal(await scalar('select count(*)::int from public.os_commerce_notifications where order_id=$1',[unpaid.order_id]),0);
    });
  } finally { await db.close(); }
});
