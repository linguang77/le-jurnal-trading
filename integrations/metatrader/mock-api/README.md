# Mock Integration API (local only)

A dependency-free Node.js server that imitates `POST /api/integrations/mt/sync`
for **safe testing with a demo MetaTrader terminal**. It intentionally does not
store trades in a database; it only proves the request shape, headers and
duplicate (idempotency) behaviour.

> **WebRequest does not work in the MetaTrader Strategy Tester.** Use a real
> demo terminal (MT4 or MT5) connected to a demo account, and point the EA at
> this mock. Do not use a live account and never paste a production API key.

## Run

```bash
node integrations/metatrader/mock-api/server.cjs
# or on a different port:
PORT=5000 node integrations/metatrader/mock-api/server.cjs
```

Expected output:

```
[mock-api] LE JURNAL TRADING mock listening on http://localhost:4099
[mock-api] POST /api/integrations/mt/sync
[mock-api] GET  /health
```

Check it with:

```bash
curl http://localhost:4099/health
```

## Point both EAs at the mock

In the EA inputs before attaching to a chart:

| Input | Value |
| --- | --- |
| `InpApiBaseUrl` | `http://localhost:4099` (**no** trailing `/api/...`) |
| `InpApiKey` | any dummy string, e.g. `mock-demo-key` (never a real key) |
| `InpAccountLabel` | e.g. `MT4 Demo` / `MT5 Demo` |
| `InpDryRun` | `false` to actually send, `true` to only write a payload file |
| `InpMaxBatchSize` | `5` to see multiple batches |
| `InpLogLevel` | `3` for full debug |

Because this mock uses plain HTTP, MetaTrader must allow that URL in
**Tools > Options > Expert Advisors > Allow WebRequest for listed URL**:
add `http://localhost:4099` exactly. HTTP is acceptable **only on localhost for
testing**; production must use HTTPS.

Attach the EA to any chart, enable **Algo Trading**, then watch the
**Experts / Journal** tab. Each first-seen `external_id` is printed as a compact
summary. Resending the same record returns **409** with the duplicate ids — that
is the idempotency behaviour working.

## Verifying duplicates manually

Delete the EA state file to force a full resend (see below), or replay a captured
payload:

```bash
curl -X POST http://localhost:4099/api/integrations/mt/sync \
  -H 'Content-Type: application/json' \
  -H 'X-Api-Key: mock-demo-key' \
  -H 'X-Idempotency-Key: demo-key-1' \
  -H 'X-Platform: MT4' \
  -H 'X-Account-Id: 123456' \
  -d '{"platform":"MT4","account":{"number":123456,"currency":"USD"},"trades":[{"external_id":"MT4_123456_1","record_type":"trade","status":"closed","symbol":"EURUSD","type":"buy","profit":10}]}'
```

The first call returns `200`; the second identical call returns `409`.

## Files

- `received.jsonl` — every accepted/attempted payload with headers (API key
  redacted). It is **gitignored**: do not commit real trading data.
- The in-memory `seenExternalIds` set resets when the server restarts. Restarting
  the mock is a legitimate way to simulate a fresh backend while the EA state
  still prevents its own resends.

## Behaviour summary

- `200` — batch accepted (all external ids seen for the first time).
- `409` — one or more external ids already exist; nothing in that batch is stored.
- `400` — missing headers, invalid JSON or invalid payload shape.
- `415` — `Content-Type` is not `application/json`.
- `404` — wrong path or method.
- `GET /health` — counters, no secrets.

This mock is **not** the production Integration API. It does not validate API
keys, does not compute P&L, and does not apply the backend's normalization rules.
