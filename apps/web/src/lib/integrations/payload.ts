/**
 * Zod validation + normalization helpers for the integration API.
 * Pure module: safe to import from route handlers and from unit tests.
 *
 * TWO PAYLOAD SHAPES ARE ACCEPTED (both are first-class):
 *  1. Brief/ISO shape: `ticket`, `entry_price`, `entry_at: "2026-...Z"`.
 *  2. MQL4/MQL5 EA shape (hand-written JSON): `external_id`,
 *     `record_type: "trade"|"position"|"order"`, `open_price`/`entry_price`,
 *     `open_time`/`entry_time` as UNIX SECONDS (integers), `count_as_trade`.
 * Numeric fields are unquoted in both cases; string aliases are accepted for
 * robustness. Unix seconds are coerced to ISO-8601 at validation time.
 */

import { createHash } from 'node:crypto';
import { z } from 'zod';
import { computeGrossPnl, computeNetPnl } from '@tradelog/trading-engine';
import type { MarketCategory } from '@tradelog/shared-types';
import type {
  ExternalRecordType,
  MtAccountSnapshot,
  MtPlatform,
  MtSyncPayload,
  MtSyncRequest,
  MtTradeRecord,
  NormalizedTrade,
  TradingViewAlertPayload,
} from './types';

/* ------------------------------------------------------------------ helpers */

