# LE JURNAL TRADING

**Trade Smart. Track Everything. Improve Consistently.**

> Professional trading journal — web + Android — with real MT4/MT5 synchronization, TradingView signal handling, accurate analytics and an evidence-based AI Trading Coach.

Version 2.0 · TypeScript monorepo · Next.js 14 · Expo · Supabase/PostgreSQL

---

## 1. Quick start

```bash
# Node >= 20, pnpm 9
corepack enable
pnpm install
pnpm dev                 # web on http://localhost:3000, Expo dev server
```

The web app opens in **demo mode** with zero credentials: deterministic sample data, clearly badged `DEMO DATA`, never mixed with real records.

**Demo login:** `demo@lejurnal.trading` / `changeme`

```bash
pnpm test          # all unit + integration tests
pnpm typecheck     # strict TypeScript across the monorepo
pnpm build         # production build of every package and app
```

Run a single workspace:

```bash
pnpm --filter @tradelog/web dev
pnpm --filter @tradelog/web test
pnpm --filter le-jurnal-trading start   # Expo
```

> On Windows PowerShell, `pnpm.ps1` may be blocked by execution policy. Use `pnpm.cmd`.

---

## 2. What is implemented

| Area | Demo mode | Live mode (Supabase) |
| --- | --- | --- |
| Auth, session persistence, password reset | Local demo user | Supabase Auth |
| 16-section collapsible navigation, mobile drawer | Yes | Yes |
| Dashboard: 12 KPIs, equity, daily/monthly/cumulative P&L, session radar, calendar, discipline score | Yes | Yes |
| Trading journal: full field set, screenshots, CRUD, duplicate, search, filter, export | Yes | Yes |
| Trade history / performance / calendar / reports | Yes | Yes |
| AI Trading Coach (real data only, sample sizes, no guaranteed-profit claims) | Deterministic local analyst | Same + optional server-side LLM |
| Risk calculators, personal rules, breach warnings | Yes | Yes |
| XLSX/CSV import with mapping, validation, duplicate detection, PDF/Excel/CSV export | Yes | Yes |
| Screenshot gallery with four TradingView chart categories | Yes | Yes |
| MT4 / MT5 Expert Advisors (auto push, idempotency, dry-run, retry) | Source + mock API | Real terminal + API |
| Integration API: connections, jobs, logs, staged review, manual import, retry | Disabled (no fake sync) | Fully enabled |
| TradingView webhook, secret validation, dedupe, background queue, alert history, test webhook | Config shown only | Fully enabled |
| Signal ↔ actual trade matching with ambiguity guard and manual confirmation | Disabled | Fully enabled |

**Every financial number in both apps comes from `@tradelog/trading-engine` and `@tradelog/analytics`.** There is no duplicated P&L math in the UI.

---

## 3. Repository layout

```
apps/
  web/                     Next.js 14 app — 16 sections, Integration API route handlers
  mobile/                  Expo / React Native Android app (rebranded, dark emerald)
packages/
  shared-types/            Domain contracts shared by every app and package
  trading-engine/          Decimal-safe P&L, risk, drawdown, position sizing (source of truth)
  analytics/               Filtering, series, strategy stats, risk monitor, demo data
  validation/              Zod schemas for trades, auth, imports, risk, AI, integrations
  ui/                      Formatters (money, percent, dates, P&L colors)
supabase/
  migrations/              Core schema + RLS (0001-0004), integration schema (0005), TradingView fields (0006)
  functions/ai-analyst/    Optional server-side LLM Edge Function
integrations/metatrader/
  LE_JURNAL_MT4_SYNC.mq4   MT4 Expert Advisor
  LE_JURNAL_MT5_SYNC.mq5   MT5 Expert Advisor
  mock-api/                Dependency-free mock API for safe terminal testing
docs/                      Architecture, database, calculations, deployment, API, EA installation, acceptance
Dockerfile, docker-compose.yml, nginx.conf
```

---

## 4. Siapa pun bisa memakai website (Mode Tamu)

Halaman `/login` menyediakan tombol **Lanjut sebagai Tamu — tanpa akun**. Mode ini:
- memakai data contoh lokal di browser (localStorage),
- tidak mengirim data ke Supabase,
- tetap bisa menjelajahi semua halaman, menambah trade lokal, dan melihat analitik.

Untuk akun sungguhan, daftar/login seperti biasa. Data tiap user tetap diisolasi oleh RLS.

## 4b. Mengakses dari perangkat lain (HP/tablet)

Dev server sudah mendengar di `0.0.0.0`. Jika tetap tidak bisa:

1. Pastikan perangkat **terhubung Wi-Fi yang sama** dengan komputer (bukan kuota seluler).
2. Cek IP komputer: `ipconfig` → Wi-Fi IPv4. Di mesin ini: `192.168.1.35`.
3. Di browser perangkat lain, buka **`http://192.168.1.35:3000`** — jangan `localhost`.
4. Jika timeout, buka **PowerShell sebagai Administrator** di komputer:
   ```powershell
   New-NetFirewallRule -DisplayName "LE JURNAL TRADING 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Any
   ```
