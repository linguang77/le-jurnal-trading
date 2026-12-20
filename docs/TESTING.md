# Testing

## Commands

```bash
pnpm test                                   # all Vitest suites via Turborepo
pnpm typecheck                              # TypeScript for all workspaces
pnpm --filter @tradelog/trading-engine test  # financial engine only
pnpm --filter @tradelog/analytics test       # analytics only
pnpm --filter @tradelog/validation test      # Zod schemas only
pnpm --filter @tradelog/web test             # web unit tests (jsdom)
pnpm --filter @tradelog/mobile test          # mobile/shared logic tests
pnpm --filter @tradelog/web test:e2e         # Playwright, after `pnpm exec playwright install chromium`
```

## Coverage areas

| Layer | What is verified |
| --- | --- |
| Engine | Long/short symmetry; forex/gold/crypto contract sizes; conversion; costs; R-multiples; break-even; zero denominators; floating P&L; drawdown; streaks; open-trade exclusion; position sizing and lot-step rounding |
| Analytics | Demo determinism; date presets; daily/monthly grouping; calendar; strategy sample-size flags; risk snapshot; cancelled-trade exclusion |
| Validation | Closed-trade required fields; positive prices; password confirmation; date/time helpers; AI report schema; import header detection |
| Import | Number/date parsing (incl. Excel serial dates), column mapping, valid/invalid/duplicate row detection |
| Web E2E | Protected route redirect, dashboard rendering, trade creation, import screen, AI report generation, CSV/Excel downloads |

## Known environment limits

- Playwright requires a downloaded browser binary (`pnpm exec playwright install chromium`) and a running dev server; the config starts one automatically.
- Expo native builds require an Android SDK or EAS credentials; the mobile suite tests the shared calculation and validation contracts that the app uses.
- Supabase integration tests need real credentials and a project with migrations applied. The repository interface is implemented, but live integration cannot run without those secrets.
