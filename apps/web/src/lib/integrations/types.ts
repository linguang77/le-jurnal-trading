/**
 * Integration API contracts for LE JURNAL TRADING.
 *
 * Normalized trade field names deliberately mirror `Trade` from
 * @tradelog/shared-types (instrument, side, entryAt, exitAt, entryPrice,
 * exitPrice, lotSize, commission, swap, fundingFee, netPnl, ...). Values that
 * cross the API boundary are plain JSON-safe numbers/strings.
 *
 * SIGN CONVENTION (same as the trading engine and the journal):
 * - Gross P&L > 0 means profit, < 0 means loss.
 * - commission / swap / fundingFee are stored as POSITIVE costs and SUBTRACTED:
 *   netPnl = profit - commission - swap - fundingFee.
 * - MT4/MT5 EAs must send commission and swap as absolute costs. A negative
 *   commission received from a broker is made positive on import; swap keeps
 *   its sign so a negative swap is treated as a credit.
 */

import type { MarketCategory, Side, TradeStatus } from '@tradelog/shared-types';

export type IntegrationPlatform = 'MT4' | 'MT5' | 'TRADINGVIEW';
export type MtPlatform = 'MT4' | 'MT5';
/**
 * 'trade' / 'heartbeat' are the values emitted by the MQL4/MQL5 EAs.
 * 'buy' / 'sell' / 'order' / 'position' / 'deal' remain accepted for the
 * original brief-shaped payloads (backward compatibility).
 */
export type ExternalRecordType =
  | 'trade'
  | 'heartbeat'
  | 'buy'
  | 'sell'
  | 'order'
  | 'position'
  | 'deal';
export type ConnectionStatus = 'active' | 'inactive' | 'error';
export type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'retry';
export type JobType = 'mt_sync' | 'tradingview_alert' | 'tradingview_analysis' | 'manual_match';
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type AlertStatus = 'pending' | 'processed' | 'failed' | 'ignored';
export type SyncStatus = 'pending' | 'imported' | 'processed' | 'failed' | 'skipped';

/** MetaTrader account/terminal snapshot sent with every push. */
export interface MtAccountSnapshot {
  login?: string;
  accountNumber?: string;
  server?: string;
  broker?: string;
  currency?: string;
  balance?: number;
  equity?: number;
  margin?: number;
  freeMargin?: number;
  leverage?: number;
  isDemo?: boolean;
  name?: string;
  [key: string]: unknown;
}

/**
 * One raw MT4 order / MT5 deal as received from the EA. The canonical fields
 * below are produced by `mtTradeRecordSchema` from a set of tolerated aliases.
 */
export interface MtTradeRecord {
  /** Broker ticket / deal ticket, normalized to a string. */
  ticket: string;
  symbol: string;
  side: Side;
  /** 0/1 buy/sell, 2..5 pending orders (MT4), or MT5 deal type. */
  mtType: number;
  recordType: ExternalRecordType;
  entryPrice: number;
  exitPrice: number | null;
  stopLoss: number | null;
  takeProfit: number | null;
  /** Lots. */
  volume: number;
  /** Positive cost. */
  commission: number;
  /** Signed: negative is a credit. */
  swap: number;
  /** Broker-reported gross profit in account currency. */
  profit: number;
  /** ISO-8601. */
  entryAt: string;
  exitAt: string | null;
  status: TradeStatus;
  timeframe: string | null;
  strategy: string | null;
  comment: string | null;
  /** EA `count_as_trade`; false for MT5 position/order snapshots. */
  countAsTrade: boolean;
  /** Verbatim payload, retained for audit/debug only (never rendered blindly). */
  raw: Record<string, unknown>;
}

/** Envelope pushed by an MT4/MT5 EA. */
export interface MtSyncPayload {
  platform: MtPlatform;
  account: MtAccountSnapshot;
  trades: MtTradeRecord[];
  generatedAt?: string;
}

