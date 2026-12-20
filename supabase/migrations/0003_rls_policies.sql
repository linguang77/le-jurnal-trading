-- TRADELOG PRO — Row Level Security.
-- Every user-owned table is scoped to auth.uid(). No policy grants cross-user
-- access. The service role bypasses RLS and is used ONLY by Edge Functions.

alter table public.profiles enable row level security;
alter table public.trading_accounts enable row level security;
alter table public.instruments enable row level security;
alter table public.strategies enable row level security;
alter table public.trades enable row level security;
alter table public.trade_screenshots enable row level security;
alter table public.trading_rules enable row level security;
alter table public.account_transactions enable row level security;
alter table public.import_jobs enable row level security;
alter table public.ai_reports enable row level security;

-- profiles
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles for select using (id = auth.uid());
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles for insert with check (id = auth.uid());
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- generic helper for tables with a user_id column
do $$
declare
  t text;
begin
  foreach t in array array[
    'trading_accounts','strategies','trades','trade_screenshots',
    'trading_rules','account_transactions','import_jobs','ai_reports'
  ] loop
    execute format('drop policy if exists %I_select_own on public.%I', t, t);
    execute format('create policy %I_select_own on public.%I for select using (user_id = auth.uid())', t, t);
    execute format('drop policy if exists %I_insert_own on public.%I', t, t);
    execute format('create policy %I_insert_own on public.%I for insert with check (user_id = auth.uid())', t, t);
    execute format('drop policy if exists %I_update_own on public.%I', t, t);
    execute format('create policy %I_update_own on public.%I for update using (user_id = auth.uid()) with check (user_id = auth.uid())', t, t);
    execute format('drop policy if exists %I_delete_own on public.%I', t, t);
    execute format('create policy %I_delete_own on public.%I for delete using (user_id = auth.uid())', t, t);
  end loop;
end $$;

-- instruments: global templates are readable by everyone; custom rows are private.
drop policy if exists instruments_select on public.instruments;
create policy instruments_select on public.instruments
  for select using (user_id is null or user_id = auth.uid());
drop policy if exists instruments_insert on public.instruments;
create policy instruments_insert on public.instruments
  for insert with check (user_id = auth.uid());
drop policy if exists instruments_update on public.instruments;
create policy instruments_update on public.instruments
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists instruments_delete on public.instruments;
create policy instruments_delete on public.instruments
  for delete using (user_id = auth.uid());

-- Restrict direct table privileges; anon/authenticated access is via policies.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.instruments to anon;
