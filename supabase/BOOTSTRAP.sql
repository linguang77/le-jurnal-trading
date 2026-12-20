-- ============ 0001_core_schema.sql ============

-- TRADELOG PRO — core schema
-- All monetary values use NUMERIC (never floating point). All user-owned tables
-- have a user_id and are protected by RLS in 0003_rls_policies.sql.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  timezone text not null default 'UTC',
  base_currency text not null default 'USD',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- --------------------------------------------------------- trading_accounts
create table if not exists public.trading_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  broker text not null default '',
  currency text not null default 'USD' check (char_length(currency) between 3 and 5),
  initial_balance numeric(18,2) not null default 0 check (initial_balance >= 0),
  balance numeric(18,2) not null default 0,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_accounts_user on public.trading_accounts(user_id);

-- --------------------------------------------------------------- instruments
-- user_id IS NULL rows are platform reference templates; user/broker rows are
-- explicit overrides. The engine never invents a contract specification.
create table if not exists public.instruments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  broker text,
  symbol text not null,
  name text not null,
  category text not null check (category in ('forex','xauusd','crypto')),
  contract_size numeric(20,8) not null check (contract_size > 0),
  base_currency text not null,
  quote_currency text not null,
  pip_size numeric(20,10) not null check (pip_size > 0),
  tick_size numeric(20,10) not null check (tick_size > 0),
  tick_value numeric(20,8) not null check (tick_value > 0),
  quote_to_account_rate numeric(20,10) check (quote_to_account_rate is null or quote_to_account_rate > 0),
  margin_rate numeric(10,6) check (margin_rate is null or margin_rate > 0),
  has_swap boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_instruments_symbol on public.instruments(symbol);
create index if not exists idx_instruments_user on public.instruments(user_id);

-- ----------------------------------------------------------------- strategies
create table if not exists public.strategies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  is_custom boolean not null default true,
  description text,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

-- --------------------------------------------------------------------- trades
create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references public.trading_accounts(id) on delete cascade,

  instrument text not null,
  market_category text not null check (market_category in ('forex','xauusd','crypto')),
  side text not null check (side in ('buy','sell')),
  timeframe text,
  session text,

  entry_at timestamptz not null,
  exit_at timestamptz,
  entry_price numeric(20,10) not null check (entry_price > 0),
  stop_loss numeric(20,10) check (stop_loss is null or stop_loss > 0),
  take_profit numeric(20,10) check (take_profit is null or take_profit > 0),
  exit_price numeric(20,10) check (exit_price is null or exit_price > 0),

  lot_size numeric(20,8) not null check (lot_size > 0),
  quantity numeric(20,8) check (quantity is null or quantity > 0),
  contract_size numeric(20,8) check (contract_size is null or contract_size > 0),

  initial_risk numeric(18,2) check (initial_risk is null or initial_risk >= 0),
  risk_percent numeric(8,4) check (risk_percent is null or (risk_percent >= 0 and risk_percent <= 100)),
  gross_pnl numeric(18,2),
  commission numeric(18,2) not null default 0 check (commission >= 0),
  swap numeric(18,2) not null default 0,
  funding_fee numeric(18,2) not null default 0 check (funding_fee >= 0),
  net_pnl numeric(18,2),
  r_multiple numeric(18,4),

  strategy text,
  setup text,
  entry_reason text,
  exit_reason text,
  market_condition text,
  emotional_condition text,
  mistakes jsonb not null default '[]'::jsonb,
  lessons_learned text,
  notes text,
  tags jsonb not null default '[]'::jsonb,

  pre_trade_screenshot_url text,
  post_trade_screenshot_url text,

  status text not null default 'closed' check (status in ('open','closed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint trades_exit_after_entry check (exit_at is null or exit_at >= entry_at),
  constraint trades_closed_has_exit check (status <> 'closed' or (exit_at is not null and exit_price is not null))
);
create index if not exists idx_trades_user on public.trades(user_id);
create index if not exists idx_trades_account on public.trades(account_id);
create index if not exists idx_trades_entry_at on public.trades(user_id, entry_at desc);
create index if not exists idx_trades_exit_at on public.trades(user_id, exit_at desc);
create index if not exists idx_trades_instrument on public.trades(user_id, instrument);
create index if not exists idx_trades_status on public.trades(user_id, status);
create index if not exists idx_trades_strategy on public.trades(user_id, strategy);

-- ---------------------------------------------------------- trade_screenshots
create table if not exists public.trade_screenshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  trade_id uuid not null references public.trades(id) on delete cascade,
  kind text not null check (kind in ('pre','post')),
  url text not null,
  storage_path text,
  created_at timestamptz not null default now()
);
create index if not exists idx_screenshots_trade on public.trade_screenshots(trade_id);

