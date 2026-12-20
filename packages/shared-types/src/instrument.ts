import type { CurrencyCode, MarketCategory } from './common';

/**
 * Contract specification for one instrument at one broker.
 *
 * IMPORTANT: these are *templates*, not broker facts. A trader must verify
 * every number against their own broker's contract specification sheet and may
 * override any field per account/broker. The engine never guesses a spec.
 *
 * Definitions used consistently across the engine:
 * - `contractSize`: units of the base asset per 1.00 lot.
 * - `pipSize`: price increment called a "pip" for this instrument.
 * - `tickSize`: smallest price increment quoted by the broker.
 * - `tickValue`: P&L in QUOTE currency for a price move of `tickSize` on
 *   `contractSize` units (1 lot). Used for crypto/XAUUSD where "pip" is not
 *   meaningful. Forex pip value is derived, not stored.
 * - `quoteToAccountRate`: multiplier converting quote currency into the
 *   account currency (e.g. 1 EUR = 1.09 USD -> 1.09 when account is USD).
 */
export interface InstrumentSpec {
  symbol: string;
  name: string;
  category: MarketCategory;
  broker?: string;
  contractSize: number;
  baseCurrency: CurrencyCode;
  quoteCurrency: CurrencyCode;
  pipSize: number;
  tickSize: number;
  tickValue: number;
  quoteToAccountRate?: number;
  /** Fraction of notional required as margin, e.g. 0.01 for 1:100. */
  marginRate?: number;
  /** Whether the instrument pays/holds financing (swaps) on open positions. */
  hasSwap?: boolean;
}

/** A user-created override keyed by broker + symbol. */
export interface InstrumentOverride
  extends Partial<Omit<InstrumentSpec, 'symbol' | 'category'>> {
  symbol: string;
  broker?: string;
  category?: MarketCategory;
}
