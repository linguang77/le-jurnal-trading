# Deployment

## Web (Vercel or any Node host)

1. Create a Supabase project. Run `supabase db push` (or paste migrations) and `seed.sql`.
2. Set environment variables in the host (copy `.env.example`):
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_DATA_MODE=supabase`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only, used by the webhook path)
   - `TRADINGVIEW_WEBHOOK_SECRET` (server-only; never a `NEXT_PUBLIC_*` variable)
   - `AI_API_KEY`, `AI_MODEL`, `AI_BASE_URL` (server-only; optional)
3. `pnpm install && pnpm --filter @tradelog/web build`
4. Deploy `apps/web` with `next start` (or import the repo into Vercel with root `apps/web`).

1b. Apply **all** migrations, including integrations: `supabase/migrations/0005_integration_schema.sql` (connections, jobs, logs, external transactions, alerts, webhook events, matches) and `0006_tradingview_trade_fields.sql` (chart URL, four screenshot categories, source, alert link). Verify RLS with two test users.

The anon key is public by design. **Never** expose `SUPABASE_SERVICE_ROLE_KEY`, `AI_API_KEY` or `TRADINGVIEW_WEBHOOK_SECRET` to the browser.

## Docker + HTTPS

```bash
cp .env.example .env.production   # fill real values
docker compose up -d --build
# Issue a certificate, then point nginx.conf at your domain and reload:
docker compose exec nginx nginx -s reload
```

`nginx.conf` terminates TLS, adds security headers, allows 12 MB uploads for chart screenshots and rate-limits the webhook / MT sync endpoints.

## MetaTrader EAs

See `docs/MT_INSTALLATION.md`. Add your HTTPS domain to MetaTrader's Allow WebRequest list, compile the EA in MetaEditor, attach it to a demo chart, then verify in **MT4 Integration** / **MT5 Integration** that staged transactions appear before importing them.

## Supabase Edge Function

```bash
supabase secrets set AI_API_KEY=... AI_MODEL=gpt-4o-mini
supabase functions deploy ai-analyst --no-verify-jwt   # JWT is verified inside the function
```

The optional Edge Function is an alternative to the Next.js `/api/ai/analyze` route. Both authenticate the caller, read only their own records and validate structured output.

## Android (Expo)

```bash
cd apps/mobile
# apps/mobile/.env
EXPO_PUBLIC_SUPABASE_URL=...
EXPO_PUBLIC_SUPABASE_ANON_KEY=...
EXPO_PUBLIC_DATA_MODE=supabase
EXPO_PUBLIC_API_BASE_URL=https://your-web-domain

eas build --platform android --profile production
```

For local device testing use `pnpm --filter @tradelog/mobile android` after starting the dev server. The APK/AAB build requires Android SDK or EAS credentials, which are environment-specific and not committed.

## Testing before deploy

```bash
pnpm test
pnpm typecheck
pnpm build
pnpm --filter @tradelog/web test:e2e   # after `pnpm exec playwright install chromium`
```
