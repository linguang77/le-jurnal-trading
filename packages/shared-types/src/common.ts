/** A UUID v4 as stored by PostgreSQL. */
export type UUID = string;

/** ISO-8601 timestamp, e.g. `2026-01-15T09:30:00.000Z`. */
export type ISOTimestamp = string;

/** Calendar date in ISO format `YYYY-MM-DD` (no timezone). */
export type ISODate = string;

/** ISO-4217 currency code (uppercase), e.g. `USD`, `EUR`, `JPY`. */
export type CurrencyCode = string;

/** Money is rounded to this many decimals before it leaves the engine. */
export const MONEY_DECIMALS = 2;
/** Rates/lot sizes keep more precision. */
export const RATE_DECIMALS = 8;

/** Supported market categories. Custom categories are not accepted by validation. */
export const MARKET_CATEGORIES = ['forex', 'xauusd', 'crypto'] as const;
export type MarketCategory = (typeof MARKET_CATEGORIES)[number];

export const SIDES = ['buy', 'sell'] as const;
export type Side = (typeof SIDES)[number];

export const TRADE_STATUSES = ['open', 'closed', 'cancelled'] as const;
export type TradeStatus = (typeof TRADE_STATUSES)[number];

/** Common broker timeframes. Custom values are allowed by the trade schema. */
export const TIMEFRAMES = [
  'M1',
  'M5',
  'M15',
  'M30',
  'H1',
  'H2',
  'H4',
  'H8',
  'D1',
  'W1',
  'MN1',
] as const;
export type Timeframe = (typeof TIMEFRAMES)[number];

export const TRADING_SESSIONS = [
  'asian',
  'london',
  'new_york',
  'london_new_york',
  'off_hours',
] as const;
export type TradingSession = (typeof TRADING_SESSIONS)[number];

export const MARKET_CONDITIONS = [
  'trending_up',
  'trending_down',
  'ranging',
  'volatile',
  'low_volatility',
  'news_event',
] as const;
export type MarketCondition = (typeof MARKET_CONDITIONS)[number];

export const EMOTIONAL_CONDITIONS = [
  'calm',
  'focused',
  'confident',
  'neutral',
  'anxious',
  'fearful',
  'greedy',
  'frustrated',
  'revenge',
  'overconfident',
] as const;
export type EmotionalCondition = (typeof EMOTIONAL_CONDITIONS)[number];

/** Dashboard date presets. */
export const DATE_PRESETS = [
  'today',
  'week',
  'month',
  '3months',
  '6months',
  'year',
  'all',
  'custom',
] as const;
export type DatePreset = (typeof DATE_PRESETS)[number];

export interface DateRange {
  from: ISODate;
  to: ISODate;
  preset: DatePreset;
}
