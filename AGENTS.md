# AGENTS.md — LE JURNAL TRADING

Engineering rules adopted from the ECC repository (`vendor/ECC`, affaan-m/ECC v2.2.3), which is an agent-harness plugin rather than an app runtime dependency. Its full agent/skill catalogue remains in `vendor/ECC` for reference.

Additional references live in `vendor/`: `hallmark` + `taste-skill` + `web-interface-guidelines` for UI craft and accessibility, `SkillSpector` + `trailofbits-skills` + OWASP for security, `ponytail` for change scope, `caveman` for agent-harness ideas. See `docs/VENDOR_REPOS.md`.

## Core rules

1. **Plan before execute** — break non-trivial work into phases.
2. **Test-driven** — add or update tests with behaviour changes; never claim a pass that was not executed.
3. **Security-first** — validate every external input (webhook payloads, EA JSON, imports); never log secrets; keep service-role keys server-only.
4. **Immutability** — return new objects; do not mutate shared state.
5. **No fake functionality** — no placeholder buttons, no invented statistics, no "integration active" claims without a test.

## Project-specific rules

- All financial numbers come from `@tradelog/trading-engine` / `@tradelog/analytics`; UI must not re-implement P&L math.
- TradingView alerts are signals, never broker trades.
- MT4/MT5 records use stable `external_id` + idempotency key; conflicts are skipped and logged.
- User data is isolated with Supabase RLS (`user_id = auth.uid()`).
- Visual authority: root `DESIGN.md` (adapted from VoltAgent/awesome-design-md) plus the brand palette in `apps/web/src/app/globals.css`.
- Procedural 3D work follows the code-only spirit of `vendor/img2threejs`; every visual claim needs a real render check, never an assumption.

## Verification before reporting done

```bash
pnpm typecheck
pnpm test
pnpm --filter @tradelog/web build
```

Report PASS / BLOCKED honestly, including external prerequisites (broker demo account, Android SDK, LLM key).
