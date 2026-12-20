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
