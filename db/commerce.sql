-- Wieman OS source-license commerce. Apply to a dedicated Supabase project.
-- Additive/idempotent: no unrelated tables, policies, customers or provider data touched.
begin;

create table if not exists public.os_commerce_orders (
  id uuid primary key,
  email text not null check (length(email) <= 254 and email = lower(email)),
  tier_id text not null,
  offer_version text not null,
  release_version text not null,
  amount_cents integer not null check (amount_cents >= 50),
  currency text not null check (currency ~ '^[a-z]{3}$'),
  stripe_price_id text not null check (stripe_price_id ~ '^price_[A-Za-z0-9]+$'),
  livemode boolean not null,
  access_hash text not null check (access_hash ~ '^[a-f0-9]{64}$'),
  access_expires_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'refunded', 'disputed')),
  checkout_session_id text unique,
  payment_intent_id text unique,
  charge_id text unique,
  license_id uuid unique,
  fulfilled_at timestamptz,
  terms_accepted_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  progress text[] not null default '{}',
  recovery_hash text check (recovery_hash is null or recovery_hash ~ '^[a-f0-9]{64}$'),
  recovery_expires_at timestamptz,
  recovery_requested_at timestamptz,
  check (status <> 'paid' or (license_id is not null and fulfilled_at is not null and payment_intent_id is not null and checkout_session_id is not null))
);
create index if not exists os_commerce_orders_email_idx on public.os_commerce_orders (email, created_at desc);

-- Backward-compatible tax snapshot extension. Existing zero-tax orders keep their original
-- net/gross amount and mode even after a new release enables automatic tax.
alter table public.os_commerce_orders add column if not exists tax_mode text not null default 'none' check (tax_mode in ('none','automatic'));
alter table public.os_commerce_orders add column if not exists amount_tax_cents integer not null default 0 check (amount_tax_cents >= 0);
alter table public.os_commerce_orders add column if not exists amount_total_cents integer check (amount_total_cents >= amount_cents);
update public.os_commerce_orders set amount_total_cents = amount_cents where tax_mode = 'none' and amount_total_cents is null;
alter table public.os_commerce_orders add column if not exists updates_until timestamptz;
update public.os_commerce_orders set updates_until = fulfilled_at + interval '1 year' where fulfilled_at is not null and updates_until is null;
-- NULL is intentionally retained for previously created orders. Only the new-order
-- server snapshots US; a later rollout must never retroactively invalidate purchases.
alter table public.os_commerce_orders add column if not exists business_country text check (business_country is null or business_country = 'US');

-- Freeze exact component prices for new itemized orders. NULL preserves the
-- original one-line price/amount of every previously issued order, without backfill.
create or replace function public.os_commerce_valid_line_items(items jsonb, total integer, money text, first_price text)
returns boolean language plpgsql immutable set search_path = pg_catalog, public as $$
declare item jsonb; amount numeric; item_total numeric := 0; seen text[] := '{}';
begin
  if items is null then return true; end if;
  if jsonb_typeof(items) is distinct from 'array' then return false; end if;
  if jsonb_array_length(items) not between 1 and 2 or items->0->>'stripe_price_id' is distinct from first_price then return false; end if;
  for item in select value from jsonb_array_elements(items) loop
    if jsonb_typeof(item) is distinct from 'object' then return false; end if;
    if (select count(*) from jsonb_object_keys(item)) <> 4 or not (item ?& array['id','stripe_price_id','amount_cents','currency'])
      or item->>'id' is distinct from (case when cardinality(seen) = 0 then 'software' else 'assistance' end)
      or jsonb_typeof(item->'stripe_price_id') is distinct from 'string' or coalesce(item->>'stripe_price_id','') !~ '^price_[A-Za-z0-9]+$'
      or jsonb_typeof(item->'amount_cents') is distinct from 'number' or item->>'currency' is distinct from money
      or item->>'stripe_price_id' = any(seen) then return false; end if;
    amount := (item->>'amount_cents')::numeric;
    if amount < 50 or amount <> trunc(amount) or amount > 2147483647 then return false; end if;
    item_total := item_total + amount;
    seen := array_append(seen, item->>'stripe_price_id');
  end loop;
  return item_total = total;
end;
$$;
alter table public.os_commerce_orders add column if not exists stripe_line_items jsonb
  check (public.os_commerce_valid_line_items(stripe_line_items, amount_cents, currency, stripe_price_id));

create table if not exists public.os_commerce_events (
  event_id text primary key,
  order_id uuid not null references public.os_commerce_orders(id),
  state text not null check (state in ('paid', 'refunded', 'disputed')),
  created_at timestamptz not null default now()
);

