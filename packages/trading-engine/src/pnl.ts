import type { Side, Trade } from '@tradelog/shared-types';
import { D, Decimal, abs, money, rate, safeDiv } from './money';

/**
 * SIGN CONVENTION (applies to the whole application):
 *  - Gross P&L: positive = profit, negative = loss.
 *  - commission / swap / fundingFee are POSITIVE costs and are subtracted.
 *  - initialRisk is a POSITIVE amount of account currency.
 *  - R-multiple = netPnl / initialRisk (negative = losing trade).
 *  - A trade with netPnl === 0 after cent-rounding is BREAK-EVEN.
 */

export interface PriceMoveInput {
  side: Side;
  entryPrice: number | string;
  exitPrice: number | string;
  lotSize: number | string;
  contractSize: number | string;
  /** Quote -> account currency multiplier. Defaults to 1. */
  conversionRate?: number | string | null;
  /** Explicit units override; when set, lotSize * contractSize is ignored. */
  quantity?: number | string | null;
}

/** Units of the base asset actually traded. */
export function computeUnits(input: Pick<PriceMoveInput, 'lotSize' | 'contractSize' | 'quantity'>): Decimal {
  if (input.quantity !== undefined && input.quantity !== null && input.quantity !== '') {
    return D(input.quantity).abs();
  }
  return D(input.lotSize).abs().mul(D(input.contractSize).abs());
}

/** P&L in quote currency before costs. */
export function computeGrossPnlQuote(input: PriceMoveInput): Decimal {
  const direction = input.side === 'buy' ? D(1) : D(-1);
  const move = D(input.exitPrice).minus(D(input.entryPrice));
  return direction.mul(move).mul(computeUnits(input));
}

/** Gross P&L in account currency, rounded to money precision. */
export function computeGrossPnl(input: PriceMoveInput): number {
  return money(computeGrossPnlQuote(input).mul(D(input.conversionRate ?? 1)));
}

export interface NetPnlInput {
  grossPnl: number | string;
  commission?: number | string | null;
  swap?: number | string | null;
  fundingFee?: number | string | null;
}

/**
 * Commission and funding fee are non-negative; swap may be a negative credit.
 * The signed sum is what gets subtracted from gross P&L.
 */
export function computeTotalCosts(input: Omit<NetPnlInput, 'grossPnl'>): number {
  return money(D(input.commission).plus(D(input.swap)).plus(D(input.fundingFee)));
}

export function computeNetPnl(input: NetPnlInput): number {
  return money(
    D(input.grossPnl)
      .minus(D(input.commission))
      .minus(D(input.swap))
      .minus(D(input.fundingFee)),
  );
}

/** Initial risk in account currency (always >= 0). */
export function computeInitialRisk(input: {
  entryPrice: number | string;
  stopLoss: number | string | null | undefined;
  lotSize: number | string;
  contractSize: number | string;
  conversionRate?: number | string | null;
  quantity?: number | string | null;
}): number {
  if (input.stopLoss === null || input.stopLoss === undefined || input.stopLoss === '') return 0;
  const priceDistance = abs(D(input.entryPrice).minus(D(input.stopLoss)));
  return money(priceDistance.mul(computeUnits(input)).mul(D(input.conversionRate ?? 1)));
}

/** Risk percentage of an account balance. */
export function computeRiskPercent(riskAmount: number | string, balance: number | string): number {
  return rate(safeDiv(D(riskAmount).abs().mul(100), D(balance)));
}

/** R-multiple. Returns 0 when risk is zero/unknown (never Infinity). */
export function computeRMultiple(netPnl: number | string, initialRisk: number | string): number {
  return rate(safeDiv(netPnl, initialRisk));
}

/** Planned reward-to-risk ratio from entry/SL/TP. Zero denominator -> 0. */
export function computeRiskReward(input: {
  entryPrice: number | string;
  stopLoss: number | string | null | undefined;
  takeProfit: number | string | null | undefined;
}): number {
  if (!input.stopLoss || !input.takeProfit) return 0;
  const reward = abs(D(input.takeProfit).minus(D(input.entryPrice)));
  const risk = abs(D(input.entryPrice).minus(D(input.stopLoss)));
  return rate(safeDiv(reward, risk));
}

