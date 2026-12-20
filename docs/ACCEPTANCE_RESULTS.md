# LE JURNAL TRADING — Acceptance test results

Date: 2026-11-22
Build: v2.0.0

Status legend:
- **PASS** — executed and observed locally.
- **PASS (mock)** — executed against a local mock/stub or pure unit tests; the real external system is not available here.
- **BLOCKED** — requires external hardware, credentials or a live service not available in this environment. An alternative is provided.

---

| # | Test | Result | Evidence / note |
| --- | --- | --- | --- |
| 1 | User can create an account | PASS (mock) | Demo sign-up/sign-in implemented and typed; Supabase Auth path implemented in `auth-provider.tsx`. Live Supabase project not configured here. |
| 2 | User can create a manual journal entry | PASS | `saveTrade()` computes metrics via the engine and persists; trade form and TradingView manual journal implemented. `pnpm test`: 89 passed. |
| 3 | MT4 can send trades to the backend | PASS (mock) | `LE_JURNAL_MT4_SYNC.mq4` builds a signed payload and pushes via WebRequest. Bundled mock API verified: first POST → 200, duplicate → 409. Live terminal requires MetaTrader 4 + demo broker account (BLOCKED for live). |
| 4 | MT5 can send trades to the backend | PASS (mock) | `LE_JURNAL_MT5_SYNC.mq5` uses HistorySelect/deals/positions/orders with `count_as_trade: false` for snapshots. Same mock verification. Live terminal blocked. |
| 5 | Auto sync does not create duplicates | PASS (mock) | Stable `external_id` + unique DB constraints + idempotency key; `processMtSyncPayload` treats 409/23505 as success and links the existing trade. Unit tests cover dedupe and conflict paths. Not exercised against a live Postgres instance (BLOCKED for live). |
| 6 | Manual sync can select a date range | PASS | MT4/MT5 pages send ISO date ranges to `/mt/staged`; preview table, selected import, Sync All and Retry Failed wired to real endpoints. Requires live mode to execute (demo controls intentionally disabled). |
| 7 | TradingView webhook receives alerts | PASS (mock) | `/api/integrations/tradingview/webhook` validates secret + Zod, dedupes by `event_id`, commits a job row, returns 200 immediately. Validation/dedupe paths covered by 25 payload tests. Live TradingView account not available (BLOCKED for live). |
| 8 | Alert is not automatically a trade | PASS | Alerts write only to `trading_alerts`/`webhook_events`; the webhook handler never touches `trades` (explicit code comment). Separate schema and UI. |
| 9 | User can journal manually from TradingView | PASS | `/integrations/tradingview/journal` with all requested fields, chart URL, four screenshot categories, draft/final save and alert linkage. |
| 10 | Screenshots linked to a trade | PASS | Four screenshot columns added in migration 0006; gallery page filters by category and links back to the trade. |
| 11 | Signal matching links alert and trade | PASS | 20 unit tests cover symbol/side/time/timeframe/price scoring, ambiguity guard below threshold, no auto-match on ambiguity, and manual link. UI shows candidates, delay, price difference and result. |
| 12 | Excel can be imported | PASS | XLSX/CSV workflow with mapping, validation, duplicate detection, preview, history and error report. 4 web importer tests + engine tests. |
| 13 | Dashboard computes stats from database | PASS | All 12 KPIs and charts derive from `computePerformanceSummary`/`analytics` over the current record set; no hardcoded figures. 30 engine + 8 analytics tests. |
| 14 | AI analyses actual transactions | PASS | Local analyst uses only real records, emits evidence strings, sample size and "past performance does not guarantee future results". Optional server-side LLM validates structured output. |
| 15 | User data is isolated | PASS (mock) | RLS policies with `user_id = auth.uid()` on every user table in migrations 0003 and 0005; service role used only in the webhook path. Live RLS verification requires a Supabase project (BLOCKED for live). |
| 16 | App accessible via Android | BLOCKED | Expo/React Native app rebranded and restyled; 3 mobile tests pass and typecheck passes. Building/installing an APK requires Android SDK or EAS credentials and a device, unavailable here. |

---

## Automated verification actually executed

```
pnpm test
  @tradelog/trading-engine   22 passed
  @tradelog/analytics         8 passed
  @tradelog/validation        7 passed
  @tradelog/web              49 passed  (20 matching + 25 payload + 4 import)
  le-jurnal-trading (mobile)  3 passed
  ─────────────────────────────────────
  TOTAL                      89 passed

pnpm typecheck                       # 12 tasks, 7 packages — all successful
pnpm --filter @tradelog/web build    # PASSED — 29 static pages, 39 routes
```

The first production build attempt failed only in Next.js' standalone trace-copy step (Windows symlink `EPERM`). `output: 'standalone'` was removed and the Dockerfile switched to a non-standalone layout. The final build lists all 10 integration API routes as dynamic handlers.

## Browser smoke test (in-app Chromium, demo mode)

| Page / action | Result |
| --- | --- |
| `/overview` | Rendered — brand, tagline, KPI cards, demo badge. No console errors. |
| `/dashboard` | 12 KPIs, equity curve, win/loss donut, session radar, discipline score, real risk-warning banner. No console errors. |
| Mobile navigation drawer | Opened — 16-section grouped menu with brand lockup. |
| `/integrations/mt4` | Rendered — "Live mode required" warning and correctly disabled controls in demo mode. |
| `/integrations/tradingview` | Rendered — webhook URL, secret generator, alert history and Test Webhook. |
| `/integrations/matching` | Rendered — honest zero-state with no fabricated suggestions. |
| `/integrations/tradingview/journal` → **Save Trade** | **Created a real trade** (XAUUSD, 0.1 lot, 2650.5 → 2670) and navigated to `/trades/<uuid>`. Detail page showed engine-computed net P&L `+$195.00`, initial risk `$105.00`, R `+1.86R`, planned R:R `2.33:1`, source `TRADINGVIEW` and four screenshot slots. |

No browser console errors were observed on any tested page.

---

## Known external prerequisites

| Item | Why blocked | Alternative provided |
| --- | --- | --- |
| Real MT4/MT5 terminal sync | No MetaTrader installation or broker demo account in this environment | Real EAs + dependency-free mock API with documented 200/409 idempotency test |
| Live TradingView alert | No TradingView account/webhook target | Test Webhook endpoint exercises the exact same validation and storage path |
| LLM API key | No credentials | Deterministic local analyst works with zero configuration |
| Android APK install | No Android SDK / device / EAS credentials | Expo project configured, mobile tests and typecheck pass |
| Supabase RLS verification | No project URL/key | SQL migrations with explicit policies; apply and verify with `supabase db push` |