-- A welcome is transactional purchase delivery, not a marketing subscription. The
-- exact provider payload is saved before its first attempt so retries stay identical.
create table if not exists public.os_commerce_notifications (
  order_id uuid not null references public.os_commerce_orders(id),
  kind text not null check (kind = 'purchase-welcome-v1'),
  created_at timestamptz not null default now(),
  payload jsonb,
  first_attempt_at timestamptz,
  last_attempt_at timestamptz,
  attempt_count integer not null default 0 check (attempt_count >= 0),
  sent_at timestamptz,
  provider_id text,
  canceled_at timestamptz,
  primary key (order_id, kind),
  check ((sent_at is null) = (provider_id is null))
);
-- Existing fulfilled purchases can be delivered on their next verified webhook.
-- Applying the migration itself never sends email or changes purchase entitlement.
insert into public.os_commerce_notifications(order_id, kind)
  select id, 'purchase-welcome-v1' from public.os_commerce_orders
  where status = 'paid' and fulfilled_at is not null
  on conflict (order_id, kind) do nothing;

alter table public.os_commerce_orders enable row level security;
alter table public.os_commerce_events enable row level security;
alter table public.os_commerce_notifications enable row level security;
-- No anonymous or authenticated policies: buyers access only the authenticated server API.
revoke all on public.os_commerce_orders, public.os_commerce_events from public, anon, authenticated;
revoke all on public.os_commerce_notifications from public, anon, authenticated;
grant select, insert, update on public.os_commerce_orders to service_role;
grant select, insert on public.os_commerce_events to service_role;
grant select on public.os_commerce_notifications to service_role;

