import Decimal from 'decimal.js';
import { MONEY_DECIMALS, RATE_DECIMALS } from '@tradelog/shared-types';

/**
 * All arithmetic in the engine goes through Decimal.js. JavaScript floats are
 * only used at the very last boundary when a value is returned to the UI.
 */
Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export type Numeric = number | string | Decimal | null | undefined;

export function D(value: Numeric): Decimal {
  if (value === null || value === undefined || value === '') return new Decimal(0);
  if (value instanceof Decimal) return value;
  try {
    const d = new Decimal(value);
    return d.isFinite() ? d : new Decimal(0);
  } catch {
    return new Decimal(0);
  }
}

/** Division that never produces Infinity/NaN — a zero denominator yields 0. */
export function safeDiv(numerator: Numeric, denominator: Numeric): Decimal {
  const den = D(denominator);
  if (den.isZero()) return new Decimal(0);
  return D(numerator).div(den);
}

/** Money leaves the engine rounded to cents (configurable). */
export function money(value: Numeric, decimals = MONEY_DECIMALS): number {
  return D(value).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toNumber();
}

/** Ratios, lot sizes and prices keep higher precision. */
export function rate(value: Numeric, decimals = RATE_DECIMALS): number {
  return D(value).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toNumber();
}

export function abs(value: Numeric): Decimal {
  return D(value).abs();
}

/** Sum an array without accumulating float error. */
export function sum(values: readonly Numeric[]): Decimal {
  return values.reduce<Decimal>((acc, v) => acc.plus(D(v)), new Decimal(0));
}

/** True when a value is zero after financial rounding (break-even tolerance). */
export function isFinancialZero(value: Numeric, decimals = MONEY_DECIMALS): boolean {
  return D(value).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).isZero();
}

export { Decimal };