5. Restart dev server setelah mengubah script atau firewall.

## 5. Memasang sebagai aplikasi

**PWA (web):** buka di Chrome/Edge → menu ⋮ → **Install app**. Manifest ada di `apps/web/public/manifest.webmanifest` dengan ikon bintang perak.

**Android (Expo/EAS):**
```bash
cd apps/mobile
eas login
eas build --platform android --profile preview   # APK untuk dicoba
eas build --platform android --profile production # AAB untuk Play Store
```
Konfigurasi build ada di `apps/mobile/eas.json`. Membutuhkan akun EAS; Android SDK tidak diperlukan jika memakai EAS build.

## 6. MetaTrader integration in 60 seconds

1. Copy `integrations/metatrader/LE_JURNAL_MT4_SYNC.mq4` to `MQL4/Experts` (or the `.mq5` to `MQL5/Experts`) and compile in MetaEditor.
2. In MetaTrader: **Tools → Options → Expert Advisors → Allow WebRequest**, add your HTTPS domain (`https://your-domain.example`). Never use plain HTTP outside localhost.
3. Attach the EA to a chart with Algo Trading enabled. Set `ApiBaseUrl`, `ApiKey`, `SyncIntervalSeconds`, `HistoryDays`.
4. Start with `DryRun = true` on a demo account and inspect the Experts log.
5. Open **MT4 Integration** or **MT5 Integration** in the web app to review staged trades, select a date range, preview and import.

Full guide: [docs/MT_INSTALLATION.md](docs/MT_INSTALLATION.md) · API reference: [docs/INTEGRATION_API.md](docs/INTEGRATION_API.md)

**WebRequest does not work in the Strategy Tester.** Test with a demo terminal against the bundled mock API:

```bash
node integrations/metatrader/mock-api/server.cjs
# POST http://localhost:4099/api/integrations/mt/sync
# first post -> 200, same payload again -> 409 (duplicate rejected)
```

---

## 7. TradingView integration

- **Webhook:** `POST /api/integrations/tradingview/webhook`. Validates `x-webhook-secret` with a timing-safe comparison, validates the payload with Zod, deduplicates by `event_id`, commits a queue job and **returns 200 immediately** — analysis never blocks TradingView.
- **Alerts are signals, never broker trades.** They are stored in `trading_alerts` and `webhook_events`; the `trades` table is only written by explicit user actions.
- **Manual journal:** `/integrations/tradingview/journal` — symbol, side, timeframe, prices, volume, strategy, analysis, reasons, chart URL, four screenshot categories, Save as Draft / Save Trade, alert linkage.
- **Matching:** `/integrations/matching` ranks candidates by symbol, side, time proximity, timeframe and price difference. Ambiguous cases are **never** auto-matched and require manual confirmation.

---

## 8. Architecture notes (transparent deviations)

The brief proposed NestJS + Prisma + Redis/BullMQ + Python FastAPI. This repository already contained a **working, tested** Next.js + Supabase/Postgres + RLS foundation with verified financial math and full auth. Replacing it wholesale would have destroyed working code and violated the "do not delete user work" instruction.

What was done instead:

- The Integration API is implemented as Next.js Route Handlers with the same REST contract as the requested NestJS controllers. Auth is verified from the Supabase JWT on every route.
- A DB-backed job queue (`integration_sync_jobs`) with status/attempts/retry replaces BullMQ for self-hosting; the table shape makes a Redis swap straightforward.
- The TypeScript statistical engine replaces a separate Python service; the optional LLM call is server-side only.
- Everything else from the brief — both EAs, webhook, manual journals, matching engine, Excel import, AI, risk, Android, Docker, HTTPS, tests — is implemented for real.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full rationale and data flow.

---

## 9. Verification

```bash
pnpm test        # 89 tests: engine 22, analytics 8, validation 7, web 49, mobile 3
pnpm typecheck   # 12 tasks across 7 packages
pnpm build       # production build
```

Acceptance results, including items that require external hardware/credentials, are recorded honestly in [docs/ACCEPTANCE_RESULTS.md](docs/ACCEPTANCE_RESULTS.md).

---

## 10. Security

- Supabase Auth + RLS with `user_id = auth.uid()` on every user table.
- API secrets and the TradingView webhook secret are **server-only** and stored hashed.
- Rate limiting at the reverse proxy; request validation with Zod on every endpoint.
- Audit and sync logs; encrypted transport via HTTPS/Nginx.
- No broker passwords are ever stored, logged or included in webhook payloads.
- The browser only ever sees the Supabase anon key and a short-lived user JWT.

---

*LE JURNAL TRADING — Trade Smart. Track Everything. Improve Consistently.*
