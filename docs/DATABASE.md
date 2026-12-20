# Database documentation

PostgreSQL via Supabase. Migrations are in `supabase/migrations/` and must be applied in filename order.

## Tables

| Table | Purpose | Owner column |
| --- | --- | --- |
| `profiles` | Display name, timezone, base currency | `id` (= `auth.users.id`) |
| `trading_accounts` | Balance, initial balance, currency, broker | `user_id` |
| `instruments` | Global reference templates + per-user/broker overrides | `user_id` (nullable for global) |
| `strategies` | Default and custom strategy names | `user_id` |
| `trades` | Full trade record (all spec fields) | `user_id` |
| `trade_screenshots` | Pre/post trade images | `user_id` |
| `trading_rules` | Configurable risk thresholds | `user_id` |
| `account_transactions` | Deposits, withdrawals, fees, adjustments | `user_id` |
| `import_jobs` | Import status, row counts, error report | `user_id` |
| `ai_reports` | Generated reports and data fingerprint | `user_id` |

## Safety properties

- Primary keys are `uuid` (`gen_random_uuid()`).
- All money columns are `numeric(18,2)` / `numeric(20,10)` — **never** `float`/`double`.
- Foreign keys cascade from `auth.users` and from `trading_accounts`/`trades`.
- CHECK constraints restrict `side`, `status`, `market_category`, positive prices/volumes, non-negative costs, and require `exit_at`/`exit_price` for closed trades.
- Indexes cover the common filters: `(user_id, entry_at desc)`, `(user_id, exit_at desc)`, account, instrument, status, strategy.
- **RLS is enabled on all 10 tables.** Policies require `auth.uid()` to match the owner for SELECT/INSERT/UPDATE/DELETE. `instruments` additionally allows reading global templates (`user_id IS NULL`).
- Storage bucket `trade-screenshots` is private; object paths start with the user's UUID and policies check `(storage.foldername(name))[1] = auth.uid()::text`.
- `handle_new_user()` bootstrap trigger creates a profile, a default account and default risk rules for each new auth user.
- `set_updated_at()` triggers maintain timestamps.
- The `SUPABASE_SERVICE_ROLE_KEY` is never used in frontend code; the Edge Function uses it only for server-side work and verifies the caller's JWT before touching data.

## Applying migrations

```bash
# Supabase CLI
supabase link --project-ref <ref>
supabase db push
psql "$DATABASE_URL" -f supabase/seed.sql
```

Or paste each migration file into the Supabase SQL editor in order, then run `seed.sql`.

## Query scoping

Client code always adds `.eq('user_id', user.id)` in addition to relying on RLS (defence in depth). The AI API route reads trades server-side with the caller's access token so RLS applies; it never trusts trade content sent by the client.