create or replace function public.os_commerce_attach_session(p_order_id uuid, p_session_id text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare o public.os_commerce_orders;
begin
  if p_session_id !~ '^cs_[A-Za-z0-9_]+$' then raise exception 'Invalid checkout session'; end if;
  select * into o from public.os_commerce_orders where id = p_order_id for update;
  if not found then raise exception 'Order missing'; end if;
  if o.checkout_session_id is not null and o.checkout_session_id <> p_session_id then raise exception 'Checkout conflict'; end if;
  update public.os_commerce_orders set checkout_session_id = p_session_id, updated_at = now()
    where id = p_order_id returning * into o;
  return to_jsonb(o);
end;
$$;

-- Locks the order, de-duplicates the event, and grants/revokes entitlement in one transaction.
-- Refund/dispute revocation is monotonic. Delayed payment events never restore revoked access.
create or replace function public.os_commerce_settle(p_event_id text, p_snapshot jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  o public.os_commerce_orders;
  previous_event public.os_commerce_events;
  target_state text := p_snapshot->>'status';
  incoming_tax_mode text := coalesce(p_snapshot->>'tax_mode', 'none');
  incoming_tax integer := coalesce((p_snapshot->>'amount_tax_cents')::integer, 0);
  incoming_total integer := coalesce((p_snapshot->>'amount_total_cents')::integer, (p_snapshot->>'amount_cents')::integer);
  is_new boolean := false;
begin
  if p_event_id is null or length(p_event_id) > 300 or target_state not in ('paid', 'refunded', 'disputed') then raise exception 'Invalid event'; end if;
  select * into o from public.os_commerce_orders where id = (p_snapshot->>'order_id')::uuid for update;
  if not found then raise exception 'Order missing'; end if;
  if (p_snapshot->>'amount_cents')::integer is distinct from o.amount_cents
    or p_snapshot->>'currency' is distinct from o.currency
    or p_snapshot->>'stripe_price_id' is distinct from o.stripe_price_id
    or nullif(p_snapshot->'stripe_line_items', 'null'::jsonb) is distinct from o.stripe_line_items
    or p_snapshot->>'offer_version' is distinct from o.offer_version
    or (p_snapshot->>'livemode')::boolean is distinct from o.livemode
    or incoming_tax_mode is distinct from o.tax_mode
    or p_snapshot->>'business_country' is distinct from o.business_country
    or incoming_tax < 0 or incoming_total is distinct from o.amount_cents + incoming_tax
    or (incoming_tax_mode = 'none' and incoming_tax <> 0)
    or (o.status <> 'pending' and o.amount_total_cents is not null and incoming_total <> o.amount_total_cents)
    or coalesce(p_snapshot->>'checkout_session_id','') !~ '^cs_[A-Za-z0-9_]+$'
    or coalesce(p_snapshot->>'payment_intent_id','') !~ '^pi_[A-Za-z0-9]+$'
    or coalesce(p_snapshot->>'charge_id','') !~ '^ch_[A-Za-z0-9]+$'
    or (o.checkout_session_id is not null and o.checkout_session_id <> p_snapshot->>'checkout_session_id')
    or (o.payment_intent_id is not null and o.payment_intent_id <> p_snapshot->>'payment_intent_id')
    or (o.charge_id is not null and o.charge_id <> p_snapshot->>'charge_id')
  then raise exception 'Payment snapshot mismatch'; end if;
  select * into previous_event from public.os_commerce_events where event_id = p_event_id;
  if found then
    if previous_event.order_id <> o.id then raise exception 'Event belongs to another order'; end if;
    return jsonb_build_object('order', to_jsonb(o), 'newlyFulfilled', false);
  end if;
  insert into public.os_commerce_events(event_id, order_id, state) values (p_event_id, o.id, target_state);
  is_new := target_state = 'paid' and o.status = 'pending' and o.fulfilled_at is null;
  if o.status = 'refunded' or (o.status = 'disputed' and target_state = 'paid') then target_state := o.status; end if;
  update public.os_commerce_orders set
    checkout_session_id = p_snapshot->>'checkout_session_id',
    payment_intent_id = p_snapshot->>'payment_intent_id',
    charge_id = p_snapshot->>'charge_id',
    amount_tax_cents = incoming_tax,
    amount_total_cents = incoming_total,
    status = target_state,
    license_id = case when is_new then gen_random_uuid() else license_id end,
    fulfilled_at = case when is_new then now() else fulfilled_at end,
    updates_until = case when is_new then now() + interval '1 year' else updates_until end,
    updated_at = case when status <> target_state then now() else updated_at end
  where id = o.id returning * into o;
  if is_new then
    insert into public.os_commerce_notifications(order_id, kind)
      values (o.id, 'purchase-welcome-v1') on conflict (order_id, kind) do nothing;
  end if;
  if o.status <> 'paid' then
    update public.os_commerce_notifications set canceled_at = coalesce(canceled_at, now())
      where order_id = o.id and sent_at is null;
  end if;
  return jsonb_build_object('order', to_jsonb(o), 'newlyFulfilled', is_new);
end;
$$;

create or replace function public.os_commerce_progress(p_order_id uuid, p_steps text[])
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare o public.os_commerce_orders;
begin
  if p_steps is null or cardinality(p_steps) > 7 or exists(
    select 1 from unnest(p_steps) s where s is null or s not in ('downloaded','accounts','database','deployed','owner','connected','verified')
  ) then raise exception 'Invalid onboarding progress'; end if;
  update public.os_commerce_orders set progress = array(select distinct s from unnest(p_steps) s order by s), updated_at = now()
    where id = p_order_id and status = 'paid' returning * into o;
  if not found then raise exception 'Paid order required'; end if;
  return to_jsonb(o);
end;
$$;

-- Recovery email is sent by the server only after this durable, rate-limited token write succeeds.
create or replace function public.os_commerce_issue_recovery(p_email text, p_hash text, p_expires timestamptz, p_livemode boolean)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare o public.os_commerce_orders;
begin
  if p_hash !~ '^[a-f0-9]{64}$' or p_expires <= now() or p_expires > now() + interval '20 minutes' then raise exception 'Invalid recovery request'; end if;
  select * into o from public.os_commerce_orders where email = p_email and livemode = p_livemode and status = 'paid'
    order by created_at desc limit 1 for update;
  if not found or o.recovery_requested_at > now() - interval '60 seconds' then return null; end if;
  update public.os_commerce_orders set recovery_hash = p_hash, recovery_expires_at = p_expires, recovery_requested_at = now()
    where id = o.id returning * into o;
  return to_jsonb(o);
end;
$$;

-- One-time token consumption and access rotation happen atomically, including concurrent requests.
create or replace function public.os_commerce_consume_recovery(p_order_id uuid, p_hash text, p_access_hash text, p_expires timestamptz, p_livemode boolean)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare o public.os_commerce_orders;
begin
  if p_hash !~ '^[a-f0-9]{64}$' or p_access_hash !~ '^[a-f0-9]{64}$' or p_expires <= now() or p_expires > now() + interval '91 days' then raise exception 'Invalid recovery token'; end if;
  update public.os_commerce_orders set access_hash = p_access_hash, access_expires_at = p_expires,
    recovery_hash = null, recovery_expires_at = null, updated_at = now()
    where id = p_order_id and livemode = p_livemode and status = 'paid' and recovery_hash = p_hash and recovery_expires_at > now()
    returning * into o;
  if not found then return null; end if;
  return to_jsonb(o);
end;
$$;

-- No in-process queue: the webhook gets a retryable error on provider/DB failure.
-- Concurrent sends use the same saved payload and Resend idempotency key. Resend
-- retains keys for 24h; after 23h an uncertain attempt requires operator review.
create or replace function public.os_commerce_prepare_notification(p_order_id uuid, p_livemode boolean, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare o public.os_commerce_orders; n public.os_commerce_notifications;
begin
  select * into o from public.os_commerce_orders where id = p_order_id for update;
  if not found or o.status <> 'paid' or o.livemode is distinct from p_livemode then return null; end if;
  select * into n from public.os_commerce_notifications where order_id = p_order_id and kind = 'purchase-welcome-v1' for update;
  if not found then raise exception 'Purchase notification missing'; end if;
  if n.sent_at is not null or n.canceled_at is not null then return null; end if;
  if n.first_attempt_at <= now() - interval '23 hours' then
    return jsonb_build_object('requires_review', true);
  end if;
  if jsonb_typeof(p_payload) is distinct from 'object' or length(p_payload::text) > 64000
    or (select count(*) from jsonb_object_keys(p_payload)) <> 4
    or not (p_payload ?& array['from','to','subject','text'])
    or p_payload->'to' is distinct from jsonb_build_array(o.email)
    or jsonb_typeof(p_payload->'from') is distinct from 'string'
    or jsonb_typeof(p_payload->'subject') is distinct from 'string'
    or jsonb_typeof(p_payload->'text') is distinct from 'string'
  then raise exception 'Invalid purchase notification'; end if;
  update public.os_commerce_notifications set payload = coalesce(payload, p_payload),
    first_attempt_at = coalesce(first_attempt_at, now()), last_attempt_at = now(), attempt_count = attempt_count + 1
    where order_id = p_order_id and kind = 'purchase-welcome-v1' returning * into n;
  return to_jsonb(n);
end;
$$;

create or replace function public.os_commerce_mark_notification_sent(p_order_id uuid, p_provider_id text)
returns boolean language plpgsql security definer set search_path = pg_catalog, public as $$
declare n public.os_commerce_notifications;
begin
  if p_provider_id is null or p_provider_id !~ '^[A-Za-z0-9_-]{1,200}$' then raise exception 'Invalid email receipt'; end if;
  select * into n from public.os_commerce_notifications where order_id = p_order_id and kind = 'purchase-welcome-v1' for update;
  if not found or n.first_attempt_at is null then raise exception 'Notification attempt missing'; end if;
  if n.provider_id is not null and n.provider_id <> p_provider_id then raise exception 'Email receipt conflict'; end if;
  update public.os_commerce_notifications set sent_at = coalesce(sent_at, now()), provider_id = p_provider_id
    where order_id = p_order_id and kind = 'purchase-welcome-v1';
  return true;
end;
$$;

revoke all on function public.os_commerce_attach_session(uuid, text) from public, anon, authenticated;
revoke all on function public.os_commerce_valid_line_items(jsonb, integer, text, text) from public, anon, authenticated;
revoke all on function public.os_commerce_settle(text, jsonb) from public, anon, authenticated;
revoke all on function public.os_commerce_progress(uuid, text[]) from public, anon, authenticated;
revoke all on function public.os_commerce_issue_recovery(text, text, timestamptz, boolean) from public, anon, authenticated;
revoke all on function public.os_commerce_consume_recovery(uuid, text, text, timestamptz, boolean) from public, anon, authenticated;
revoke all on function public.os_commerce_prepare_notification(uuid, boolean, jsonb) from public, anon, authenticated;
revoke all on function public.os_commerce_mark_notification_sent(uuid, text) from public, anon, authenticated;
grant execute on function public.os_commerce_attach_session(uuid, text) to service_role;
grant execute on function public.os_commerce_valid_line_items(jsonb, integer, text, text) to service_role;
grant execute on function public.os_commerce_settle(text, jsonb) to service_role;
grant execute on function public.os_commerce_progress(uuid, text[]) to service_role;
grant execute on function public.os_commerce_issue_recovery(text, text, timestamptz, boolean) to service_role;
grant execute on function public.os_commerce_consume_recovery(uuid, text, text, timestamptz, boolean) to service_role;
grant execute on function public.os_commerce_prepare_notification(uuid, boolean, jsonb) to service_role;
grant execute on function public.os_commerce_mark_notification_sent(uuid, text) to service_role;

commit;