function toNumberLike(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function toOptionalString(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  const s = String(value).trim();
  return s.length > 0 ? s : undefined;
}

function firstDefined<T>(...values: Array<T | undefined | null>): T | undefined {
  for (const v of values) if (v !== undefined && v !== null) return v;
  return undefined;
}

/** Parse ISO-8601, MT terminal style, unix seconds/ms, or return null. */
export function parseTimestamp(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const v = String(value).trim();
  if (!v || v === '0') return null;
  if (/^-?\d+$/.test(v)) {
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    const parsed = new Date(Math.abs(n) < 1e11 ? n * 1000 : n);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  const mt = /^(\d{4})\.(\d{2})\.(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(v);
  if (mt) {
    const iso = `${mt[1]}-${mt[2]}-${mt[3]}T${mt[4]}:${mt[5]}:${mt[6] ?? '00'}Z`;
    const parsed = new Date(iso);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  const parsed = new Date(v);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

/**
 * Conservative broker-symbol cleanup: XAUUSDm / XAUUSD.pro / EURUSD= / xauusd
 * all become XAUUSD / EURUSD. Only well-known suffix shapes are removed.
 */
export function normalizeSymbol(input: string): string {
  let s = String(input ?? '').trim().toUpperCase();
  if (!s) return '';
  s = s.replace(/[\s/,\-_]+/g, '');
  s = s.replace(/\.(PRO|MICRO|MINI|STD|STANDARD|ECN|M|ZERO|RAW|VIP)$/, '');
  s = s.replace(/[=#.]+$/, '');
  if (/^[A-Z]{6,}M$/.test(s)) s = s.slice(0, -1);
  return s.replace(/[^A-Z0-9]/g, '');
}

export function marketCategoryFromSymbol(symbol: string): MarketCategory {
  const s = normalizeSymbol(symbol);
  if (/^(XAU|XAG|XPT|XPD)/.test(s)) return 'xauusd';
  if (/^(BTC|ETH|SOL|XRP|DOGE|LTC|ADA)/.test(s)) return 'crypto';
  return 'forex';
}

/**
 * MT4 order types: 0/1 = buy/sell, 2/3 = buy/sell limit,
 * 4/5 = buy/sell stop. MT5 DEAL_TYPE_BUY=0 / DEAL_TYPE_SELL=1.
 * Unknown integer types fall back to parity (even = buy) as a last resort.
 */
export function sideFromMtType(type: number, platform: MtPlatform = 'MT4'): 'buy' | 'sell' {
  const t = Math.trunc(type);
  if (platform === 'MT5' && (t === 0 || t === 1)) return t === 0 ? 'buy' : 'sell';
  switch (t) {
    case 0:
    case 2:
    case 4:
      return 'buy';
    case 1:
    case 3:
    case 5:
      return 'sell';
    default:
      return t % 2 === 0 ? 'buy' : 'sell';
  }
}

/** MT4/MT5 EAs emit textual types such as "buy", "sell_limit", "sell_stop". */
export function sideFromTypeText(type: string): 'buy' | 'sell' | null {
  const s = String(type ?? '').trim().toLowerCase();
  if (s.startsWith('buy') || s === 'long') return 'buy';
  if (s.startsWith('sell') || s === 'short') return 'sell';
  return null;
}

function sideFromString(value: unknown): 'buy' | 'sell' | null {
  const s = toOptionalString(value)?.toLowerCase();
  if (!s) return null;
  if (['buy', 'long', 'b', '0'].includes(s) || sideFromTypeText(s) === 'buy') return 'buy';
  if (['sell', 'short', 's', '1'].includes(s) || sideFromTypeText(s) === 'sell') return 'sell';
  return null;
}

export function buildExternalId(
  platform: string,
  account: string | number,
  ticket: string | number,
): string {
  return `${String(platform).toUpperCase()}:${String(account).trim()}:${String(ticket).trim()}`;
}

/** Deterministic, collision-resistant idempotency key for a scoped operation. */
export function idempotencyKey(
  scope: string,
  ...parts: Array<string | number | null | undefined>
): string {
  const payload = [scope, ...parts.map((p) => (p == null ? '' : String(p)))].join('|');
  return createHash('sha256').update(payload).digest('hex');
}

/* --------------------------------------------------------------- Zod pieces */

const numberLike = z
  .union([z.number(), z.string()])
  .transform((v) => toNumberLike(v))
  .refine((v): v is number => v !== undefined, { message: 'Expected a finite number' });

const optionalNumberLike = numberLike.nullish().optional();

const timestampLike = z
  .union([z.string().min(1), z.number().int()])
  .transform((v) => parseTimestamp(v))
  .refine((v): v is string => v !== null, { message: 'Invalid timestamp' });

/**
 * Optional timestamps also accept the EA's `close_time: 0` sentinel, which
 * means "not closed" and is normalized to null rather than rejected.
 */
const optionalTimestampLike = z
  .union([z.string().min(1), z.number().int(), z.null()])
  .optional()
  .superRefine((value, ctx) => {
    if (
      value !== null &&
      value !== undefined &&
      value !== 0 &&
      value !== '0' &&
      parseTimestamp(value) === null
    ) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid timestamp' });
    }
  })
  .transform((value) => (value === null || value === undefined ? null : parseTimestamp(value)));

const booleanLike = z.union([z.boolean(), z.enum(['true', 'false'])]).transform((v) => v === true || v === 'true');

export const mtAccountSnapshotSchema = z
  .object({
    login: z.union([z.string(), z.number()]).optional(),
    account_number: z.union([z.string(), z.number()]).optional(),
    number: z.union([z.string(), z.number()]).optional(),
    account: z.union([z.string(), z.number()]).optional(),
    label: z.string().optional(),
    server: z.string().optional(),
    broker: z.string().optional(),
    currency: z.string().optional(),
    balance: optionalNumberLike,
    equity: optionalNumberLike,
    margin: optionalNumberLike,
    free_margin: optionalNumberLike,
    freeMargin: optionalNumberLike,
    leverage: optionalNumberLike,
    is_demo: z.boolean().optional(),
    isDemo: z.boolean().optional(),
    name: z.string().optional(),
  })
  .passthrough()
  .transform(
    (raw): MtAccountSnapshot => ({
      login: firstDefined(raw.login, raw.number, raw.account_number, raw.account)?.toString(),
      accountNumber: firstDefined(raw.number, raw.account_number, raw.login, raw.account)?.toString(),
      server: raw.server,
      broker: raw.broker,
      currency: toOptionalString(raw.currency)?.toUpperCase(),
      balance: firstDefined(raw.balance),
      equity: firstDefined(raw.equity),
      margin: firstDefined(raw.margin),
      freeMargin: firstDefined(raw.free_margin, raw.freeMargin),
      leverage: firstDefined(raw.leverage),
      isDemo: firstDefined(raw.is_demo, raw.isDemo),
      name: firstDefined(raw.name, raw.label),
    }),
  );

const mtTradeRecordBase = z
  .object({
    // EA canonical id, plus the brief's ticket aliases.
    external_id: z.string().min(1).max(200).optional(),
    ticket: z.union([z.string(), z.number()]).optional(),
    order: z.union([z.string(), z.number()]).optional(),
    deal: z.union([z.string(), z.number()]).optional(),
    deal_ticket: z.union([z.string(), z.number()]).optional(),
    position_ticket: z.union([z.string(), z.number()]).optional(),
    order_ticket: z.union([z.string(), z.number()]).optional(),
    position_id: z.union([z.string(), z.number()]).optional(),
    symbol: z.string().max(50).optional(),
    entry_symbol: z.string().max(50).optional(),
    // The EAs emit TEXTUAL types ("buy", "sell_limit"); the brief uses integers.
    type: z.union([z.number().int(), z.string().max(40)]).optional(),
    cmd: z.number().int().optional(),
    trade_type: z.number().int().optional(),
    side: z.string().optional(),
    record_type: z.string().optional(),
    count_as_trade: booleanLike.optional(),
    // Entry price aliases (EA: entry_price / open_price; brief: price_open).
    entry_price: optionalNumberLike,
    open_price: optionalNumberLike,
    price_open: optionalNumberLike,
    open: optionalNumberLike,
    price: optionalNumberLike,
    // Exit price aliases.
    exit_price: optionalNumberLike,
    close_price: optionalNumberLike,
    price_close: optionalNumberLike,
    close: optionalNumberLike,
    current_price: optionalNumberLike,
    // SL/TP, size and money.
    sl: optionalNumberLike,
    stop_loss: optionalNumberLike,
    tp: optionalNumberLike,
    take_profit: optionalNumberLike,
    volume: optionalNumberLike,
    lots: optionalNumberLike,
    lot: optionalNumberLike,
    commission: optionalNumberLike,
    swap: optionalNumberLike,
    profit: optionalNumberLike,
    // EA: UNIX seconds in entry_time/exit_time/open_time/close_time/setup_time.
    // Brief: ISO strings in entry_at/exit_at/time_open/time_close.
    entry_time: optionalTimestampLike,
    exit_time: optionalTimestampLike,
    open_time: optionalTimestampLike,
    close_time: optionalTimestampLike,
    setup_time: optionalTimestampLike,
    time: optionalTimestampLike,
    entry_at: optionalTimestampLike,
    exit_at: optionalTimestampLike,
    time_open: optionalTimestampLike,
    time_close: optionalTimestampLike,
    status: z.string().optional(),
    state: z.string().optional(),
    timeframe: z.string().nullish(),
    strategy: z.string().nullish(),
    comment: z.string().nullish(),
    magic: z.union([z.string(), z.number()]).optional(),
  })
  .passthrough();

const recordTypes: ExternalRecordType[] = [
  'trade',
  'heartbeat',
  'buy',
  'sell',
  'order',
  'position',
  'deal',
];

export const mtTradeRecordSchema = mtTradeRecordBase
  .superRefine((raw, ctx) => {
    const recordType = toOptionalString(raw.record_type)?.toLowerCase();
    // Heartbeats are account snapshots, not records; they are filtered later.
    if (recordType === 'heartbeat') return;
    if (
      firstDefined(raw.external_id, raw.ticket, raw.order, raw.deal, raw.deal_ticket) === undefined
    ) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'external_id / ticket is required' });
    }
    if (!firstDefined(raw.symbol, raw.entry_symbol)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'symbol is required' });
    }
    if (
      firstDefined(raw.entry_price, raw.open_price, raw.price_open, raw.open, raw.price) === undefined
    ) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'entry price is required' });
    }
    if (
      firstDefined(raw.entry_time, raw.open_time, raw.setup_time, raw.entry_at, raw.time_open) === undefined
    ) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'entry timestamp is required' });
    }
    const entry = firstDefined(raw.entry_price, raw.open_price, raw.price_open, raw.open, raw.price);
    if (entry !== undefined && entry <= 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'entry price must be > 0' });
    }
    const volume = firstDefined(raw.volume, raw.lots, raw.lot);
    if (volume !== undefined && volume <= 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'volume must be > 0' });
    }
    const numericType = firstDefined(
      typeof raw.type === 'number' ? raw.type : undefined,
      raw.cmd,
      raw.trade_type,
    );
    const explicitSide = sideFromString(raw.side) ?? sideFromString(raw.type);
    if (numericType === undefined && explicitSide === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'numeric/textual MT type or an explicit side is required',
      });
    }
  })
  .transform((raw): MtTradeRecord => {
    const statedType = toOptionalString(raw.record_type)?.toLowerCase();
    const recordType: ExternalRecordType = recordTypes.includes(statedType as ExternalRecordType)
      ? (statedType as ExternalRecordType)
      : 'trade';

    const numericType = firstDefined(
      typeof raw.type === 'number' ? raw.type : undefined,
      raw.cmd,
      raw.trade_type,
    );
    const side =
      sideFromString(raw.side) ??
      sideFromString(raw.type) ??
      (numericType !== undefined ? sideFromMtType(numericType) : 'buy');

    const explicitCount = raw.count_as_trade;
    const snapshotByType =
      recordType === 'position' || recordType === 'order' || recordType === 'heartbeat';
    const countAsTrade = explicitCount === false ? false : !snapshotByType;

    const statusText = toOptionalString(firstDefined(raw.status, raw.state))?.toLowerCase();
    const exitAt = firstDefined(raw.exit_time, raw.close_time, raw.exit_at, raw.time_close);
    const rawExitPrice = firstDefined(raw.exit_price, raw.close_price, raw.price_close, raw.close);
    let status: 'open' | 'closed' | 'cancelled';
    if (statusText === 'open' || statusText === 'pending') status = 'open';
    else if (statusText === 'cancelled' || statusText === 'canceled') status = 'cancelled';
    else if (statusText === 'closed') status = 'closed';
    else if (exitAt) status = 'closed';
    else status = 'open';
    // A snapshot is never a realized trade, regardless of its status field.
    if (!countAsTrade) status = 'open';
    // MT4 open orders send close_price = current market price; ignore it.
    const exitPrice = status === 'closed' ? rawExitPrice ?? null : null;

    const ticket = String(
      firstDefined(raw.external_id, raw.ticket, raw.deal_ticket, raw.order, raw.deal) ??
        'UNKNOWN',
    );

    return {
      ticket,
      symbol: normalizeSymbol(firstDefined(raw.symbol, raw.entry_symbol) ?? ''),
      side,
      mtType: numericType ?? 0,
      recordType,
      entryPrice: firstDefined(raw.entry_price, raw.open_price, raw.price_open, raw.open, raw.price) ?? 0,
      exitPrice,
      stopLoss: firstDefined(raw.sl, raw.stop_loss) ?? null,
      takeProfit: firstDefined(raw.tp, raw.take_profit) ?? null,
      volume: firstDefined(raw.volume, raw.lots, raw.lot) ?? 0,
      commission: Math.abs(raw.commission ?? 0),
      swap: raw.swap ?? 0,
      profit: raw.profit ?? 0,
      entryAt:
        firstDefined(raw.entry_time, raw.open_time, raw.setup_time, raw.entry_at, raw.time_open) ?? '',
      exitAt: status === 'closed' ? exitAt ?? null : null,
      status,
      timeframe: toOptionalString(raw.timeframe) ?? null,
      strategy: toOptionalString(raw.strategy) ?? null,
      comment: toOptionalString(raw.comment) ?? null,
      countAsTrade,
      raw: raw as Record<string, unknown>,
    };
  });

