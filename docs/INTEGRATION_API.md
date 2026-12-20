# LE JURNAL TRADING — Integration API

Backend: Next.js 14 App Router route handlers under `/api/integrations`.
Storage: Supabase/Postgres (`supabase/migrations/0005_integration_schema.sql`).
All handlers run on `nodejs` with `dynamic = 'force-dynamic'`.

> **TradingView alerts are signals, never broker trades.** An alert is stored in
> `trading_alerts`, a `webhook_events` row and an analysis job. The webhook
> handler never inserts into `trades`. A journal trade is created only by an EA
> push (realized broker records) or by an explicit user action (manual journal /
> confirmed match).

---

## 1. Authentication and error shape

All endpoints except `POST /tradingview/webhook` require:

```
Authorization: Bearer <supabase-access-token>
```

The JWT is verified independently with `getSupabaseClient().auth.getUser(token)`.
The user id always comes from the verified token — never from the request body.
Every query uses a client with the token attached so RLS (`user_id = auth.uid()`)
applies. Missing/invalid token → `401 UNAUTHORIZED`. Supabase not configured →
`503 SERVICE_UNAVAILABLE`.

Every error is JSON:

```json
{ "error": "Human readable message", "code": "ERROR_CODE", "details": { "fieldErrors": {} } }
```

Common codes: `UNAUTHORIZED` (401), `MISSING_API_KEY` / `INVALID_API_KEY` /
`CONNECTION_INACTIVE` (401/403), `CONNECTION_REQUIRED`, `CONNECTION_NOT_FOUND`,
`ACCOUNT_NOT_FOUND`, `ALERT_NOT_FOUND`, `TRADE_NOT_FOUND`, `JOB_NOT_FOUND` (400/403/404),
`INVALID_JSON`, `VALIDATION_ERROR`, `PLATFORM_MISMATCH` (422), `INVALID_WEBHOOK_SECRET` (401),
`RETRY_EXHAUSTED` (409), `INTERNAL_ERROR` (500).

Secrets are never returned: connections expose only `hasApiKey` /
`hasWebhookSecret` booleans, never the hash, salt or webhook secret.

---

## 2. MT4 / MT5 connections

### `GET /api/integrations/mt/connections`
Auth required. → `{ "connections": IntegrationConnectionView[] }`

### `POST /api/integrations/mt/connections`
```json
{
  "platform": "MT4",
  "accountId": "<uuid of an existing trading_accounts row>",
  "connectionName": "MT4 Main",
  "apiKey": "at-least-16-random-characters",
  "config": { "accountLogin": "123456", "importOpenPositions": false }
}
```
The API key is hashed with SHA-256 using a per-record random salt
(`config.apiKeySalt`). Only the hash is persisted. → `201 { "connection": … }`

### `PATCH /api/integrations/mt/connections`
```json
{ "connectionId": "<uuid>", "status": "active", "config": { "importOpenPositions": true } }
```
Optional `apiKey` is re-hashed; optional `lastSyncAt`, `lastError`.
→ `{ "connection": … }` or `404 CONNECTION_NOT_FOUND`.

---

## 3. MT4 / MT5 sync push

### `POST /api/integrations/mt/sync`
Headers: `Authorization`, `X-Api-Key` (required), `X-Connection-Id` (optional),
`X-Idempotency-Key` (optional, EA-generated batch key).

The body accepts **both** payload dialects.

EA dialect (hand-written MQL JSON — numbers unquoted, timestamps are Unix
seconds, strings ASCII with `\uXXXX` escapes):

```json
{
  "platform": "MT4",
  "account": { "platform": "MT4", "label": "Main", "number": 123456,
               "balance": 10000, "equity": 10120, "currency": "USD",
               "server": "Broker-Demo", "broker": "Broker", "leverage": 100 },
  "trades": [{
    "external_id": "MT4_123456_789", "record_type": "trade", "status": "closed",
    "ticket": 789, "symbol": "XAUUSDm", "type": "buy", "lots": 0.1,
    "open_time": 1768471200, "close_time": 1768474800,
    "open_price": 2000, "close_price": 2010, "stop_loss": 1990,
    "take_profit": 2030, "swap": -0.4, "commission": -1.5,
    "profit": 100, "magic": 0, "comment": "EA"
  }],
  "heartbeat": null
}
```

Brief/ISO dialect (also accepted, aliases normalized to the same shape):

```json
{
  "platform": "MT5",
  "account": { "login": "123456", "currency": "USD" },
  "trades": [{
    "ticket": 99887, "symbol": "XAUUSD.pro", "type": 0, "volume": 0.1,
    "entry_price": 2000, "exit_price": 2010, "profit": 100,
    "commission": 1.5, "swap": -0.4,
    "entry_at": "2026-01-15T10:00:00Z", "exit_at": "2026-01-15T11:00:00Z"
  }]
}
```

Optional body flags: `preview: true`, `auto_import: false`, `connection_id`.

Normalization rules:
- `entry_price` ← `entry_price | open_price | price_open | open | price`.
- `exit_price` ← `exit_price | close_price | price_close | close` — **ignored
  when `status` is `open`/`pending` or `close_time` is `0`** (MT4 sends the
  live price there for open orders).
