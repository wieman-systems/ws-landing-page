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

create table if not exists public.os_commerce_events (
  event_id text primary key,
  order_id uuid not null references public.os_commerce_orders(id),
  state text not null check (state in ('paid', 'refunded', 'disputed')),
  created_at timestamptz not null default now()
);

alter table public.os_commerce_orders enable row level security;
alter table public.os_commerce_events enable row level security;
-- No anonymous or authenticated policies: buyers access only the authenticated server API.
revoke all on public.os_commerce_orders, public.os_commerce_events from public, anon, authenticated;
grant select, insert, update on public.os_commerce_orders to service_role;
grant select, insert on public.os_commerce_events to service_role;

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
    or p_snapshot->>'offer_version' is distinct from o.offer_version
    or (p_snapshot->>'livemode')::boolean is distinct from o.livemode
    or incoming_tax_mode is distinct from o.tax_mode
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

revoke all on function public.os_commerce_attach_session(uuid, text) from public, anon, authenticated;
revoke all on function public.os_commerce_settle(text, jsonb) from public, anon, authenticated;
revoke all on function public.os_commerce_progress(uuid, text[]) from public, anon, authenticated;
revoke all on function public.os_commerce_issue_recovery(text, text, timestamptz, boolean) from public, anon, authenticated;
revoke all on function public.os_commerce_consume_recovery(uuid, text, text, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.os_commerce_attach_session(uuid, text) to service_role;
grant execute on function public.os_commerce_settle(text, jsonb) to service_role;
grant execute on function public.os_commerce_progress(uuid, text[]) to service_role;
grant execute on function public.os_commerce_issue_recovery(text, text, timestamptz, boolean) to service_role;
grant execute on function public.os_commerce_consume_recovery(uuid, text, text, timestamptz, boolean) to service_role;

commit;
