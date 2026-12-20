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