- Times: `entry_time | open_time | setup_time | entry_at | time_open`;
  `exit_time | close_time | exit_at | time_close`. Unix seconds and ms are
  coerced to ISO-8601; `0` means "no exit".
- `type` may be a number (MT4 0–5 / MT5 deals 0–1) or text (`buy`, `sell_limit`, …).
- `external_id` (e.g. `MT4_123456_789`) is used verbatim as the stable external
  id; numeric tickets fall back to `PLATFORM:account:ticket`.
- `commission` is stored as a positive cost; `swap` keeps its sign.
- `netPnl = profit - commission - swap - fundingFee`, using Decimal.js via
  `@tradelog/trading-engine`.
- `count_as_trade: false` (MT5 **position** and **order** snapshots) and
  `record_type` other than `trade` **never** create a journal trade. They are
  staged/skipped only.

**Two flows**

1. **Automatic (default, `auto_import` omitted/true):** each realized closed
   record creates a `trades` row immediately; the `external_transactions` row is
   linked with `sync_status: "processed"`.
2. **Staged (`auto_import: false`):** no `trades` row is created. Every record is
   upserted into `external_transactions` with its `normalized_payload` and
   `sync_status: "pending"`. The UI lists it, the user selects ids, then calls
   `/mt/staged/import`.

`preview: true` performs no writes and reports what would happen.

Response (200):

```json
{
  "received": 1, "imported": 1, "staged": 0, "skipped": 0,
  "failed": 0, "duplicates": 0, "errors": [], "job_id": "<uuid>"
}
```
Preview adds `preview: true` and `outcomes: [{ normalized, idempotencyKey,
externalId, wouldImport, reason }]`.

Every record is gated by the unique key `(user_id, platform, account_id,
external_id)` and `(user_id, idempotency_key)`. A 409/23505 conflict is treated
as success: the row is already present and the mutable fields are re-applied.
Replaying a batch therefore never creates duplicate trades, and a failed job can
be retried safely.

---

## 4. MT preview list and manual sync

### `GET /api/integrations/mt/staged`
Query: `from`, `to` (ISO datetimes), `status` = `pending|imported|failed|all`
(default `pending`), `platform` = `MT4|MT5`, `limit` (≤200 by default).

Exact response shape:

```json
{
  "rows": [{
    "id": "<uuid>",
    "externalId": "MT4_123456_789",
    "platform": "MT4",
    "recordType": "trade",
    "syncStatus": "pending",
    "tradeId": null,
    "normalizedPayload": {
      "instrument": "XAUUSD", "side": "buy", "entryPrice": 2000,
      "exitPrice": 2010, "lotSize": 0.1, "netPnl": 98.9,
      "entryAt": "2026-01-15T10:00:00.000Z", "exitAt": "2026-01-15T11:00:00.000Z",
      "status": "closed", "countAsTrade": true
    },
    "lastError": null,
    "firstSeenAt": "2026-01-15T10:00:00.000Z",
    "lastSeenAt": "2026-01-15T11:00:00.000Z",
    "external_id": "MT4_123456_789",
    "record_type": "trade",
    "sync_status": "pending",
    "normalized_payload": { "instrument": "XAUUSD", "side": "buy" },
    "last_seen_at": "2026-01-15T11:00:00.000Z"
  }],
  "summary": {
    "pending": 3, "imported": 5, "processed": 12,
    "failed": 1, "skipped": 4, "total": 25
  }
}
```

### `POST /api/integrations/mt/staged/import`
Body: `{ "ids": ["<uuid>", …] }` (1–200 ids). Imports only those rows, using
the shared `buildTradeRowFromNormalized()` mapper. Already-imported rows are a
no-op (`skipped`).

```json
{ "requested": 2, "imported": 1, "skipped": 1, "failed": 0, "errors": [] }
```

### `GET /api/integrations/mt/jobs`
→ `{ "jobs": CreatedJob[], "logs": SyncLogEntry[] }`

### `POST /api/integrations/mt/jobs`
Body `{ "action": "retry", "jobId": "<uuid>" }` → `{ "job": CreatedJob }`.
Returns `409 RETRY_EXHAUSTED` when `attempts >= max_attempts`.

### `GET /api/integrations/mt/summary`
Exact response shape (all zeros when there is no data):

```json
{
  "connections": {
    "total": 1,
    "by_platform": { "MT4": 1, "MT5": 0 },
    "by_status": { "active": 1, "inactive": 0, "error": 0 }
  },
  "last_sync_at": "2026-01-15T11:00:00.000Z",
  "imported_trades": 12,
  "staged_pending": 3,
  "failed_jobs": 0,
  "recent_logs": [{
    "id": "<uuid>", "level": "info", "message": "mt_sync completed",
    "context": { "imported": 1 }, "connectionId": "<uuid>",
    "jobId": "<uuid>", "createdAt": "2026-01-15T11:00:00.000Z"
  }],
  "logs": []
}
```
`logs` is an alias of `recent_logs` for older UI clients.

