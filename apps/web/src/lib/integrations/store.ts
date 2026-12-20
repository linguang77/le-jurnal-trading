/**
 * SERVER ONLY. Supabase persistence helpers for the integration API.
 * PostgREST has no multi-row transactions: each single-row upsert below is
 * idempotent on its UNIQUE key, and the job row records the overall outcome.
 * Never import this module from a client component.
 */

import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseClient } from '@/lib/supabase/client';
import { tradeFromRow } from '@/lib/data/mappers';
import type { MarketCategory } from '@tradelog/shared-types';
import { generateApiKeySalt, hashApiKey } from './auth';
import {
  buildExternalId,
  idempotencyKey,
  mtTradeToNormalized,
  normalizeSymbol,
  parseTimestamp,
} from './payload';
import type {
  AlertStatus,
  ClaimedJob,
  ConnectionStatus,
  CreateConnectionInput,
  CreatedJob,
  EnqueueJobInput,
  IntegrationConnectionView,
  MatchableAlert,
  MatchableTrade,
  MatchResult,
  MtSummary,
  MtSyncPayload,
  MtSyncSummary,
  NormalizedTrade,
  StagedImportResult,
  StagedTransactionView,
  StoreAlertResult,
  SyncLogEntry,
  TradingViewAlertPayload,
  UpdateConnectionInput,
} from './types';

type Row = Record<string, unknown>;

function resolveClient(client?: SupabaseClient): SupabaseClient {
  const db = client ?? getSupabaseClient();
  if (!db) throw new Error('Supabase is not configured');
  return db;
}