export interface DerivedTradeMetrics {
  units: number;
  grossPnl: number;
  commission: number;
  swap: number;
  fundingFee: number;
  totalCosts: number;
  netPnl: number;
  initialRisk: number;
  riskPercent: number;
  rMultiple: number;
  riskReward: number;
  outcome: 'win' | 'loss' | 'break-even' | 'open' | 'cancelled';
}

/**
 * Recompute every financial field of a trade from its raw inputs.
 * This is the single source of truth used by web and mobile.
 */
export function computeTradeMetrics(
  trade: Pick<
    Trade,
    | 'side'
    | 'entryPrice'
    | 'exitPrice'
    | 'lotSize'
    | 'contractSize'
    | 'quantity'
    | 'stopLoss'
    | 'takeProfit'
    | 'commission'
    | 'swap'
    | 'fundingFee'
    | 'status'
    | 'riskPercent'
  >,
  contractSizeDefault: number,
  conversionRate = 1,
  accountBalance = 0,
): DerivedTradeMetrics {
  const contract = trade.contractSize ?? contractSizeDefault;
  const units = computeUnits({
    lotSize: trade.lotSize,
    contractSize: contract,
    quantity: trade.quantity,
  });
  const grossPnl =
    trade.status === 'closed' && trade.exitPrice != null
      ? computeGrossPnl({
          side: trade.side,
          entryPrice: trade.entryPrice,
          exitPrice: trade.exitPrice,
          lotSize: trade.lotSize,
          contractSize: contract,
          conversionRate,
          quantity: trade.quantity,
        })
      : 0;
  const initialRisk = computeInitialRisk({
    entryPrice: trade.entryPrice,
    stopLoss: trade.stopLoss,
    lotSize: trade.lotSize,
    contractSize: contract,
    conversionRate,
    quantity: trade.quantity,
  });
  const netPnl =
    trade.status === 'closed' && trade.exitPrice != null
      ? computeNetPnl({
          grossPnl,
          commission: trade.commission,
          swap: trade.swap,
          fundingFee: trade.fundingFee,
        })
      : 0;
  const outcome: DerivedTradeMetrics['outcome'] =
    trade.status === 'open'
      ? 'open'
      : trade.status === 'cancelled'
        ? 'cancelled'
        : netPnl > 0
          ? 'win'
          : netPnl < 0
            ? 'loss'
            : 'break-even';

  return {
    units: units.toNumber(),
    grossPnl,
    commission: money(trade.commission),
    swap: money(trade.swap),
    fundingFee: money(trade.fundingFee),
    totalCosts: computeTotalCosts({
      commission: trade.commission,
      swap: trade.swap,
      fundingFee: trade.fundingFee,
    }),
    netPnl,
    initialRisk,
    riskPercent:
      trade.riskPercent != null
        ? rate(trade.riskPercent)
        : computeRiskPercent(initialRisk, accountBalance),
    rMultiple: computeRMultiple(netPnl, initialRisk),
    riskReward: computeRiskReward({
      entryPrice: trade.entryPrice,
      stopLoss: trade.stopLoss,
      takeProfit: trade.takeProfit,
    }),
    outcome,
  };
}

/** Mark-to-market P&L for an open position (floating, never realized). */
export function computeFloatingPnl(
  input: Omit<PriceMoveInput, 'exitPrice'> & { currentPrice: number | string },
): { unrealizedGross: number; unrealizedNet: number; conversionRate: number } {
  const conversion = D(input.conversionRate ?? 1);
  const gross = computeGrossPnl({
    ...input,
    exitPrice: input.currentPrice,
    conversionRate: conversion.toNumber(),
  });
  return {
    unrealizedGross: gross,
    unrealizedNet: computeNetPnl({ grossPnl: gross, commission: 0, swap: 0, fundingFee: 0 }),
    conversionRate: conversion.toNumber(),
  };
}
