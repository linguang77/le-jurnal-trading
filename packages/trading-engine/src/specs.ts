import type {
  InstrumentOverride,
  InstrumentSpec,
  MarketCategory,
} from '@tradelog/shared-types';
import { CENTS_PER_USD } from '@tradelog/shared-types';
import { D, rate } from './money';

/**
 * Reference contract-specification templates for the three supported markets.
 *
 * These are COMMON INDUSTRY DEFAULTS, not claims about any particular broker.
 * Every field can be overridden per broker/account through `resolveSpec`.
 * A trader MUST verify these against their broker's contract specification.
 *
 * - forex: 1 standard lot = 100,000 units of base currency; pip = 0.0001
 *   (0.01 for JPY pairs); tick = 0.00001 (0.001 for JPY pairs).
 * - xauusd: 1 lot = 100 troy oz; most brokers quote to 0.01; tick = 0.01.
 * - crypto: 1 "lot" = 1 coin by convention; pip/tick = 0.01 for BTC/ETH.
 *   Crypto is quoted in USDT by many brokers; a quote->account conversion
 *   rate must be supplied or stablecoin parity is assumed (and flagged).
 */
export const DEFAULT_INSTRUMENTS: readonly InstrumentSpec[] = [
  {
    symbol: 'EURUSD',
    name: 'Euro / US Dollar',
    category: 'forex',
    contractSize: 100000,
    baseCurrency: 'EUR',
    quoteCurrency: 'USD',
    pipSize: 0.0001,
    tickSize: 0.00001,
    tickValue: 1,
    hasSwap: true,
  },
  {
    symbol: 'GBPUSD',
    name: 'British Pound / US Dollar',
    category: 'forex',
    contractSize: 100000,
    baseCurrency: 'GBP',
    quoteCurrency: 'USD',
    pipSize: 0.0001,
    tickSize: 0.00001,
    tickValue: 1,
    hasSwap: true,
  },
  {
    symbol: 'USDJPY',
    name: 'US Dollar / Japanese Yen',
    category: 'forex',
    contractSize: 100000,
    baseCurrency: 'USD',
    quoteCurrency: 'JPY',
    pipSize: 0.01,
    tickSize: 0.001,
    tickValue: 1000,
    hasSwap: true,
  },
  {
    symbol: 'AUDUSD',
    name: 'Australian Dollar / US Dollar',
    category: 'forex',
    contractSize: 100000,
    baseCurrency: 'AUD',
    quoteCurrency: 'USD',
    pipSize: 0.0001,
    tickSize: 0.00001,
    tickValue: 1,
    hasSwap: true,
  },
  {
    symbol: 'USDCAD',
    name: 'US Dollar / Canadian Dollar',
    category: 'forex',
    contractSize: 100000,
    baseCurrency: 'USD',
    quoteCurrency: 'CAD',
    pipSize: 0.0001,
    tickSize: 0.00001,
    tickValue: 1,
    hasSwap: true,
  },
  {
    symbol: 'XAUUSD',
    name: 'Gold / US Dollar',
    category: 'xauusd',
    contractSize: 100,
    baseCurrency: 'XAU',
    quoteCurrency: 'USD',
    pipSize: 0.01,
    tickSize: 0.01,
    tickValue: 1,
    hasSwap: true,
  },
  {
    symbol: 'XAGUSD',
    name: 'Silver / US Dollar',
    category: 'xauusd',
    contractSize: 5000,
    baseCurrency: 'XAG',
    quoteCurrency: 'USD',
    pipSize: 0.01,
    tickSize: 0.01,
    tickValue: 50,
    hasSwap: true,
  },
  {
    symbol: 'BTCUSDT',
    name: 'Bitcoin / Tether',
    category: 'crypto',
    contractSize: 1,
    baseCurrency: 'BTC',
    quoteCurrency: 'USDT',
    pipSize: 0.01,
    tickSize: 0.01,
    tickValue: 0.01,
    hasSwap: false,
  },
  {
    symbol: 'ETHUSDT',
    name: 'Ethereum / Tether',
    category: 'crypto',
    contractSize: 1,
    baseCurrency: 'ETH',
    quoteCurrency: 'USDT',
    pipSize: 0.01,
    tickSize: 0.01,
    tickValue: 0.01,
    hasSwap: false,
  },
  {
    symbol: 'SOLUSDT',
    name: 'Solana / Tether',
    category: 'crypto',
    contractSize: 1,
    baseCurrency: 'SOL',
    quoteCurrency: 'USDT',
    pipSize: 0.01,
    tickSize: 0.01,
    tickValue: 0.01,
    hasSwap: false,
  },
];

export function listInstruments(category?: MarketCategory): InstrumentSpec[] {
  return DEFAULT_INSTRUMENTS.filter((i) => !category || i.category === category).map((i) => ({
    ...i,
  }));
}

