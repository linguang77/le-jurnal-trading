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