-- ============ 0002_secondary_schema.sql ============

-- TRADELOG PRO — risk rules, cash movements, imports and AI reports

create table if not exists public.trading_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  max_risk_per_trade_percent numeric(8,4) not null default 2 check (max_risk_per_trade_percent > 0),
  max_daily_loss_percent numeric(8,4) not null default 3 check (max_daily_loss_percent > 0),
  max_daily_profit_target_percent numeric(8,4) not null default 5 check (max_daily_profit_target_percent > 0),
  max_total_open_risk_percent numeric(8,4) not null default 6 check (max_total_open_risk_percent > 0),
  max_drawdown_percent numeric(8,4) not null default 15 check (max_drawdown_percent > 0),
  max_consecutive_losses integer not null default 3 check (max_consecutive_losses > 0),
  require_stop_loss boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.account_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references public.trading_accounts(id) on delete cascade,
  type text not null check (type in ('deposit','withdrawal','fee','adjustment')),
  amount numeric(18,2) not null check (amount <> 0),
  occurred_at timestamptz not null default now(),
  note text,
  created_at timestamptz not null default now()
);
create index if not exists idx_account_tx_account on public.account_transactions(account_id, occurred_at desc);

create table if not exists public.import_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid references public.trading_accounts(id) on delete set null,
  file_name text not null,
  storage_path text,
  sheet_name text,
  status text not null default 'preview' check (status in ('preview','confirmed','completed','failed')),
  total_rows integer not null default 0,
  valid_rows integer not null default 0,
  invalid_rows integer not null default 0,
  duplicate_rows integer not null default 0,
  imported_rows integer not null default 0,
  error_report jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_import_jobs_user on public.import_jobs(user_id, created_at desc);

create table if not exists public.ai_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  period text not null check (period in ('weekly','monthly','quarterly','yearly')),
  payload jsonb not null,
  sample_size integer not null default 0,
  data_fingerprint jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_ai_reports_user on public.ai_reports(user_id, created_at desc);

-- ============ 0003_rls_policies.sql ============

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

-- ============ 0004_triggers_and_storage.sql ============

-- TRADELOG PRO — timestamps, default user setup and screenshot storage.

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists trg_accounts_updated on public.trading_accounts;
create trigger trg_accounts_updated before update on public.trading_accounts
  for each row execute function public.set_updated_at();
drop trigger if exists trg_rules_updated on public.trading_rules;
create trigger trg_rules_updated before update on public.trading_rules
  for each row execute function public.set_updated_at();
drop trigger if exists trg_trades_updated on public.trades;
create trigger trg_trades_updated before update on public.trades
  for each row execute function public.set_updated_at();
drop trigger if exists trg_imports_updated on public.import_jobs;
create trigger trg_imports_updated before update on public.import_jobs
  for each row execute function public.set_updated_at();
drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create a profile, a default account and default rules for every new auth user.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), new.raw_user_meta_data->>'full_name')
  on conflict (id) do nothing;

  insert into public.trading_accounts (user_id, name, broker, currency, initial_balance, balance)
  values (new.id, 'Main Trading Account', 'My Broker', 'USD', 10000, 10000)
  on conflict do nothing;

  insert into public.trading_rules (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Screenshot storage bucket. Objects are stored as <user_id>/<trade_id>/<file>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trade-screenshots', 'trade-screenshots', false, 10485760,
        array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;

drop policy if exists "screenshots read own" on storage.objects;
create policy "screenshots read own" on storage.objects for select
  using (bucket_id = 'trade-screenshots' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "screenshots insert own" on storage.objects;
create policy "screenshots insert own" on storage.objects for insert
  with check (bucket_id = 'trade-screenshots' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "screenshots delete own" on storage.objects;
create policy "screenshots delete own" on storage.objects for delete
  using (bucket_id = 'trade-screenshots' and (storage.foldername(name))[1] = auth.uid()::text);

-- ============ 0005_integration_schema.sql ============

-- TRADELOG PRO — integration schema (MT4 / MT5 / TradingView + signal matching)
-- Conventions follow 0001..0004: pgcrypto UUIDs, NUMERIC money, timestamptz,
-- user_id on every owned table, RLS in the same style as 0003, updated_at via
-- the shared public.set_updated_at() trigger function created in 0004.
-- NOTE: the `trades` table already exists (0001) and is referenced, not recreated.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------- connections
create table if not exists public.integration_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  -- Kept as TEXT + CHECK (rather than a native enum) to match the rest of the schema.
  platform text not null check (platform in ('MT4','MT5','TRADINGVIEW')),
  account_id uuid not null references public.trading_accounts(id) on delete cascade,
  connection_name text not null check (char_length(connection_name) between 1 and 80),
  -- NEVER stores a plaintext key. Format: sha256(salt || ':' || apiKey); the
  -- per-record random salt lives in config.apiKeySalt (not a secret itself).
  api_key_hash text,
  status text not null default 'active' check (status in ('active','inactive','error')),
  last_sync_at timestamptz,
  last_error text,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, platform, account_id)
);
create index if not exists idx_integration_connections_user on public.integration_connections(user_id, created_at desc);
create index if not exists idx_integration_connections_status on public.integration_connections(user_id, status);
create index if not exists idx_integration_connections_account on public.integration_connections(account_id);

-- ---------------------------------------------------------------------- jobs
create table if not exists public.integration_sync_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  connection_id uuid references public.integration_connections(id) on delete set null,
  job_type text not null check (job_type in ('mt_sync','tradingview_alert','tradingview_analysis','manual_match')),
  status text not null default 'queued' check (status in ('queued','running','succeeded','failed','retry')),
  payload jsonb not null default '{}'::jsonb,
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 3 check (max_attempts > 0),
  idempotency_key text not null,
  error text,
  scheduled_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);
create index if not exists idx_integration_jobs_user on public.integration_sync_jobs(user_id, created_at desc);
create index if not exists idx_integration_jobs_status on public.integration_sync_jobs(status, scheduled_at);
create index if not exists idx_integration_jobs_connection on public.integration_sync_jobs(connection_id, created_at desc);
create index if not exists idx_integration_jobs_idempotency on public.integration_sync_jobs(user_id, idempotency_key);

-- ----------------------------------------------------------------------- logs
create table if not exists public.integration_sync_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid references public.integration_sync_jobs(id) on delete set null,
  connection_id uuid references public.integration_connections(id) on delete set null,
  level text not null default 'info' check (level in ('debug','info','warn','error')),
  message text not null,
  context jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_integration_logs_user on public.integration_sync_logs(user_id, created_at desc);
create index if not exists idx_integration_logs_job on public.integration_sync_logs(job_id, created_at desc);
create index if not exists idx_integration_logs_connection on public.integration_sync_logs(connection_id, created_at desc);
create index if not exists idx_integration_logs_status on public.integration_sync_logs(user_id, level);