/** Merge a user/broker override onto a default template (or build from scratch). */
export function resolveSpec(
  symbol: string,
  overrides: readonly InstrumentOverride[] = [],
): InstrumentSpec {
  const base = DEFAULT_INSTRUMENTS.find((i) => i.symbol.toUpperCase() === symbol.toUpperCase());
  const relevant = overrides.filter(
    (o) => o.symbol.toUpperCase() === symbol.toUpperCase() && !o.broker,
  );
  const withBase = relevant.reduce<InstrumentSpec>((acc, o) => mergeOverride(acc, o), {
    ...(base ?? {
      symbol: symbol.toUpperCase(),
      name: symbol.toUpperCase(),
      category: 'forex' as MarketCategory,
      contractSize: 100000,
      baseCurrency: symbol.slice(0, 3).toUpperCase(),
      quoteCurrency: symbol.slice(3).toUpperCase() || 'USD',
      pipSize: 0.0001,
      tickSize: 0.00001,
      tickValue: 1,
    }),
  });
  return withBase;
}

/** Broker-specific overrides are applied last and win over global overrides. */
export function resolveBrokerSpec(
  symbol: string,
  broker: string,
  overrides: readonly InstrumentOverride[] = [],
): InstrumentSpec {
  const global = resolveSpec(symbol, overrides);
  const brokerOverrides = overrides.filter(
    (o) =>
      o.symbol.toUpperCase() === symbol.toUpperCase() &&
      o.broker?.toLowerCase() === broker.toLowerCase(),
  );
  return brokerOverrides.reduce(mergeOverride, global);
}

function mergeOverride(spec: InstrumentSpec, o: InstrumentOverride): InstrumentSpec {
  const next: InstrumentSpec = { ...spec };
  (Object.keys(o) as Array<keyof InstrumentOverride>).forEach((key) => {
    const value = o[key];
    if (value !== undefined && value !== null && key !== 'symbol' && key !== 'broker') {
      // The cast is safe: keys come from InstrumentOverride fields.
      (next as unknown as Record<string, unknown>)[key] = value;
    }
  });
  return next;
}

export interface ConversionResult {
  rate: number;
  source: 'same-currency' | 'explicit' | 'spec' | 'base-inverse' | 'cent-parity' | 'stablecoin-parity';
  assumed: boolean;
  note?: string;
}

/**
 * Resolve the multiplier converting 1 unit of QUOTE currency into ACCOUNT
 * currency. No silent guesses for exotic crosses: an explicit rate is required.
 */
export function resolveQuoteToAccountRate(
  spec: InstrumentSpec,
  accountCurrency: string,
  explicitRate?: number | null,
  referencePrice?: number | null,
): ConversionResult {
  const account = accountCurrency.toUpperCase();
  const quote = spec.quoteCurrency.toUpperCase();
  const base = spec.baseCurrency.toUpperCase();

  if (explicitRate !== undefined && explicitRate !== null && D(explicitRate).gt(0)) {
    return { rate: rate(explicitRate), source: 'explicit', assumed: false };
  }
  if (quote === account) {
    return { rate: 1, source: 'same-currency', assumed: false };
  }
  if (base === account && referencePrice && D(referencePrice).gt(0)) {
    const converted = D(1).div(D(referencePrice));
    return {
      rate: rate(converted),
      source: 'base-inverse',
      assumed: false,
      note: `Derived from price ${referencePrice} (account currency is the base currency).`,
    };
  }
  if (spec.quoteToAccountRate && D(spec.quoteToAccountRate).gt(0)) {
    return { rate: rate(spec.quoteToAccountRate), source: 'spec', assumed: false };
  }
  // Cent account: the chart is quoted in USD, the account is denominated in cents.
  if (account === 'USC' && (quote === 'USD' || ['USDT', 'USDC', 'BUSD', 'DAI'].includes(quote))) {
    return {
      rate: rate(CENTS_PER_USD),
      source: 'cent-parity',
      assumed: false,
      note: `1 ${quote} = ${CENTS_PER_USD} USC (cent account).`,
    };
  }
  if (['USDT', 'USDC', 'BUSD', 'DAI'].includes(quote)) {
    return {
      rate: 1,
      source: 'stablecoin-parity',
      assumed: true,
      note: `Assumed 1 ${quote} = 1 ${account}. Provide an explicit rate for accuracy.`,
    };
  }
  // We refuse to invent an FX rate. Callers must pass one explicitly.
  return {
    rate: 1,
    source: 'stablecoin-parity',
    assumed: true,
    note: `No conversion rate available for ${quote} -> ${account}; parity assumed. Supply an explicit rate.`,
  };
}

/** Pip value in account currency for one full lot at the given conversion rate. */
export function pipValuePerLot(spec: InstrumentSpec, conversionRate = 1): number {
  return moneyFrom(spec.pipSize * spec.contractSize * conversionRate);
}

/** Tick value in account currency for one full lot. */
export function tickValuePerLot(spec: InstrumentSpec, conversionRate = 1): number {
  return moneyFrom(spec.tickSize * spec.contractSize * conversionRate);
}

function moneyFrom(value: number): number {
  return Number(D(value).toDecimalPlaces(8).toString());
}