/** Request body accepted by POST /api/integrations/mt/sync. */
export interface MtSyncRequest extends MtSyncPayload {
  /** Return the import plan without writing anything. */
  preview?: boolean;
  /** False = stage records for manual selection instead of creating trades. */
  autoImport?: boolean;
  /** Optional disambiguation when a user has multiple MT connections. */
  connectionId?: string;
}

/** A trade ready to be inserted into the existing `trades` table. */
export interface NormalizedTrade {
  instrument: string;
  marketCategory: MarketCategory;
  side: Side;
  timeframe: string | null;
  entryAt: string;
  exitAt: string | null;
  entryPrice: number;
  stopLoss: number | null;
  takeProfit: number | null;
  exitPrice: number | null;
  lotSize: number;
  contractSize: number;
  grossPnl: number | null;
  /** Positive cost. */
  commission: number;
  /** Signed: negative is a credit. */
  swap: number;
  /** Positive cost (0 for MT records unless supplied by the EA). */
  fundingFee: number;
  netPnl: number | null;
  status: TradeStatus;
  strategy: string | null;
  notes: string | null;
  externalId: string;
  recordType: ExternalRecordType;
  /** False for MT5 position/order snapshots — never creates a journal trade. */
  countAsTrade: boolean;
}

export interface MtImportOutcome {
  normalized: NormalizedTrade;
  idempotencyKey: string;
  externalId: string;
  wouldImport: boolean;
  reason: string;
}

/** TradingView alert. Extra keys are tolerated and preserved in alert_payload. */
export interface TradingViewAlertPayload {
  event_id: string;
  symbol: string;
  action: string;
  price: number;
  timeframe?: string | null;
  strategy?: string | null;
  /** ISO-8601 or a parseable date string. */
  timestamp?: string | null;
  chart_url?: string | null;
  connection_id?: string | null;
  [key: string]: unknown;
}

/** Public view of a connection — deliberately omits api_key_hash and salt. */
export interface IntegrationConnectionView {
  id: string;
  userId: string;
  platform: IntegrationPlatform;
  accountId: string;
  connectionName: string;
  status: ConnectionStatus;
  lastSyncAt: string | null;
  lastError: string | null;
  config: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  /** Flags only — the hash, salt and webhook secret hash are never returned. */
  hasApiKey: boolean;
  hasWebhookSecret: boolean;
}

export interface CreateConnectionInput {
  platform: IntegrationPlatform;
  accountId: string;
  connectionName: string;
  apiKey: string;
  config?: Record<string, unknown>;
}

export interface UpdateConnectionInput {
  status?: ConnectionStatus;
  config?: Record<string, unknown>;
  /** When supplied, re-hashed; the plaintext is never persisted. */
  apiKey?: string;
  lastSyncAt?: string | null;
  lastError?: string | null;
}

export interface CreatedJob {
  id: string;
  userId: string;
  connectionId: string | null;
  jobType: JobType;
  status: JobStatus;
  attempts: number;
  maxAttempts: number;
  idempotencyKey: string;
  scheduledAt: string;
  createdAt: string;
  /** True when an existing job with the same idempotency key was reused. */
  deduped: boolean;
}

export interface EnqueueJobInput {
  connectionId?: string | null;
  jobType: JobType;
  payload?: Record<string, unknown>;
  idempotencyKey: string;
  maxAttempts?: number;
  scheduledAt?: string;
}

export interface ClaimedJob {
  id: string;
  userId: string;
  connectionId: string | null;
  jobType: JobType;
  payload: Record<string, unknown>;
  attempts: number;
  maxAttempts: number;
  idempotencyKey: string;
}

export interface SyncLogEntry {
  level: LogLevel;
  message: string;
  context?: Record<string, unknown>;
  jobId?: string | null;
  connectionId?: string | null;
}

export interface MtSyncSummary {
  received: number;
  imported: number;
  /** Records staged for later manual selection (autoImport: false). */
  staged: number;
  skipped: number;
  failed: number;
  duplicates: number;
  errors: string[];
  tradeIds: string[];
  /** Present only for preview requests. */
  preview?: boolean;
  outcomes?: MtImportOutcome[];
}