function isRecord(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(value: unknown): string | null {
  return value == null ? null : String(value);
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function json(value: unknown): Row {
  return isRecord(value) ? value : {};
}

function publicConfig(value: unknown): Record<string, unknown> {
  const config = { ...json(value) };
  // Hashes/salts are never returned to a client.
  delete config.apiKeySalt;
  delete config.webhookSecretHash;
  return config;
}

function toConnectionView(row: Row): IntegrationConnectionView {
  const config = publicConfig(row.config);
  return {
    id: String(row.id),
    userId: String(row.user_id),
    platform: row.platform as IntegrationConnectionView['platform'],
    accountId: String(row.account_id),
    connectionName: String(row.connection_name),
    status: row.status as ConnectionStatus,
    lastSyncAt: str(row.last_sync_at),
    lastError: str(row.last_error),
    config,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    hasApiKey: Boolean(row.api_key_hash),
    hasWebhookSecret: Boolean(json(row.config).webhookSecretHash),
  };
}

function toJobView(row: Row, deduped = false): CreatedJob {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    connectionId: str(row.connection_id),
    jobType: row.job_type as CreatedJob['jobType'],
    status: row.status as CreatedJob['status'],
    attempts: num(row.attempts),
    maxAttempts: num(row.max_attempts),
    idempotencyKey: String(row.idempotency_key),
    scheduledAt: String(row.scheduled_at),
    createdAt: String(row.created_at),
    deduped,
  };
}

/* ------------------------------------------------------------- connections */

export async function upsertConnection(
  userId: string,
  input: CreateConnectionInput,
  client?: SupabaseClient,
): Promise<IntegrationConnectionView> {
  const db = resolveClient(client);
  const salt = generateApiKeySalt();
  const config = { ...(input.config ?? {}), apiKeySalt: salt };
  const { data, error } = await db
    .from('integration_connections')
    .upsert(
      {
        user_id: userId,
        platform: input.platform,
        account_id: input.accountId,
        connection_name: input.connectionName,
        api_key_hash: hashApiKey(input.apiKey, salt),
        status: 'active',
        config,
      },
      { onConflict: 'user_id,platform,account_id' },
    )
    .select('*')
    .single();
  if (error) throw new Error(`Failed to save connection: ${error.message}`);
  if (!data) throw new Error('Failed to save connection: no row returned');
  return toConnectionView(data as Row);
}

export async function getConnections(
  userId: string,
  client?: SupabaseClient,
): Promise<IntegrationConnectionView[]> {
  const db = resolveClient(client);
  const { data, error } = await db
    .from('integration_connections')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(`Failed to load connections: ${error.message}`);
  return (data ?? []).map((row) => toConnectionView(row as Row));
}

export async function getConnectionById(
  userId: string,
  connectionId: string,
  client?: SupabaseClient,
): Promise<IntegrationConnectionView | null> {
  const db = resolveClient(client);
  const { data, error } = await db
    .from('integration_connections')
    .select('*')
    .eq('user_id', userId)
    .eq('id', connectionId)
    .maybeSingle();
  if (error) throw new Error(`Failed to load connection: ${error.message}`);
  return data ? toConnectionView(data as Row) : null;
}

export async function getConnectionsByPlatform(
  userId: string,
  platform: 'MT4' | 'MT5' | 'TRADINGVIEW',
  client?: SupabaseClient,
): Promise<IntegrationConnectionView[]> {
  const db = resolveClient(client);
  const { data, error } = await db
    .from('integration_connections')
    .select('*')
    .eq('user_id', userId)
    .eq('platform', platform);
  if (error) throw new Error(`Failed to load connections: ${error.message}`);
  return (data ?? []).map((row) => toConnectionView(row as Row));
}

/** Full private row, used only server-side for hash verification. */
export async function getPrivateConnection(
  userId: string,
  connectionId: string,
  client?: SupabaseClient,
): Promise<Row | null> {
  const db = resolveClient(client);
  const { data, error } = await db
    .from('integration_connections')
    .select('*')
    .eq('user_id', userId)
    .eq('id', connectionId)
    .maybeSingle();
  if (error) throw new Error(`Failed to load connection: ${error.message}`);
  return data ? (data as Row) : null;
}

export async function updateConnectionStatus(
  userId: string,
  connectionId: string,
  patch: UpdateConnectionInput,
  client?: SupabaseClient,
): Promise<IntegrationConnectionView | null> {
  const db = resolveClient(client);
  const existing = await getPrivateConnection(userId, connectionId, db);
  if (!existing) return null;

  const update: Row = {};
  if (patch.status !== undefined) update.status = patch.status;
  if (patch.lastSyncAt !== undefined) update.last_sync_at = patch.lastSyncAt;
  if (patch.lastError !== undefined) update.last_error = patch.lastError;
  const nextConfig = { ...json(existing.config), ...(patch.config ?? {}) };
  if (patch.apiKey !== undefined) {
    const salt = generateApiKeySalt();
    update.api_key_hash = hashApiKey(patch.apiKey, salt);
    nextConfig.apiKeySalt = salt;
  }
  update.config = nextConfig;

  const { data, error } = await db
    .from('integration_connections')
    .update(update)
    .eq('user_id', userId)
    .eq('id', connectionId)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(`Failed to update connection: ${error.message}`);
  return data ? toConnectionView(data as Row) : null;
}

/* -------------------------------------------------------------------- jobs */

export async function enqueueJob(
  userId: string,
  input: EnqueueJobInput,
  client?: SupabaseClient,
): Promise<CreatedJob> {
  const db = resolveClient(client);
  const existing = await db
    .from('integration_sync_jobs')
    .select('*')
    .eq('user_id', userId)
    .eq('idempotency_key', input.idempotencyKey)
    .maybeSingle();
  if (existing.error) throw new Error(`Failed to check job: ${existing.error.message}`);
  if (existing.data) return toJobView(existing.data as Row, true);

  const { error } = await db.from('integration_sync_jobs').upsert(
    {
      user_id: userId,
      connection_id: input.connectionId ?? null,
      job_type: input.jobType,
      status: 'queued',
      payload: input.payload ?? {},
      attempts: 0,
      max_attempts: input.maxAttempts ?? 3,
      idempotency_key: input.idempotencyKey,
      scheduled_at: input.scheduledAt ?? new Date().toISOString(),
    },
    { onConflict: 'user_id,idempotency_key', ignoreDuplicates: true },
  );
  if (error) throw new Error(`Failed to enqueue job: ${error.message}`);

  const { data, error: readError } = await db
    .from('integration_sync_jobs')
    .select('*')
    .eq('user_id', userId)
    .eq('idempotency_key', input.idempotencyKey)
    .single();
  if (readError) throw new Error(`Failed to read enqueued job: ${readError.message}`);
  if (!data) throw new Error('Failed to read enqueued job: no row returned');
  return toJobView(data as Row);
}

export async function claimNextJob(
  userId?: string,
  client?: SupabaseClient,
): Promise<ClaimedJob | null> {
  const db = resolveClient(client);
  let query = db
    .from('integration_sync_jobs')
    .select('*')
    .in('status', ['queued', 'retry'])
    .lte('scheduled_at', new Date().toISOString())
    .order('created_at', { ascending: true })
    .limit(1);
  if (userId) query = query.eq('user_id', userId);
  const { data, error } = await query;
  if (error) throw new Error(`Failed to claim job: ${error.message}`);
  const candidate = data?.[0] as Row | undefined;
  if (!candidate) return null;

  // Best-effort lease: PostgREST cannot lock a row. A unique idempotency key
  // keeps the work safe if two workers race.
  const { data: claimed, error: claimError } = await db
    .from('integration_sync_jobs')
    .update({ status: 'running', started_at: new Date().toISOString() })
    .eq('id', candidate.id)
    .in('status', ['queued', 'retry'])
    .select('*')
    .maybeSingle();
  if (claimError) throw new Error(`Failed to lease job: ${claimError.message}`);
  if (!claimed) return null;
  const row = claimed as Row;
  return {
    id: String(row.id),
    userId: String(row.user_id),
    connectionId: str(row.connection_id),
    jobType: row.job_type as ClaimedJob['jobType'],
    payload: json(row.payload),
    attempts: num(row.attempts),
    maxAttempts: num(row.max_attempts),
    idempotencyKey: String(row.idempotency_key),
  };
}

export async function completeJob(
  jobId: string,
  payload?: Record<string, unknown>,
  client?: SupabaseClient,
): Promise<void> {
  const db = resolveClient(client);
  const { error } = await db
    .from('integration_sync_jobs')
    .update({ status: 'succeeded', finished_at: new Date().toISOString(), error: null, ...(payload ? { payload } : {}) })
    .eq('id', jobId);
  if (error) throw new Error(`Failed to complete job: ${error.message}`);
}

export async function failJob(
  jobId: string,
  errorText: string,
  client?: SupabaseClient,
): Promise<void> {
  const db = resolveClient(client);
  const { error } = await db
    .from('integration_sync_jobs')
    .update({ status: 'failed', finished_at: new Date().toISOString(), error: errorText.slice(0, 4000) })
    .eq('id', jobId);
  if (error) throw new Error(`Failed to fail job: ${error.message}`);
}

export async function retryJob(
  userId: string,
  jobId: string,
  client?: SupabaseClient,
): Promise<CreatedJob | null> {
  const db = resolveClient(client);
  const { data, error } = await db
    .from('integration_sync_jobs')
    .select('*')
    .eq('user_id', userId)
    .eq('id', jobId)
    .maybeSingle();
  if (error) throw new Error(`Failed to load job: ${error.message}`);
  if (!data) return null;
  const row = data as Row;
  if (num(row.attempts) >= num(row.max_attempts)) {
    throw new Error('RETRY_EXHAUSTED: maximum attempts reached');
  }
  const { data: updated, error: updateError } = await db
    .from('integration_sync_jobs')
    .update({
      status: 'retry',
      attempts: num(row.attempts) + 1,
      scheduled_at: new Date().toISOString(),
      started_at: null,
      finished_at: null,
    })
    .eq('user_id', userId)
    .eq('id', jobId)
    .select('*')
    .single();
  if (updateError) throw new Error(`Failed to retry job: ${updateError.message}`);
  if (!updated) throw new Error('Failed to retry job: no row returned');
  return toJobView(updated as Row);
}

export async function getJobs(
  userId: string,
  options: { connectionId?: string; limit?: number } = {},
  client?: SupabaseClient,
): Promise<CreatedJob[]> {
  const db = resolveClient(client);
  let query = db
    .from('integration_sync_jobs')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(options.limit ?? 100);
  if (options.connectionId) query = query.eq('connection_id', options.connectionId);
  const { data, error } = await query;
  if (error) throw new Error(`Failed to load jobs: ${error.message}`);
  return (data ?? []).map((row) => toJobView(row as Row));
}

/* --------------------------------------------------------------------- logs */

export async function insertLog(
  userId: string,
  log: SyncLogEntry,
  client?: SupabaseClient,
): Promise<void> {
  const db = resolveClient(client);
  const { error } = await db.from('integration_sync_logs').insert({
    user_id: userId,
    job_id: log.jobId ?? null,
    connection_id: log.connectionId ?? null,
    level: log.level,
    message: log.message,
    context: log.context ?? {},
  });
  if (error) throw new Error(`Failed to write log: ${error.message}`);
}

export async function getLogs(
  userId: string,
  options: { jobId?: string; connectionId?: string; limit?: number } = {},
  client?: SupabaseClient,
): Promise<Array<Row & { id: string; created_at: string }>> {
  const db = resolveClient(client);
  let query = db
    .from('integration_sync_logs')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(options.limit ?? 100);
  if (options.jobId) query = query.eq('job_id', options.jobId);
  if (options.connectionId) query = query.eq('connection_id', options.connectionId);
  const { data, error } = await query;
  if (error) throw new Error(`Failed to load logs: ${error.message}`);
  return data ?? [];
}

/* --------------------------------------------------------- MT sync pipeline */

/** Shared mapping used by both EA pushes and the staged manual-import flow. */
export function buildTradeRowFromNormalized(
  userId: string,
  accountId: string,
  trade: NormalizedTrade,
): Row {
  return {
    id: randomUUID(),
    user_id: userId,
    account_id: accountId,
    instrument: trade.instrument,
    market_category: trade.marketCategory,
    side: trade.side,
    timeframe: trade.timeframe,
    entry_at: trade.entryAt,
    exit_at: trade.exitAt,
    entry_price: trade.entryPrice,
    stop_loss: trade.stopLoss,
    take_profit: trade.takeProfit,
    exit_price: trade.exitPrice,
    lot_size: trade.lotSize,
    contract_size: trade.contractSize,
    gross_pnl: trade.grossPnl,
    commission: trade.commission,
    swap: trade.swap,
    funding_fee: trade.fundingFee,
    net_pnl: trade.netPnl,
    status: trade.status,
    strategy: trade.strategy,
    notes: trade.notes,
    mistakes: [],
    tags: [],
  };
}

/** A 409/23505 unique conflict means another writer already inserted the row. */
function isDuplicateConflict(error: unknown): boolean {
  const e = error as { code?: string; status?: number; message?: string } | null;
  return (
    e?.code === '23505' ||
    e?.status === 409 ||
    /duplicate key|unique constraint|conflict|409/i.test(e?.message ?? '')
  );
}

/** Upsert an external transaction; on 409 treat the row as already present and
 * re-apply the mutable fields so a failed job can safely retry. */
async function upsertExternal(db: SupabaseClient, userId: string, row: Row): Promise<string | null> {
  const { error } = await db
    .from('external_transactions')
    .upsert(row, { onConflict: 'user_id,platform,account_id,external_id' });
  if (!error) return null;
  if (!isDuplicateConflict(error)) return error.message;
  const patch: Row = {
    sync_status: row.sync_status,
    last_error: row.last_error ?? null,
    last_seen_at: row.last_seen_at,
    normalized_payload: row.normalized_payload,
    raw_payload: row.raw_payload,
  };
  if (row.trade_id) patch.trade_id = row.trade_id;
  const { data, error: updateError } = await db
    .from('external_transactions')
    .update(patch)
    .eq('user_id', userId)
    .eq('platform', row.platform)
    .eq('account_id', row.account_id)
    .eq('external_id', row.external_id)
    .select('id');
  if (updateError) return updateError.message;
  if (!data || data.length === 0) return error.message;
  return null;
}

/** Rebuild a normalized trade from the jsonb snapshot stored during staging. */
function normalizedFromPayload(value: unknown): NormalizedTrade | null {
  if (!isRecord(value)) return null;
  const instrument = str(value.instrument);
  const side = value.side;
  const entryAt = str(value.entryAt);
  const entryPrice = num(value.entryPrice);
  const lotSize = num(value.lotSize);
  const contractSize = num(value.contractSize);
  if (
    !instrument ||
    (side !== 'buy' && side !== 'sell') ||
    !entryAt ||
    !(entryPrice > 0) ||
    !(lotSize > 0) ||
    !(contractSize > 0)
  ) {
    return null;
  }
  const status = value.status;
  const recordType = value.recordType;
  return {
    instrument,
    marketCategory:
      value.marketCategory === 'xauusd' || value.marketCategory === 'crypto'
        ? value.marketCategory
        : 'forex',
    side,
    timeframe: str(value.timeframe),
    entryAt,
    exitAt: str(value.exitAt),
    entryPrice,
    stopLoss: value.stopLoss == null ? null : num(value.stopLoss),
    takeProfit: value.takeProfit == null ? null : num(value.takeProfit),
    exitPrice: value.exitPrice == null ? null : num(value.exitPrice),
    lotSize,
    contractSize,
    grossPnl: value.grossPnl == null ? null : num(value.grossPnl),
    commission: Math.abs(num(value.commission)),
    swap: num(value.swap),
    fundingFee: Math.abs(num(value.fundingFee)),
    netPnl: value.netPnl == null ? null : num(value.netPnl),
    status: status === 'closed' || status === 'cancelled' ? status : 'open',
    strategy: str(value.strategy),
    notes: str(value.notes),
    externalId: str(value.externalId) ?? '',
    recordType: typeof recordType === 'string' ? (recordType as NormalizedTrade['recordType']) : 'trade',
    countAsTrade: value.countAsTrade !== false,
  };
}

export interface ProcessMtOptions {
  preview?: boolean;
  jobId?: string | null;
  /** true (default): EA pushes create trades. false: stage for manual selection. */
  autoImport?: boolean;
}

/**
 * Idempotently import MT records. Calling twice with the same payload never
 * creates a second trade: the external_transactions UNIQUE key gates imports.
 */
export async function processMtSyncPayload(
  userId: string,
  connection: IntegrationConnectionView,
  payload: MtSyncPayload,
  options: ProcessMtOptions = {},
  client?: SupabaseClient,
): Promise<MtSyncSummary> {
  const db = resolveClient(client);
  const autoImport = options.autoImport ?? true;
  const summary: MtSyncSummary = {
    received: payload.trades.length,
    imported: 0,
    staged: 0,
    skipped: 0,
    failed: 0,
    duplicates: 0,
    errors: [],
    tradeIds: [],
  };
  if (options.preview) {
    summary.preview = true;
    summary.outcomes = [];
  }
  const accountKey =
    str(payload.account.login) ??
    str(payload.account.accountNumber) ??
    str(connection.config.accountLogin) ??
    connection.id;
  const importOpen = connection.config.importOpenPositions === true;
  const contractSizes: Partial<Record<MarketCategory, number>> = {};
  if (isRecord(connection.config.contractSizes)) {
    for (const [symbol, value] of Object.entries(connection.config.contractSizes)) {
      const size = Number(value);
      if (
        (symbol === 'forex' || symbol === 'xauusd' || symbol === 'crypto') &&
        Number.isFinite(size) &&
        size > 0
      ) {
        contractSizes[symbol] = size;
      }
    }
  }

  for (const rawTrade of payload.trades) {
    // The EA already sends a stable external_id such as MT4_123_789; use it
    // verbatim. Legacy numeric tickets fall back to buildExternalId().
    const externalId = rawTrade.ticket.startsWith(`${payload.platform}_`)
      ? rawTrade.ticket
      : buildExternalId(payload.platform, accountKey, rawTrade.ticket);
    const key = idempotencyKey('mt-external', userId, payload.platform, connection.accountId, externalId);
    const normalized = mtTradeToNormalized(rawTrade, {
      platform: payload.platform,
      contractSizes,
    });

    const { data: existing, error: lookupError } = await db
      .from('external_transactions')
      .select('id, trade_id, sync_status')
      .eq('user_id', userId)
      .eq('platform', payload.platform)
      .eq('account_id', connection.accountId)
      .eq('external_id', externalId)
      .maybeSingle();
    if (lookupError) throw new Error(`Failed to check external transaction: ${lookupError.message}`);

    const alreadyImported = Boolean(existing?.trade_id);
    // MT5 position/order snapshots carry count_as_trade=false. They are staged
    // for visibility but MUST NEVER become journal trades.
    const notATrade = !normalized.countAsTrade || normalized.recordType !== 'trade';
    const closedWithoutExit =
      normalized.status === 'closed' && (normalized.exitAt === null || normalized.exitPrice === null);
    const openAndDisabled = normalized.status !== 'closed' && !importOpen;
    const importable = !notATrade && !closedWithoutExit && !openAndDisabled;
    let reason = 'Importable closed trade';
    if (alreadyImported) reason = 'Already imported (duplicate)';
    else if (notATrade) reason = 'Snapshot (count_as_trade=false); not a realized trade';
    else if (closedWithoutExit) reason = 'Closed record missing exit price/time';
    else if (openAndDisabled) reason = 'Open record skipped (importOpenPositions disabled)';
    else if (!autoImport) reason = 'Staged for manual selection';

    if (options.preview && summary.outcomes) {
      summary.outcomes.push({
        normalized,
        idempotencyKey: key,
        externalId,
        wouldImport: importable && autoImport,
        reason,
      });
    }

    if (alreadyImported) {
      summary.duplicates += 1;
    } else if (closedWithoutExit) {
      summary.failed += 1;
      summary.errors.push(`${externalId}: ${reason}`);
    } else if (notATrade || openAndDisabled) {
      summary.skipped += 1;
    } else if (autoImport) {
      // Counted as imported only after the trade insert succeeds below.
    } else {
      summary.staged += 1;
    }

    if (options.preview) continue;

    if (!importable || !autoImport) {
      if (!alreadyImported) {
        const stagedStatus = closedWithoutExit
          ? 'failed'
          : !autoImport && importable
            ? 'pending'
            : 'skipped';
        const externalError = await upsertExternal(db, userId, {
          user_id: userId,
          connection_id: connection.id,
          account_id: connection.accountId,
          platform: payload.platform,
          external_id: externalId,
          idempotency_key: key,
          record_type: normalized.recordType,
          raw_payload: rawTrade.raw ?? {},
          normalized_payload: normalized as unknown as Row,
          sync_status: stagedStatus,
          last_error: stagedStatus === 'pending' ? null : reason,
          last_seen_at: new Date().toISOString(),
        });
        if (externalError) {
          const message = `Failed to stage transaction ${externalId}: ${externalError}`;
          summary.errors.push(message);
          await insertLog(userId, { level: 'error', message, context: { externalId } }, db);
        }
      }
      continue;
    }

    const tradeRow = buildTradeRowFromNormalized(userId, connection.accountId, normalized);
    const tradeId = String(tradeRow.id);
    const { error: tradeError } = await db.from('trades').insert(tradeRow);
    if (tradeError) {
      if (isDuplicateConflict(tradeError)) {
        // A retry after a 409 duplicate is a success: reuse the linked trade.
        const { data: duplicate } = await db
          .from('external_transactions')
          .select('trade_id')
          .eq('user_id', userId)
          .eq('idempotency_key', key)
          .maybeSingle();
        if (duplicate?.trade_id) {
          summary.duplicates += 1;
          continue;
        }
      }
      summary.failed += 1;
      const message = `Failed to import trade ${externalId}: ${tradeError.message}`;
      summary.errors.push(message);
      await insertLog(userId, { level: 'error', message, context: { externalId, jobId: options.jobId } }, db);
      continue;
    }

    const externalError = await upsertExternal(db, userId, {
      user_id: userId,
      connection_id: connection.id,
      account_id: connection.accountId,
      platform: payload.platform,
      external_id: externalId,
      idempotency_key: key,
      record_type: normalized.recordType,
      raw_payload: rawTrade.raw ?? {},
      normalized_payload: normalized as unknown as Row,
      sync_status: 'processed',
      trade_id: tradeId,
      last_error: null,
      last_seen_at: new Date().toISOString(),
    });
    if (externalError) {
      // The trade was created; keep the failure explicit so a retry can link it.
      summary.failed += 1;
      const message = `Trade ${tradeId} created but external transaction ${externalId} failed: ${externalError}`;
      summary.errors.push(message);
      await insertLog(userId, { level: 'error', message, context: { externalId, tradeId, jobId: options.jobId } }, db);
      continue;
    }

    summary.imported += 1;
    summary.tradeIds.push(tradeId);
  }

  if (!options.preview) {
    const { error: connectionError } = await db
      .from('integration_connections')
      .update({
        last_sync_at: new Date().toISOString(),
        status: summary.failed > 0 ? 'error' : 'active',
        last_error: summary.errors.length ? summary.errors.join('; ').slice(0, 2000) : null,
      })
      .eq('user_id', userId)
      .eq('id', connection.id);
    if (connectionError) throw new Error(`Failed to update connection: ${connectionError.message}`);

    await insertLog(
      userId,
      {
        level: summary.failed > 0 ? 'warn' : 'info',
        message: 'mt_sync completed',
        context: {
          connectionId: connection.id,
          jobId: options.jobId ?? null,
          received: summary.received,
          imported: summary.imported,
          staged: summary.staged,
          skipped: summary.skipped,
          failed: summary.failed,
          duplicates: summary.duplicates,
        },
      },
      db,
    );
  }

  return summary;
}

/* ------------------------------------------------- staged preview / import */

function toStagedView(row: Row): StagedTransactionView {
  const externalId = String(row.external_id);
  const platform = row.platform as StagedTransactionView['platform'];
  const recordType = row.record_type as StagedTransactionView['recordType'];
  const syncStatus = row.sync_status as StagedTransactionView['syncStatus'];
  const tradeId = str(row.trade_id);
  const normalizedPayload = json(row.normalized_payload);
  const lastError = str(row.last_error);
  const firstSeenAt = String(row.first_seen_at);
  const lastSeenAt = String(row.last_seen_at);
  return {
    id: String(row.id),
    externalId,
    platform,
    recordType,
    syncStatus,
    tradeId,
    normalizedPayload,
    lastError,
    firstSeenAt,
    lastSeenAt,
    // snake_case aliases so existing UI clients can read the same rows.
    external_id: externalId,
    record_type: recordType,
    sync_status: syncStatus,
    trade_id: tradeId,
    normalized_payload: normalizedPayload,
    last_error: lastError,
    first_seen_at: firstSeenAt,
    last_seen_at: lastSeenAt,
  };
}

function stagedStatusFilter(status: string | undefined): string | null {
  // The route validates this against the Zod enum before calling us.
  if (!status || status === 'all') return null;
  return status;
}

/** Preview list for the MT UI: staged rows + real counts by status. */
export async function listStagedTransactions(
  userId: string,
  options: { from?: string; to?: string; status?: string; platform?: string; limit?: number } = {},
  client?: SupabaseClient,
): Promise<{
  rows: StagedTransactionView[];
  summary: { pending: number; imported: number; processed: number; failed: number; skipped: number; total: number };
}> {
  const db = resolveClient(client);
  const statusFilter = stagedStatusFilter(options.status);
  let query = db
    .from('external_transactions')
    .select('*')
    .eq('user_id', userId)
    .order('last_seen_at', { ascending: false })
    .limit(options.limit ?? 200);
  if (options.platform === 'MT4' || options.platform === 'MT5') {
    query = query.eq('platform', options.platform);
  }
  if (options.from) query = query.gte('last_seen_at', options.from);
  if (options.to) query = query.lte('last_seen_at', options.to);
  if (statusFilter) query = query.eq('sync_status', statusFilter);
  const { data, error } = await query;
  if (error) throw new Error(`Failed to load staged transactions: ${error.message}`);

  let summaryQuery = db.from('external_transactions').select('sync_status').eq('user_id', userId);
  if (options.platform === 'MT4' || options.platform === 'MT5') {
    summaryQuery = summaryQuery.eq('platform', options.platform);
  }
  if (options.from) summaryQuery = summaryQuery.gte('last_seen_at', options.from);
  if (options.to) summaryQuery = summaryQuery.lte('last_seen_at', options.to);
  const { data: all, error: summaryError } = await summaryQuery;
  if (summaryError) throw new Error(`Failed to count staged transactions: ${summaryError.message}`);

  const counts = { pending: 0, imported: 0, processed: 0, failed: 0, skipped: 0, total: 0 };
  for (const row of all ?? []) {
    const status = String((row as Row).sync_status);
    if (status in counts) counts[status as keyof typeof counts] += 1;
    counts.total += 1;
  }
  return { rows: (data ?? []).map((row) => toStagedView(row as Row)), summary: counts };
}

/**
 * Import only the explicitly selected staged rows. Already-imported rows are
 * a no-op. Uses the same normalized-payload -> trades mapping as EA pushes.
 */
export async function importStagedTransactions(
  userId: string,
  ids: string[],
  client?: SupabaseClient,
): Promise<StagedImportResult> {
  const db = resolveClient(client);
  const result: StagedImportResult = {
    requested: ids.length,
    imported: 0,
    skipped: 0,
    failed: 0,
    errors: [],
  };

  for (const id of ids) {
    const { data, error } = await db
      .from('external_transactions')
      .select('*')
      .eq('user_id', userId)
      .eq('id', id)
      .maybeSingle();
    if (error) {
      result.failed += 1;
      result.errors.push(`${id}: ${error.message}`);
      continue;
    }
    if (!data) {
      result.skipped += 1;
      continue;
    }
    const row = data as Row;
    if (row.trade_id || row.sync_status === 'imported' || row.sync_status === 'processed') {
      result.skipped += 1;
      continue;
    }
    const normalized = normalizedFromPayload(row.normalized_payload);
    if (!normalized || !normalized.countAsTrade) {
      result.failed += 1;
      result.errors.push(`${id}: staged payload is invalid or is a non-trade snapshot`);
      await insertLog(userId, { level: 'error', message: result.errors[result.errors.length - 1], context: { id } }, db);
      continue;
    }

    // Guard against the same idempotency key being imported through another row.
    const { data: existing, error: existingError } = await db
      .from('external_transactions')
      .select('trade_id')
      .eq('user_id', userId)
      .eq('idempotency_key', str(row.idempotency_key) ?? '')
      .maybeSingle();
    if (existingError) {
      result.failed += 1;
      result.errors.push(`${id}: ${existingError.message}`);
      continue;
    }
    if (existing?.trade_id) {
      result.skipped += 1;
      continue;
    }

    const tradeRow = buildTradeRowFromNormalized(userId, String(row.account_id), normalized);
    const tradeId = String(tradeRow.id);
    const { error: tradeError } = await db.from('trades').insert(tradeRow);
    if (tradeError) {
      if (isDuplicateConflict(tradeError)) {
        result.skipped += 1;
        continue;
      }
      result.failed += 1;
      result.errors.push(`${id}: ${tradeError.message}`);
      await insertLog(userId, { level: 'error', message: `staged import failed: ${tradeError.message}`, context: { id } }, db);
      continue;
    }

    const { error: updateError } = await db
      .from('external_transactions')
      .update({
        trade_id: tradeId,
        sync_status: 'imported',
        last_error: null,
        last_seen_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      .eq('id', id);
    if (updateError) {
      result.failed += 1;
      result.errors.push(`${id}: trade ${tradeId} created but staging row not linked: ${updateError.message}`);
      continue;
    }
    result.imported += 1;
  }

  await insertLog(
    userId,
    {
      level: result.failed > 0 ? 'warn' : 'info',
      message: 'staged_import completed',
      context: { ...result, errors: result.errors.slice(0, 20) },
    },
    db,
  );
  return result;
}

/** Real integration counters for the dashboard — zeros when no data exists. */
export async function getMtSummary(userId: string, client?: SupabaseClient): Promise<MtSummary> {
  const db = resolveClient(client);
  const [connections, tradesCount, stagedCount, failedJobs, logs] = await Promise.all([
    db.from('integration_connections').select('platform,status,last_sync_at').eq('user_id', userId),
    db
      .from('external_transactions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .not('trade_id', 'is', null),
    db
      .from('external_transactions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('sync_status', 'pending'),
    db
      .from('integration_sync_jobs')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('status', 'failed'),
    getLogs(userId, { limit: 20 }, db),
  ]);
  if (connections.error) throw new Error(`Failed to load connections: ${connections.error.message}`);
  for (const [name, response] of [
    ['imported trades', tradesCount],
    ['staged transactions', stagedCount],
    ['failed jobs', failedJobs],
  ] as const) {
    if (response.error) throw new Error(`Failed to count ${name}: ${response.error.message}`);
  }

  const rows = connections.data ?? [];
  const byPlatform: Record<'MT4' | 'MT5', number> = { MT4: 0, MT5: 0 };
  const byStatus: Record<ConnectionStatus, number> = { active: 0, inactive: 0, error: 0 };
  const syncTimes: string[] = [];
  for (const row of rows) {
    const r = row as Row;
    if (r.platform === 'MT4' || r.platform === 'MT5') byPlatform[r.platform] += 1;
    const status = String(r.status) as ConnectionStatus;
    if (status in byStatus) byStatus[status] += 1;
    if (r.last_sync_at) syncTimes.push(String(r.last_sync_at));
  }

  return {
    connections: { total: rows.length, byPlatform, byStatus },
    lastSyncAt: syncTimes.length ? syncTimes.sort()[syncTimes.length - 1] : null,
    importedTrades: tradesCount.count ?? 0,
    stagedPending: stagedCount.count ?? 0,
    failedJobs: failedJobs.count ?? 0,
    recentLogs: logs.map((log) => ({
      id: String(log.id),
      level: log.level as MtSummary['recentLogs'][number]['level'],
      message: String(log.message),
      context: json(log.context),
      connectionId: str(log.connection_id),
      jobId: str(log.job_id),
      createdAt: String(log.created_at),
    })),
  };
}

/* ----------------------------------------------------------- TradingView */

/** Alerts are signals only — this function NEVER inserts into `trades`. */
export async function storeTradingViewAlert(
  userId: string,
  payload: TradingViewAlertPayload,
  options: { connectionId?: string | null; signatureValid?: boolean } = {},
  client?: SupabaseClient,
): Promise<StoreAlertResult> {
  const db = resolveClient(client);
  const eventId = payload.event_id;
  const { data: existing, error: dedupeError } = await db
    .from('trading_alerts')
    .select('id')
    .eq('user_id', userId)
    .eq('event_id', eventId)
    .maybeSingle();
  if (dedupeError) throw new Error(`Failed to check alert: ${dedupeError.message}`);
  if (existing) return { deduped: true, alertId: String(existing.id), jobId: null, eventId };

  const receivedAt = payload.timestamp ? parseTimestamp(payload.timestamp) : null;
  const { data: alert, error: alertError } = await db
    .from('trading_alerts')
    .upsert(
      {
        user_id: userId,
        connection_id: options.connectionId ?? payload.connection_id ?? null,
        event_id: eventId,
        symbol: normalizeSymbol(payload.symbol),
        action: String(payload.action),
        price: num(payload.price),
        timeframe: payload.timeframe ?? null,
        strategy: payload.strategy ?? null,
        alert_payload: payload as unknown as Row,
        chart_url: payload.chart_url ?? null,
        status: 'pending',
        received_at: receivedAt ?? new Date().toISOString(),
      },
      { onConflict: 'user_id,event_id', ignoreDuplicates: true },
    )
    .select('id')
    .maybeSingle();
  if (alertError) {
    if ((alertError as { code?: string }).code === '23505') {
      const { data: raced } = await db
        .from('trading_alerts')
        .select('id')
        .eq('user_id', userId)
        .eq('event_id', eventId)
        .maybeSingle();
      return { deduped: true, alertId: raced ? String(raced.id) : null, jobId: null, eventId };
    }
    throw new Error(`Failed to store alert: ${alertError.message}`);
  }
  if (!alert) {
    const { data: raced } = await db
      .from('trading_alerts')
      .select('id')
      .eq('user_id', userId)
      .eq('event_id', eventId)
      .maybeSingle();
    return { deduped: true, alertId: raced ? String(raced.id) : null, jobId: null, eventId };
  }

  const { error: webhookError } = await db.from('webhook_events').upsert(
    {
      user_id: userId,
      event_id: eventId,
      source: 'tradingview',
      signature_valid: options.signatureValid ?? false,
      payload: payload as unknown as Row,
      status: 'processed',
      processed_at: new Date().toISOString(),
    },
    { onConflict: 'source,event_id', ignoreDuplicates: true },
  );
  if (webhookError) throw new Error(`Failed to record webhook event: ${webhookError.message}`);

  const job = await enqueueJob(
    userId,
    {
      connectionId: options.connectionId ?? payload.connection_id ?? null,
      jobType: 'tradingview_analysis',
      idempotencyKey: idempotencyKey('tv-alert', userId, eventId),
      payload: { alert_id: String(alert.id), event_id: eventId },
    },
    db,
  );

  return { deduped: false, alertId: String(alert.id), jobId: job.id, eventId };
}

export async function appendAlertHistory(
  userId: string,
  alertId: string,
  entry: { message: string; level?: SyncLogEntry['level']; context?: Record<string, unknown> },
  client?: SupabaseClient,
): Promise<void> {
  await insertLog(
    userId,
    {
      level: entry.level ?? 'info',
      message: 'alert_history',
      context: { alert_id: alertId, history_message: entry.message, ...(entry.context ?? {}) },
    },
    client,
  );
}

export async function getAlerts(
  userId: string,
  options: { alertId?: string; status?: AlertStatus; limit?: number } = {},
  client?: SupabaseClient,
): Promise<Row[]> {
  const db = resolveClient(client);
  let query = db
    .from('trading_alerts')
    .select('*')
    .eq('user_id', userId)
    .order('received_at', { ascending: false })
    .limit(options.limit ?? 200);
  if (options.alertId) query = query.eq('id', options.alertId);
  if (options.status) query = query.eq('status', options.status);
  const { data, error } = await query;
  if (error) throw new Error(`Failed to load alerts: ${error.message}`);
  return data ?? [];
}

export async function getAlertHistory(
  userId: string,
  alertId: string,
  client?: SupabaseClient,
): Promise<Row[]> {
  const db = resolveClient(client);
  const { data, error } = await db
    .from('integration_sync_logs')
    .select('*')
    .eq('user_id', userId)
    .eq('message', 'alert_history')
    .eq('context->>alert_id', alertId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(`Failed to load alert history: ${error.message}`);
  return data ?? [];
}

export async function updateAlertStatus(
  userId: string,
  alertId: string,
  patch: {
    status?: AlertStatus;
    linkedTradeId?: string | null;
    processedAt?: string | null;
    error?: string | null;
  },
  client?: SupabaseClient,
): Promise<Row | null> {
  const db = resolveClient(client);
  const update: Row = {};
  if (patch.status !== undefined) update.status = patch.status;
  if (patch.linkedTradeId !== undefined) update.linked_trade_id = patch.linkedTradeId;
  if (patch.processedAt !== undefined) update.processed_at = patch.processedAt;
  if (patch.error !== undefined) update.error = patch.error;
  const { data, error } = await db
    .from('trading_alerts')
    .update(update)
    .eq('user_id', userId)
    .eq('id', alertId)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(`Failed to update alert: ${error.message}`);
  return data ?? null;
}

/** Persist an automatic/manual match and reflect the link on the alert. */
export async function saveMatchResult(
  userId: string,
  result: MatchResult,
  client?: SupabaseClient,
): Promise<Row | null> {
  const db = resolveClient(client);
  // MatchResult only models linked results, but callers may still pass an
  // unmatched object at runtime; keep the guard without a TS overlap error.
  if ((result.status as string) === 'unmatched') return null;
  const { error } = await db.from('signal_trade_matches').upsert(
    {
      user_id: userId,
      alert_id: result.alertId,
      trade_id: result.tradeId,
      status: result.status,
      score: result.score,
      reasons: result.reasons,
      price_difference: result.priceDifference,
      execution_delay_seconds: result.executionDelaySeconds,
    },
    { onConflict: 'user_id,alert_id,trade_id' },
  );
  if (error) throw new Error(`Failed to save match: ${error.message}`);
  await updateAlertStatus(
    userId,
    result.alertId,
    {
      status: 'processed',
      linkedTradeId: result.tradeId,
      processedAt: new Date().toISOString(),
      error: null,
    },
    db,
  );
  await enqueueJob(
    userId,
    {
      jobType: 'manual_match',
      idempotencyKey: idempotencyKey('match', userId, result.alertId, result.tradeId),
      payload: { alert_id: result.alertId, trade_id: result.tradeId, status: result.status },
    },
    db,
  );
  return { id: result.alertId, status: result.status };
}

/** Load the pure matching engine's inputs from Supabase for a user. */
export async function loadMatchInputs(
  userId: string,
  client?: SupabaseClient,
): Promise<{ alerts: MatchableAlert[]; trades: MatchableTrade[] }> {
  const db = resolveClient(client);
  const [alertsResult, tradesResult] = await Promise.all([
    db
      .from('trading_alerts')
      .select('*')
      .eq('user_id', userId)
      .order('received_at', { ascending: false })
      .limit(500),
    db
      .from('trades')
      .select('*')
      .eq('user_id', userId)
      .order('entry_at', { ascending: false })
      .limit(5000),
  ]);
  if (alertsResult.error) throw new Error(`Failed to load alerts: ${alertsResult.error.message}`);
  if (tradesResult.error) throw new Error(`Failed to load trades: ${tradesResult.error.message}`);

  const alerts: MatchableAlert[] = (alertsResult.data ?? []).map((row) => {
    const r = row as Row;
    return {
      id: String(r.id),
      symbol: String(r.symbol),
      action: String(r.action),
      price: num(r.price),
      timeframe: str(r.timeframe),
      strategy: str(r.strategy),
      accountId: null,
      receivedAt: str(r.received_at),
    };
  });
  const trades: MatchableTrade[] = (tradesResult.data ?? []).map((row) => {
    const trade = tradeFromRow(row as Row);
    return {
      id: trade.id,
      instrument: trade.instrument,
      side: trade.side,
      entryAt: trade.entryAt,
      entryPrice: trade.entryPrice,
      accountId: trade.accountId,
      timeframe: trade.timeframe ?? null,
      strategy: trade.strategy ?? null,
    };
  });
  return { alerts, trades };
}