---

## 5. TradingView

### `POST /api/integrations/tradingview/webhook`
Headers: `Content-Type: application/json`, `x-webhook-secret: <secret>`,
`x-connection-id: <uuid>` (or `connection_id` in the body / query string).
The secret is compared with `crypto.timingSafeEqual` against
`TRADINGVIEW_WEBHOOK_SECRET`; if the connection stores `config.webhookSecretHash`
it is verified too.

Payload:
```json
{
  "event_id": "tv-1768471200-XAUUSD",
  "symbol": "XAUUSD", "action": "BUY", "price": 2010.5,
  "timeframe": "H1", "strategy": "Breakout",
  "timestamp": "2026-01-15T10:00:00Z",
  "chart_url": "https://www.tradingview.com/chart/…"
}
```
Extra fields are tolerated and preserved in `alert_payload`. Dedupe is by
`(user_id, event_id)` plus `(source, event_id)` for `webhook_events`.

Response (200, immediately — no analysis in the request):
```json
{ "status": "accepted", "event_id": "tv-1768471200-XAUUSD", "deduped": false }
```

### `GET /api/integrations/tradingview/alerts`
Query `alert_id`, `status`, `limit` → `{ "alerts": Row[], "history": Row[] }`

### `PATCH /api/integrations/tradingview/alerts`
Link: `{ "alert_id": "…", "action": "link", "trade_id": "…" }` →
`{ "match": MatchResult, "alert": Row }`.
Ignore: `{ "alert_id": "…", "action": "ignore" }` → `{ "alert": Row }`.

### `POST /api/integrations/tradingview/test`
Auth required; accepts a partial alert and fills synthetic defaults, then uses
the exact same validation + storage path as the live webhook.
→ `{ "status": "accepted", "event_id": "TEST_…", "deduped": false,
"alert_id": "…", "job_id": "…" }`

---

## 6. Signal ↔ trade matching

### `GET /api/integrations/matches`
Optional query `auto_match_threshold`, `ambiguity_margin`, `max_candidates`.
→ `{ "suggestions": MatchSuggestion[] }` where each suggestion contains
`status` (`matched`|`unmatched`), `ambiguous`, `selectedTradeId`, ranked
`candidates` with `score` (0–1), `reasons`, `priceDifference` and
`executionDelaySeconds`.

Weights: symbol 0.40, side 0.25, entry-time proximity 0.20, price 0.07,
timeframe 0.05, account 0.03 (disabled by default; active weights are
renormalized). **Ambiguity guard:** if two candidates are within
`AMBIGUITY_MARGIN` (default 0.08) of the best score, or more than
`maxCandidates` (default 5) are plausible, `ambiguous: true` and no automatic
selection is made. `status: "matched"` requires a single winner at or above
`AUTO_MATCH_THRESHOLD` (default 0.85).

### `POST /api/integrations/matches`
Body `{ "alert_id": "<uuid>", "trade_id": "<uuid>" }` → `{ "match": MatchResult }`
with `status: "manually_linked"` and reasons including price difference and
execution delay.

---

## 7. Setup: secrets, webhook and mock API

Required server-only env (add to `.env.local`; `.env.example` should be updated
by the repository owner — see final report):

```
SUPABASE_SERVICE_ROLE_KEY=…        # webhook pre-user insert only
TRADINGVIEW_WEBHOOK_SECRET=…       # long random value, >= 32 chars
```
Rotate the API key via `PATCH /mt/connections` with a new `apiKey`; the old
hash is replaced and no plaintext is retained. Configure the EA's `InpApiKey`
with the same value and allow-list the endpoint in "Tools → Options → Expert
Advisors → WebRequest".

TradingView: create a connection (`platform: "TRADINGVIEW"`), then set the
alert webhook URL to
`https://<host>/api/integrations/tradingview/webhook?connection_id=<uuid>` and
the secret header to `x-webhook-secret: <TRADINGVIEW_WEBHOOK_SECRET>`.

Mock API for local development (logs payloads to `received.jsonl`, responds 200
on first sight of an external id and 409 on duplicates):

```bash
cd integrations/metatrader/mock-api
node server.cjs
# health check: curl http://127.0.0.1:8787/health
```
Point `InpBaseUrl` in the EAs at `http://127.0.0.1:8787` to exercise the
hand-written JSON contract before pointing them at the real integration API.

## 8. Idempotency summary

| Write | Guard |
| --- | --- |
| Connection | `unique (user_id, platform, account_id)` |
| Job | `unique (user_id, idempotency_key)`, upsert ignoreDuplicates |
| External transaction | `unique (user_id, platform, account_id, external_id)` and `unique (user_id, idempotency_key)` |
| Alert | `unique (user_id, event_id)` |
| Webhook event | `unique (source, event_id)` |
| Match | `unique (user_id, alert_id, trade_id)` |

PostgREST has no multi-row transactions: single-row upserts are individually
idempotent and the job row records the overall outcome. 409/23505 conflicts are
treated as success (already present) so retries never duplicate trades.