/** A staged external transaction as shown in the MT integration preview list. */
export interface StagedTransactionView {
  id: string;
  externalId: string;
  platform: MtPlatform;
  recordType: ExternalRecordType;
  syncStatus: SyncStatus;
  tradeId: string | null;
  normalizedPayload: Record<string, unknown>;
  lastError: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  /** snake_case aliases for existing UI clients (same values as above). */
  external_id?: string;
  record_type?: ExternalRecordType;
  sync_status?: SyncStatus;
  trade_id?: string | null;
  normalized_payload?: Record<string, unknown>;
  last_error?: string | null;
  first_seen_at?: string;
  last_seen_at?: string;
}

export interface StagedImportResult {
  requested: number;
  imported: number;
  skipped: number;
  failed: number;
  errors: string[];
}

/** Real counts for the MT integration overview — zeros when there is no data. */
export interface MtSummary {
  connections: {
    total: number;
    byPlatform: Record<MtPlatform, number>;
    byStatus: Record<ConnectionStatus, number>;
  };
  lastSyncAt: string | null;
  importedTrades: number;
  stagedPending: number;
  failedJobs: number;
  recentLogs: Array<{
    id: string;
    level: LogLevel;
    message: string;
    context: Record<string, unknown>;
    connectionId: string | null;
    jobId: string | null;
    createdAt: string;
  }>;
}

export interface StoreAlertResult {
  deduped: boolean;
  alertId: string | null;
  jobId: string | null;
  eventId: string;
}

/* ----------------------------------------------------------------- matching */

export interface MatchableAlert {
  id: string;
  symbol: string;
  action: string;
  price: number;
  timeframe?: string | null;
  strategy?: string | null;
  accountId?: string | null;
  /** Signal time; ISO-8601. */
  receivedAt?: string | null;
}

export interface MatchableTrade {
  id: string;
  instrument: string;
  side: string;
  entryAt: string;
  entryPrice: number;
  accountId?: string | null;
  timeframe?: string | null;
  strategy?: string | null;
}

export interface MatchWeights {
  symbol: number;
  side: number;
  time: number;
  timeframe: number;
  price: number;
  account: number;
}

export interface SuggestMatchOptions {
  /** Maximum number of plausible candidates before the result is ambiguous. */
  maxCandidates?: number;
  /** Minimum score for an automatic match. */
  autoMatchThreshold?: number;
  /** Best score minus runner-up score below this means ambiguity. */
  ambiguityMargin?: number;
  /** Exponential time-decay scale in minutes. */
  timeDecayMinutes?: number;
  /** Relative price difference (percent) used as the decay scale. */
  priceDecayPercent?: number;
  /** Minimum score for a candidate to be considered plausible. */
  plausibleThreshold?: number;
  /** Enable the timeframe factor (default true). */
  useTimeframe?: boolean;
  /** Enable the account factor (default false — alerts rarely carry an account). */
  useAccount?: boolean;
}

export interface MatchCandidate {
  tradeId: string;
  score: number;
  reasons: string[];
  /** Absolute |entryPrice - signalPrice|. */
  priceDifference: number;
  priceDifferencePercent: number;
  /** Signed seconds from signal to trade entry (negative = trade came first). */
  executionDelaySeconds: number;
}

export type MatchStatus = 'matched' | 'unmatched';

export interface MatchSuggestion {
  alertId: string;
  status: MatchStatus;
  selectedTradeId: string | null;
  ambiguous: boolean;
  score: number | null;
  reasons: string[];
  candidates: MatchCandidate[];
}

export type MatchMode = 'auto' | 'manual';

export interface MatchResult {
  alertId: string;
  tradeId: string;
  status: 'matched' | 'manually_linked';
  score: number | null;
  reasons: string[];
  priceDifference: number;
  priceDifferencePercent: number;
  executionDelaySeconds: number;
}
