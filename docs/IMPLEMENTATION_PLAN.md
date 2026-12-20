# LE JURNAL TRADING — Implementation Plan (v2.0)

> **Trade Smart. Track Everything. Improve Consistently.**

Status: Active — 2026-11-22

---

## 0. Pre-flight audit (completed)

Existing workspace is a **Turborepo + pnpm** TypeScript monorepo named `tradelog-pro`:

| Area | Existing state | Action |
| --- | --- | --- |
| Web | Next.js 14, Tailwind, Recharts, 11 pages | Rebrand + full visual redesign to match reference video |
| Mobile | Expo / React Native, 9 screens | Rebrand + dark/emerald restyle |
| Engine | `@tradelog/trading-engine` (Decimal.js, tested) | **Keep** — single source of truth for all money math |
| Analytics | `@tradelog/analytics` (tested) | Keep + extend for new stats |
| Validation | Zod schemas | Keep + extend |
| Data | Supabase (Postgres) + RLS, demo mode | Keep + add integration schema |
| AI | Local deterministic analyst + optional LLM Edge Function | Keep + extend |
| Tests | Vitest unit tests, Playwright config | Keep + add integration tests |

**No existing user files will be deleted.** Work extends and rebrands the codebase in place.

---

## 1. Design source-of-truth (reference video)

The 22-second reference shows a premium, near-black trading workspace:

- Background `#090B0A`, sidebar black, thin borders, quiet cards.
- Emerald green profit / red loss / amber warnings & prop-firm CTAs.
- Greeting header ("Good evening, Thomas." + date), amber trading-hours warning.
- KPI cards: Net P&L (30D), Trades WoW with circular gauge, Day Win %, Avg Win.
- Trading calendar with green/red daily cells.
- Session Performance **radar chart**, Equity Curve, "Trading Tilt Score" gauge, Recent Trades.
- Trade history with icon sidebar, tabs (All / Win / Loss / Short), dense P&L table.
- Prop-firm challenge cards with balance, payout, daily loss limit, progress bars.
- Market Replay with globe, session checkboxes, playback controls.
- Collapsible icon rail sidebar; mobile navigation.

These become the design tokens and page composition of v2.0.

---

## 2. Architecture decision (transparent)

The brief requests NestJS + Prisma + Redis/BullMQ + Python FastAPI as the server stack. The repository already contains a **working, tested** Next.js + Supabase/Postgres + RLS foundation with 10 tables and full auth. Replacing it wholesale would destroy verified behaviour and violate "don't delete user work".

**Chosen approach**

- Keep Next.js Route Handlers as the **Integration API** (same REST contract as the requested NestJS controllers). auth via Supabase JWT, Postgres via Supabase, RLS for tenant isolation.
- Keep the TypeScript statistical engine instead of a separate Python service; the local analyst is deterministic and the optional LLM is called server-side. A Python/FastAPI adapter contract is documented for future extraction.
- Async work uses a DB-backed job queue (`integration_sync_jobs`) with retry/status, the equivalent of BullMQ, avoiding an extra Redis dependency for self-hosting. Redis/BullMQ swap-in points are documented.
- Everything else from the brief is implemented for real: MQL4/MQL5 EAs, webhook, manual journals, matching engine, Excel, AI, risk, Android, Docker, tests, docs.

Deviations are recorded in `docs/ARCHITECTURE.md` and the final report.

---

## 3. Phase plan

### Phase 1 — Foundation, brand, design system
- [x] Audit project + reference video
- [ ] Brand: LE JURNAL TRADING everywhere user-facing; tagline; logo mark
- [ ] Design tokens: `#090B0A` background, emerald accent, profit/loss/amber, thin borders, card system
- [ ] App shell: collapsible sidebar with 16 grouped nav items, mobile drawer, topbar with greeting/date
- [ ] Auth pages restyled to the new language ("access granted" loading motif)

### Phase 2 — Core journal (existing functionality, new design)
- [ ] Dashboard: all 12 KPIs + equity curve, daily/monthly P/L, cumulative, win/loss, strategy/session/instrument charts, date + account filters — all from DB/engine
- [ ] Trading Journal + manual entry (all brief fields) + screenshots + CRUD/duplicate/search/filter/export
- [ ] Trade History: dense table, All/Win/Loss/Short tabs
- [ ] Trading Calendar: green/red/gray daily cells, day drill-down
- [ ] Analytics + Performance pages

### Phase 3 — MT4 / MT5 automatic sync
- [ ] `LE_JURNAL_MT4_SYNC.mq4` — real EA, WebRequest, idempotency, timers/on-tick, account+order data
- [ ] `LE_JURNAL_MT5_SYNC.mq5` — real EA, HistorySelect/deals/positions/orders, separate order/position/deal handling
- [ ] Integration DB tables + RLS (connections, jobs, logs, external transactions, accounts)
- [ ] API: connections, sync-push, jobs, retry, status
- [ ] MT4/MT5 integration UI: status, Sync Now, date range, preview, selected sync, retry, logs, Allow WebRequest guide
- [ ] Mock API integration tests for both EA payload contracts

### Phase 4 — TradingView + matching
- [ ] `POST /api/integrations/tradingview/webhook` — secret validation, event ID dedupe, immediate 200 + queued job, alert store, retry, test endpoint
- [ ] TradingView Integration page: webhook URL, secret management, alert history/status/failures
- [ ] Manual TradingView journal page: all fields, chart URL, 4 screenshot categories, draft/final, link alert
- [ ] Matching engine: symbol/side/time/price/account scoring, ambiguity guard, Matched/Unmatched/Manually Linked, confidence details, UI

### Phase 5 — AI, risk, Excel, reports
- [ ] AI Trading Coach: weekly/monthly review, mistakes, strategy/risk evaluation, recommendations — real data + sample sizes + no guaranteed-profit claims
- [ ] Risk Management: position/lot size, risk %, amount, SL/TP, RR, daily loss limit, max DD, personal settings, breach notifications
- [ ] Excel Import/Export (XLSX/CSV): preview, mapping, validation, duplicates, history, error report, PDF
- [ ] Reports page

### Phase 6 — Android + responsive
- [ ] Rebrand Expo app, dark/emerald theme, bottom nav
- [ ] Dashboard, trades, calendar, analytics, risk, AI, reports, settings, integration status
- [ ] Responsive web polish

### Phase 7 — Quality, docs, acceptance
- [ ] Unit + integration tests; acceptance matrix with explicit test results
- [ ] README, install/deploy guides, EA installation guide, API docs, env example
- [ ] Docker Compose + Nginx config
- [ ] Final verification: typecheck, tests, build

---

## 4. Acceptance criteria

The 16 acceptance tests from the brief will each be recorded with **PASS / PASS (mock) / BLOCKED (reason)** in `docs/ACCEPTANCE_RESULTS.md`. Nothing will be marked PASS without an executed test. External prerequisites (real MT4/MT5 terminal, broker demo account, TradingView account, LLM key, Android SDK) are reported as BLOCKED with the implemented alternative.