const mtSyncBase = z.object({
  platform: z.enum(['MT4', 'MT5']),
  account: mtAccountSnapshotSchema.default({}),
  trades: z.array(mtTradeRecordSchema).max(5000),
  generated_at: z.string().max(60).optional(),
  generatedAt: z.string().max(60).optional(),
  heartbeat: z.unknown().optional(),
});

function toPayload(raw: z.infer<typeof mtSyncBase>) {
  return {
    platform: raw.platform,
    account: raw.account,
    // Heartbeats are account snapshots and never become staged records.
    trades: raw.trades.filter((trade) => trade.recordType !== 'heartbeat'),
    generatedAt: firstDefined(raw.generated_at, raw.generatedAt),
  };
}

export const mtSyncPayloadSchema = mtSyncBase.transform(toPayload);

export const mtSyncRequestSchema = mtSyncBase
  .extend({
    preview: z.boolean().optional(),
    connection_id: z.string().uuid().optional(),
    auto_import: z.boolean().optional(),
  })
  .transform((raw) => ({
    ...toPayload(raw),
    preview: raw.preview ?? false,
    connectionId: raw.connection_id,
    autoImport: raw.auto_import ?? true,
  }));

/** Base object (before transform) so routes can .extend()/.partial() safely. */
export const tradingViewAlertBase = z
  .object({
    event_id: z.string().min(1).max(200),
    symbol: z.string().min(1).max(50),
    action: z.string().min(1).max(50),
    price: z.coerce.number().positive().finite(),
    timeframe: z.string().max(20).nullish(),
    strategy: z.string().max(200).nullish(),
    timestamp: z.union([z.string().max(60), z.number().int()]).nullish(),
    chart_url: z.string().max(2048).nullish(),
    connection_id: z.string().uuid().nullish(),
  })
  .passthrough();