-- -------------------------------------------------------- external_transactions
create table if not exists public.external_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  connection_id uuid references public.integration_connections(id) on delete set null,
  account_id uuid not null references public.trading_accounts(id) on delete cascade,
  platform text not null check (platform in ('MT4','MT5')),
  external_id text not null,
  idempotency_key text not null,
  -- 'trade'/'heartbeat' are emitted by the MQL4/MQL5 EAs; the others keep the
  -- original brief-shaped payloads backward-compatible.
  record_type text not null check (record_type in ('trade','heartbeat','buy','sell','order','position','deal')),
  raw_payload jsonb not null default '{}'::jsonb,
  normalized_payload jsonb not null default '{}'::jsonb,
  -- 'pending' = staged and awaiting manual selection; 'imported' = staged row
  -- that has since been linked to a journal trade; 'processed' = imported
  -- automatically during an EA push (autoImport: true).
  sync_status text not null default 'pending' check (sync_status in ('pending','imported','processed','failed','skipped')),
  trade_id uuid references public.trades(id) on delete set null,
  last_error text,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, platform, account_id, external_id),
  unique (user_id, idempotency_key)
);
create index if not exists idx_external_tx_user on public.external_transactions(user_id, first_seen_at desc);
create index if not exists idx_external_tx_external_id on public.external_transactions(user_id, platform, account_id, external_id);
create index if not exists idx_external_tx_idempotency on public.external_transactions(user_id, idempotency_key);
create index if not exists idx_external_tx_status on public.external_transactions(user_id, sync_status);
create index if not exists idx_external_tx_trade on public.external_transactions(trade_id);
create index if not exists idx_external_tx_seen on public.external_transactions(user_id, last_seen_at desc);

-- -------------------------------------------------------------- trading_alerts
create table if not exists public.trading_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  connection_id uuid references public.integration_connections(id) on delete set null,
  event_id text not null,
  symbol text not null,
  action text not null,
  price numeric(20,10) not null check (price > 0),
  timeframe text,
  strategy text,
  alert_payload jsonb not null default '{}'::jsonb,
  chart_url text,
  status text not null default 'pending' check (status in ('pending','processed','failed','ignored')),
  linked_trade_id uuid references public.trades(id) on delete set null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text,
  created_at timestamptz not null default now(),
  unique (user_id, event_id)
);
create index if not exists idx_trading_alerts_user on public.trading_alerts(user_id, received_at desc);
create index if not exists idx_trading_alerts_event_id on public.trading_alerts(user_id, event_id);
create index if not exists idx_trading_alerts_status on public.trading_alerts(user_id, status);
create index if not exists idx_trading_alerts_symbol on public.trading_alerts(user_id, symbol);
create index if not exists idx_trading_alerts_trade on public.trading_alerts(linked_trade_id);

-- --------------------------------------------------------------- webhook_events
-- Webhook path note: TradingView cannot send a Supabase JWT. The webhook handler
-- validates a server-side shared secret, then writes this row using the service
-- role (which bypasses RLS). user_id is NULL until the owning connection resolves
-- the user; once resolved the handler stitches the user_id into the row. The RLS
-- policies below intentionally expose only rows whose user_id = auth.uid().
create table if not exists public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  event_id text not null,
  source text not null,
  signature_valid boolean not null default false,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'received' check (status in ('received','processed','failed','duplicate')),
  error text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (source, event_id)
);
create index if not exists idx_webhook_events_user on public.webhook_events(user_id, received_at desc);
create index if not exists idx_webhook_events_event_id on public.webhook_events(source, event_id);
create index if not exists idx_webhook_events_status on public.webhook_events(status, received_at desc);

-- ---------------------------------------------------------- signal_trade_matches
create table if not exists public.signal_trade_matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  alert_id uuid not null references public.trading_alerts(id) on delete cascade,
  trade_id uuid not null references public.trades(id) on delete cascade,
  status text not null check (status in ('matched','unmatched','manually_linked')),
  score numeric(5,4) check (score is null or (score >= 0 and score <= 1)),
  reasons jsonb not null default '[]'::jsonb,
  price_difference numeric(20,10),
  execution_delay_seconds integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, alert_id, trade_id)
);
create index if not exists idx_signal_matches_user on public.signal_trade_matches(user_id, created_at desc);
create index if not exists idx_signal_matches_alert on public.signal_trade_matches(alert_id);
create index if not exists idx_signal_matches_trade on public.signal_trade_matches(trade_id);
create index if not exists idx_signal_matches_status on public.signal_trade_matches(user_id, status);

