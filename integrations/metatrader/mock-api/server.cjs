#!/usr/bin/env node
/**
 * LE JURNAL TRADING - local mock for POST /api/integrations/mt/sync
 *
 * Dependency-free Node.js (CommonJS). Intended ONLY for safe demo-terminal
 * testing: MetaTrader WebRequest does not work in the Strategy Tester and should
 * never be pointed at production with real credentials from this mock.
 *
 *   node integrations/metatrader/mock-api/server.cjs
 *   PORT=5000 node integrations/metatrader/mock-api/server.cjs
 *
 * Endpoints:
 *   POST /api/integrations/mt/sync   -> 200 first time, 409 for duplicate external ids
 *   GET  /health                     -> service health + counters
 */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Number.parseInt(process.env.PORT || '4099', 10);
const HOST = process.env.HOST || '0.0.0.0';
const ENDPOINT = '/api/integrations/mt/sync';
const LOG_FILE = path.join(__dirname, 'received.jsonl');
const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MB - generous for batched MT payloads

const startedAt = Date.now();
const seenExternalIds = new Set();
const seenIdempotencyKeys = new Set();
let requestCount = 0;
let acceptedCount = 0;
let duplicateCount = 0;

const logStream = fs.createWriteStream(LOG_FILE, { flags: 'a' });
logStream.on('error', (err) => {
  console.error('[mock-api] Cannot write', LOG_FILE, '-', err.message);
});

function send(res, status, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('payload too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function redactedHeaders(req) {
  const h = { ...req.headers };
  if (h['x-api-key']) h['x-api-key'] = '<redacted>';
  return h;
}

function validateHeaders(req) {
  const ct = req.headers['content-type'] || '';
  if (!ct.toLowerCase().startsWith('application/json')) {
    return { status: 415, error: 'invalid content type', detail: 'Expected Content-Type: application/json' };
  }
  const required = ['x-api-key', 'x-idempotency-key', 'x-platform', 'x-account-id'];
  for (const name of required) {
    if (!req.headers[name]) {
      return { status: 400, error: 'missing header', detail: `Required header ${name} is missing` };
    }
  }
  return null;
}

function validateBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { status: 400, error: 'invalid payload', detail: 'Body must be a JSON object' };
  }
  if (body.platform !== 'MT4' && body.platform !== 'MT5') {
    return { status: 400, error: 'invalid payload', detail: 'platform must be "MT4" or "MT5"' };
  }
  if (!body.account || typeof body.account !== 'object' || Array.isArray(body.account)) {
    return { status: 400, error: 'invalid payload', detail: 'account must be an object' };
  }
  if (!Array.isArray(body.trades)) {
    return { status: 400, error: 'invalid payload', detail: 'trades must be an array' };
  }
  for (let i = 0; i < body.trades.length; i += 1) {
    const t = body.trades[i];
    if (!t || typeof t !== 'object') {
      return { status: 400, error: 'invalid payload', detail: `trades[${i}] must be an object` };
    }
    if (typeof t.external_id !== 'string' || t.external_id.length === 0) {
      return { status: 400, error: 'invalid payload', detail: `trades[${i}].external_id is required` };
    }
    if (typeof t.record_type !== 'string') {
      return { status: 400, error: 'invalid payload', detail: `trades[${i}].record_type is required` };
    }
  }
  return null;
}

