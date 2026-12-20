import { D, Decimal, abs, money, rate, safeDiv } from './money';
import { computeRiskReward } from './pnl';

export interface PositionSizeInput {
  accountBalance: number | string;
  /** Either riskPercent or riskAmount must be provided. */
  riskPercent?: number | string | null;
  riskAmount?: number | string | null;
  entryPrice: number | string;
  stopLoss: number | string;
  takeProfit?: number | string | null;
  contractSize: number | string;
  /** Quote -> account currency conversion rate. */
  conversionRate?: number | string | null;
  /** Broker lot step (e.g. 0.01 for mini lots). Defaults to 0.01. */
  lotStep?: number | string | null;
  lotPrecision?: number | null;
  pipSize?: number | string | null;
  tickSize?: number | string | null;
}

export interface PositionSizeResult {
  riskAmount: number;
  riskPercent: number;
  priceDistance: number;
  riskPerLot: number;
  lotSize: number;
  units: number;
  actualRisk: number;
  actualRiskPercent: number;
  pipValue: number;
  tickValue: number;
  rewardPerLot: number;
  riskReward: number;
  marginRequired: number;
  warnings: string[];
}

/**
 * Lot-size calculator. Risk is defined by the stop-loss distance, never by a
 * universal pip value. Works for forex, XAUUSD and crypto through the supplied
 * contract specification and conversion rate.
 */
export function calculatePositionSize(input: PositionSizeInput): PositionSizeResult {
  const warnings: string[] = [];
  const balance = D(input.accountBalance);
  const hasRiskAmount = input.riskAmount !== null && input.riskAmount !== undefined && input.riskAmount !== '';
  const hasRiskPercent = input.riskPercent !== null && input.riskPercent !== undefined && input.riskPercent !== '';

  let riskAmount: Decimal;
  if (hasRiskAmount) {
    riskAmount = abs(D(input.riskAmount));
  } else if (hasRiskPercent) {
    riskAmount = balance.mul(abs(D(input.riskPercent))).div(100);
  } else {
    riskAmount = new Decimal(0);
    warnings.push('No risk amount or risk percentage supplied.');
  }

  const entry = D(input.entryPrice);
  const stop = D(input.stopLoss);
  const priceDistance = abs(entry.minus(stop));
  if (priceDistance.isZero()) {
    warnings.push('Stop loss equals entry price; position size cannot be calculated.');
  }

  const conversion = D(input.conversionRate ?? 1);
  if (conversion.lte(0)) warnings.push('Non-positive conversion rate forced to 1.');
  const effectiveConversion = conversion.gt(0) ? conversion : D(1);
  const contract = abs(D(input.contractSize));
  const riskPerLot = priceDistance.mul(contract).mul(effectiveConversion);

  const step = D(input.lotStep || 0.01).abs();
  const precision = input.lotPrecision ?? 2;
  const rawLots = riskPerLot.gt(0) ? riskAmount.div(riskPerLot) : new Decimal(0);
  // Always round DOWN: never take more risk than allowed.
  const lots = step.gt(0) ? rawLots.div(step).floor().mul(step) : rawLots.floor();

  const actualRisk = lots.mul(riskPerLot);
  const rewardPerLot = input.takeProfit
    ? abs(D(input.takeProfit).minus(entry)).mul(contract).mul(effectiveConversion)
    : new Decimal(0);

  if (balance.gt(0) && riskAmount.div(balance).mul(100).gt(5)) {
    warnings.push('Risk per trade exceeds 5% of account balance — high risk.');
  }
  if (lots.lte(0)) warnings.push('Calculated lot size is zero; widen the stop or increase risk.');
  if (!input.stopLoss) warnings.push('A stop loss is required for position sizing.');

  return {
    riskAmount: money(riskAmount),
    riskPercent: hasRiskPercent ? rate(input.riskPercent as number | string) : rate(safeDiv(riskAmount.mul(100), balance)),
    priceDistance: rate(priceDistance),
    riskPerLot: money(riskPerLot),
    lotSize: rate(lots.toDecimalPlaces(precision, Decimal.ROUND_DOWN)),
    units: rate(lots.mul(contract)),
    actualRisk: money(actualRisk),
    actualRiskPercent: rate(safeDiv(actualRisk.mul(100), balance)),
    pipValue: money(D(input.pipSize || 0).mul(contract).mul(effectiveConversion)),
    tickValue: rate(D(input.tickSize || 0).mul(contract).mul(effectiveConversion)),
    rewardPerLot: money(rewardPerLot),
    riskReward: rewardPerLot.gt(0) ? rate(safeDiv(rewardPerLot, riskPerLot)) : 0,
    marginRequired: 0,
    warnings,
  };
}

/** How much account balance is needed to keep a planned trade within a risk %. */
export function requiredBalanceForRisk(
  riskAmount: number | string,
  maxRiskPercent: number | string,
): number {
  const pct = D(maxRiskPercent);
  if (pct.lte(0)) return 0;
  return money(safeDiv(D(riskAmount).mul(100), pct));
}

/** Risk percentage helper with zero-safe denominator. */
export function riskPercentage(riskAmount: number | string, balance: number | string): number {
  return rate(safeDiv(abs(D(riskAmount)).mul(100), D(balance)));
}

export { computeRiskReward };