-- ------------------------------------------------------------------- updated_at
drop trigger if exists trg_integration_connections_updated on public.integration_connections;
create trigger trg_integration_connections_updated before update on public.integration_connections
  for each row execute function public.set_updated_at();
drop trigger if exists trg_external_transactions_updated on public.external_transactions;
create trigger trg_external_transactions_updated before update on public.external_transactions
  for each row execute function public.set_updated_at();
drop trigger if exists trg_signal_trade_matches_updated on public.signal_trade_matches;
create trigger trg_signal_trade_matches_updated before update on public.signal_trade_matches
  for each row execute function public.set_updated_at();

-- -------------------------------------------------------------------------- RLS
alter table public.integration_connections enable row level security;
alter table public.integration_sync_jobs enable row level security;
alter table public.integration_sync_logs enable row level security;
alter table public.external_transactions enable row level security;
alter table public.trading_alerts enable row level security;
alter table public.webhook_events enable row level security;
alter table public.signal_trade_matches enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array[
    'integration_connections','integration_sync_jobs','integration_sync_logs',
    'external_transactions','trading_alerts','webhook_events','signal_trade_matches'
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

-- 0003 granted privileges on the tables that existed at that time only.
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.integration_connections,
  public.integration_sync_jobs,
  public.integration_sync_logs,
  public.external_transactions,
  public.trading_alerts,
  public.webhook_events,
  public.signal_trade_matches
to authenticated;

-- service_role bypasses RLS by design and is used by the webhook route for the
-- pre-user insert described above. Never expose the service-role key to clients.

-- ============ 0006_tradingview_trade_fields.sql ============

-- LE JURNAL TRADING — TradingView manual journal fields on trades
-- Adds structured chart URL, four screenshot categories, origin source and
-- alert linkage. All columns are nullable so existing records remain valid.

ALTER TABLE public.trades
  ADD COLUMN IF NOT EXISTS chart_url TEXT,
  ADD COLUMN IF NOT EXISTS entry_confirmation_screenshot_url TEXT,
  ADD COLUMN IF NOT EXISTS during_trade_screenshot_url TEXT,
  ADD COLUMN IF NOT EXISTS source TEXT CHECK (
    source IS NULL OR source IN ('manual', 'mt4', 'mt5', 'tradingview', 'excel')
  ),
  ADD COLUMN IF NOT EXISTS linked_alert_id UUID;

COMMENT ON COLUMN public.trades.chart_url IS 'TradingView chart URL used for the manual journal.';
COMMENT ON COLUMN public.trades.source IS 'Record origin. TradingView alerts are never stored as trades; only manual journal entries use source=tradingview.';
COMMENT ON COLUMN public.trades.linked_alert_id IS 'TradingView alert matched or manually linked to this executed trade.';

CREATE INDEX IF NOT EXISTS idx_trades_source ON public.trades (user_id, source);
CREATE INDEX IF NOT EXISTS idx_trades_linked_alert ON public.trades (user_id, linked_alert_id);

-- ============ 0007_trade_confidence.sql ============

-- LE JURNAL TRADING — confidence level with emoji scale
ALTER TABLE public.trades
  ADD COLUMN IF NOT EXISTS confidence TEXT CHECK (
    confidence IS NULL OR confidence IN (
      'sangat_rendah', 'rendah', 'sedang', 'tinggi', 'sangat_tinggi'
    )
  );

COMMENT ON COLUMN public.trades.confidence IS 'Trader confidence at entry, chosen from an emoji scale.';

-- ============ 0008_trading_rule_preferences.sql ============

-- Freely selectable trading rules (checklist + custom rules).
alter table if exists public.trading_rules
  add column if not exists selected_rules jsonb not null default '{"selectedRuleIds":[],"customRules":[]}'::jsonb;