function short(value, max = 34) {
  const s = String(value == null ? '-' : value);
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function printRecordSummary(record, platform) {
  const money = Number(record.profit || 0);
  const size = record.volume != null ? Number(record.volume) : Number(record.lots || 0);
  const sizeLabel = record.volume != null ? 'volume' : 'lots';
  console.log('  ┌─ ' + record.external_id);
  console.log('  │  type      : ' + record.record_type + ' / ' + (record.status || 'n/a'));
  console.log('  │  instrument: ' + short(record.symbol || '') + '  side: ' + short(record.type || ''));
  console.log('  │  size      : ' + sizeLabel + '=' + size);
  if (record.entry_price != null) {
    console.log('  │  entry     : ' + record.entry_price + ' @ ' + new Date(Number(record.entry_time) * 1000).toISOString());
  } else if (record.open_price != null) {
    console.log('  │  open      : ' + record.open_price);
  }
  if (record.exit_price != null) {
    console.log('  │  exit      : ' + record.exit_price + ' @ ' + new Date(Number(record.exit_time) * 1000).toISOString());
  }
  console.log('  │  P&L       : ' + money.toFixed(2) + (record.count_as_trade === false ? '  (NOT counted as trade)' : ''));
  if (platform === 'MT5' && record.position_id) {
    console.log('  │  position  : ' + record.position_id);
  }
  console.log('  └─');
}

async function handleSync(req, res) {
  requestCount += 1;
  const headerError = validateHeaders(req);
  if (headerError) return send(res, headerError.status, { ok: false, ...headerError });

  const raw = await readBody(req);
  let body;
  try {
    body = JSON.parse(raw);
  } catch (err) {
    return send(res, 400, { ok: false, error: 'invalid JSON', detail: err.message });
  }

  const bodyError = validateBody(body);
  if (bodyError) return send(res, bodyError.status, { ok: false, ...bodyError });

  logStream.write(JSON.stringify({
    received_at: new Date().toISOString(),
    headers: redactedHeaders(req),
    body,
  }) + '\n');

  const idempotencyKey = req.headers['x-idempotency-key'];
  const duplicates = body.trades.filter((t) => seenExternalIds.has(t.external_id));

  if (duplicates.length > 0) {
    duplicateCount += 1;
    console.log(`[mock-api] 409 CONFLICT - ${duplicates.length} duplicate external id(s) in batch:`);
    for (const t of duplicates) console.log('           - ' + t.external_id);
    return send(res, 409, {
      ok: false,
      error: 'duplicate',
      message: 'Already applied. The EA should mark these records as synced and stop resending.',
      external_ids: duplicates.map((t) => t.external_id),
    });
  }

  // All records in the batch are new - accept them atomically.
  for (const t of body.trades) seenExternalIds.add(t.external_id);
  seenIdempotencyKeys.add(idempotencyKey);
  acceptedCount += 1;

  console.log('\n[mock-api] 200 OK - batch #' + acceptedCount);
  console.log('           platform  : ' + body.platform);
  console.log('           account   : ' + (body.account.label || '-') +
              ' #' + (body.account.number ?? '-') + ' (' + (body.account.currency || '-') + ')');
  console.log('           balance   : ' + (body.account.balance ?? '-') +
              '   equity: ' + (body.account.equity ?? '-'));
  console.log('           records   : ' + body.trades.length);
  console.log('           idem key  : ' + idempotencyKey);
  if (body.heartbeat && body.heartbeat.external_id) {
    console.log('           heartbeat : ' + body.heartbeat.external_id);
  }
  for (const t of body.trades) printRecordSummary(t, body.platform);

  return send(res, 200, {
    ok: true,
    accepted: body.trades.length,
    external_ids: body.trades.map((t) => t.external_id),
    seen_total: seenExternalIds.size,
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  if (req.method === 'GET' && url.pathname === '/health') {
    return send(res, 200, {
      ok: true,
      service: 'le-jurnal-trading-mt-mock',
      uptime_seconds: Math.round((Date.now() - startedAt) / 1000),
      requests: requestCount,
      accepted_batches: acceptedCount,
      duplicate_batches: duplicateCount,
      seen_external_ids: seenExternalIds.size,
      seen_idempotency_keys: seenIdempotencyKeys.size,
    });
  }

  if (req.method === 'POST' && url.pathname === ENDPOINT) {
    try {
      return await handleSync(req, res);
    } catch (err) {
      console.error('[mock-api] Unhandled error:', err);
      return send(res, err.status || 500, { ok: false, error: 'internal error', detail: err.message });
    }
  }

  return send(res, 404, { ok: false, error: 'not found', hint: `POST ${ENDPOINT} or GET /health` });
});

server.listen(PORT, HOST, () => {
  console.log('[mock-api] LE JURNAL TRADING mock listening on http://localhost:' + PORT);
  console.log('[mock-api] POST ' + ENDPOINT);
  console.log('[mock-api] GET  /health');
  console.log('[mock-api] Received payloads -> ' + LOG_FILE);
  console.log('[mock-api] Local test only. No TLS, no persistence, no real auth.');
});

function shutdown() {
  server.close(() => {
    logStream.end(() => process.exit(0));
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
