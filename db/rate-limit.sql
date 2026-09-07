create table if not exists public.os_commerce_rate_buckets (
  key text primary key,
  window_start timestamptz not null default now(),
  hits integer not null default 1
);
alter table public.os_commerce_rate_buckets enable row level security;
revoke all on public.os_commerce_rate_buckets from anon, authenticated;
create or replace function public.os_commerce_rate_limit(bucket_key text,max_hits integer,window_seconds integer)
returns boolean language plpgsql security definer set search_path=pg_catalog,public as $$
declare n integer;
begin
  if max_hits<1 or max_hits>100 or window_seconds<60 or window_seconds>86400 or length(bucket_key)<>64 then return false; end if;
  insert into public.os_commerce_rate_buckets(key) values(bucket_key)
  on conflict(key) do update set
    hits=case when os_commerce_rate_buckets.window_start < now()-make_interval(secs=>window_seconds) then 1 else os_commerce_rate_buckets.hits+1 end,
    window_start=case when os_commerce_rate_buckets.window_start < now()-make_interval(secs=>window_seconds) then now() else os_commerce_rate_buckets.window_start end
  returning hits into n;
  delete from public.os_commerce_rate_buckets where window_start < now()-interval '2 days';
  return n<=max_hits;
end; $$;
revoke all on function public.os_commerce_rate_limit(text,integer,integer) from public,anon,authenticated;
grant execute on function public.os_commerce_rate_limit(text,integer,integer) to service_role;
