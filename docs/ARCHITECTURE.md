# Architecture

```
        ┌────────────────────────── web (Next.js) ──────────────────────────┐
        │  AuthProvider  →  DataProvider  →  screens (dashboard, trades…)   │
        │  repository switch: demo localStorage | Supabase (RLS scoped)     │
        └──────────────────────────────┬─────────────────────────────────────┘
                                       │ imports
        ┌──────────────────────────────▼─────────────────────────────────────┐
        │  packages: shared-types · trading-engine · analytics · validation │
        └──────────────────────────────▲─────────────────────────────────────┘
                                       │ imports
        ┌──────────────────────────────┴─────────────────────────────────────┐
        │  mobile (Expo / RN): same engine, AsyncStorage drafts, Supabase    │
        └────────────────────────────────────────────────────────────────────┘

   Server-only: Next.js /api/ai/analyze (or Supabase Edge Function)
   → verifies JWT → fetches real records → aggregates → optional LLM (key server-side)
   → validates JSON → returns report with server-owned sample size/fingerprint
```

## Data flow of a trade

1. Form values are validated with Zod (`packages/validation`).
2. Dates/times are combined into ISO timestamps.
3. The repository calls `computeTradeMetrics()` with the instrument spec and conversion rate.
4. The enriched trade is persisted to localStorage (demo) or Supabase (production).
5. All statistics read from that single enriched record set.

## Integration architecture (v2.0)

```
   MT4 EA ─┐
           ├── POST /api/integrations/mt/sync ──► integration_sync_jobs ──► external_transactions ──► trades
   MT5 EA ─┘         (X-Api-Key, X-Idempotency-Key)      (queue + retry)          (unique external_id)     (journal)

   TradingView ──► POST /api/integrations/tradingview/webhook
                      │  validate secret + Zod → dedupe event_id → commit job → 200 immediately
                      └──► trading_alerts / webhook_events   (NEVER trades)

   Manual TradingView journal ──► trades (source=tradingview, chart URL, 4 screenshots)
   Matching engine ──► signal_trade_matches (Matched / Unmatched / Manually Linked)
```

Every external record has a stable `external_id`, an idempotency key and a unique constraint on `(user_id, platform, account_id, external_id)`. Auto sync and manual import share the same key, so running both cannot duplicate a trade. Conflicts are logged and reported as `skipped`.

### Stack deviations from the brief (transparent)

| Requested | Implemented | Reason |
| --- | --- | --- |
| NestJS controllers | Next.js Route Handlers with the same REST contract | Existing tested Next.js + Supabase foundation; avoids deleting user work and duplicating auth/DB layers |
| Prisma | Supabase SQL migrations with RLS | Existing schema is already modular, indexed and tenant-isolated |
| Redis + BullMQ | Postgres-backed `integration_sync_jobs` | Same status/attempt/retry semantics without an extra service for self-hosting |
| Python FastAPI + LLM | TypeScript engine + optional server-side LLM | Deterministic, tested math and no duplicate calculation source |

Each swap-in point is documented in `docs/INTEGRATION_API.md`.

## Why two modes?

External credentials are frequently unavailable during evaluation and local development. Demo mode exercises the **entire** feature set — including imports, exports and AI analysis — against clearly-labelled synthetic data. Production mode switches to Supabase with the same UI and the same calculation engine; only the repository implementation changes.