export const tradingViewAlertSchema = tradingViewAlertBase.transform(
  (raw): TradingViewAlertPayload => ({
    ...raw,
    timestamp: raw.timestamp == null ? null : String(raw.timestamp),
    timeframe: raw.timeframe ?? null,
    strategy: raw.strategy ?? null,
    chart_url: raw.chart_url ?? null,
    connection_id: raw.connection_id ?? null,
  }),
);

/* ------------------------------------------------------------- MT -> journal */

export interface MtNormalizeOptions {
  platform?: MtPlatform;
  contractSizes?: Partial<Record<MarketCategory, number>>;
}

const DEFAULT_CONTRACT_SIZES: Record<MarketCategory, number> = {
  forex: 100_000,
  xauusd: 100,
  crypto: 1,
};

/**
 * Map a validated MT record to the journal's normalized trade shape.
 * `profit` is the broker-reported gross figure. When it is zero for a realized
 * trade we fall back to a price-based estimate using documented contract sizes.
 * netPnl = profit - commission - swap - fundingFee, computed with Decimal.js
 * through the trading engine (costs positive and subtracted).
 * Snapshots (count_as_trade=false) never receive P&L and never become trades.
 */
export function mtTradeToNormalized(
  raw: MtTradeRecord,
  options: MtNormalizeOptions = {},
): NormalizedTrade {
  const instrument = normalizeSymbol(raw.symbol);
  const marketCategory = marketCategoryFromSymbol(instrument);
  const contractSize =
    options.contractSizes?.[marketCategory] ?? DEFAULT_CONTRACT_SIZES[marketCategory];
  const realized =
    raw.countAsTrade && raw.recordType === 'trade' && raw.status === 'closed';
  const canDeriveGross = realized && raw.exitPrice != null && raw.exitPrice > 0;
  const grossPnl =
    raw.profit !== 0
      ? raw.profit
      : canDeriveGross
        ? computeGrossPnl({
            side: raw.side,
            entryPrice: raw.entryPrice,
            exitPrice: raw.exitPrice as number,
            lotSize: raw.volume,
            contractSize,
          })
        : 0;
  const commission = Math.abs(raw.commission);
  const swap = raw.swap;
  const fundingFee = 0;
  return {
    instrument,
    marketCategory,
    side: raw.side,
    timeframe: raw.timeframe,
    entryAt: raw.entryAt,
    exitAt: raw.exitAt,
    entryPrice: raw.entryPrice,
    stopLoss: raw.stopLoss,
    takeProfit: raw.takeProfit,
    exitPrice: raw.exitPrice,
    lotSize: raw.volume,
    contractSize,
    grossPnl: realized ? grossPnl : null,
    commission,
    swap,
    fundingFee,
    netPnl: realized ? computeNetPnl({ grossPnl, commission, swap, fundingFee }) : null,
    status: raw.status,
    strategy: raw.strategy,
    notes: raw.comment,
    externalId: raw.ticket,
    recordType: raw.recordType,
    countAsTrade: raw.countAsTrade,
  };
}
