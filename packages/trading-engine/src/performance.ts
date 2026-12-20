import type { PerformanceSummary, Trade } from '@tradelog/shared-types';
import { D, Decimal, abs, money, rate, safeDiv, sum } from './money';
import { computeNetPnl, computeRiskReward } from './pnl';

export type TradeLike = Pick<
  Trade,
  | 'id'
  | 'status'
  | 'entryAt'
  | 'exitAt'
  | 'entryPrice'
  | 'exitPrice'
  | 'stopLoss'
  | 'takeProfit'
  | 'grossPnl'
  | 'netPnl'
  | 'commission'
  | 'swap'
  | 'fundingFee'
  | 'initialRisk'
  | 'rMultiple'
>;

export function isClosed(t: Pick<Trade, 'status'>): boolean {
  return t.status === 'closed';
}

/** Winning trades / closed trades * 100. Zero denominator -> 0. */
export function winRate(wins: number, closedTrades: number): number {
  return rate(safeDiv(wins * 100, closedTrades));
}

/** Gross profit / |gross loss|. No losses + profit -> Infinity (display as ∞). */
export function profitFactor(grossProfit: number | string, grossLoss: number | string): number {
  const profit = D(grossProfit);
  const loss = abs(grossLoss);
  if (loss.isZero()) return profit.gt(0) ? Number.POSITIVE_INFINITY : 0;
  return rate(safeDiv(profit, loss));
}

/** (win rate * avg win) - (loss rate * avg loss). Rates are fractions. */
export function expectancy(
  winRatePercent: number,
  averageWin: number,
  averageLoss: number,
): number {
  const wr = D(winRatePercent).div(100);
  const lr = D(1).minus(wr);
  return money(wr.mul(D(averageWin)).minus(lr.mul(abs(averageLoss))));
}

export interface DrawdownResult {
  maxDrawdown: number;
  maxDrawdownPercent: number;
  peak: number;
  trough: number;
}

/**
 * Largest peak-to-trough decline of a balance/equity series.
 * `startingBalance` is included as the first point so an initial loss counts.
 * The result is a positive magnitude; percent is relative to the running peak.
 */
export function maxDrawdown(
  orderedNetPnls: readonly (number | string)[],
  startingBalance: number | string,
): DrawdownResult {
  let balance = D(startingBalance);
  let peak = balance;
  let maxDD = new Decimal(0);
  let maxDDPercent = new Decimal(0);
  let peakAtMax = peak;
  let troughAtMax = balance;

  for (const pnl of orderedNetPnls) {
    balance = balance.plus(D(pnl));
    if (balance.gt(peak)) peak = balance;
    const dd = peak.minus(balance);
    if (dd.gt(maxDD)) {
      maxDD = dd;
      peakAtMax = peak;
      troughAtMax = balance;
      if (peak.gt(0)) maxDDPercent = dd.div(peak).mul(100);
    }
  }
  return {
    maxDrawdown: money(maxDD),
    maxDrawdownPercent: rate(maxDDPercent),
    peak: money(peakAtMax),
    trough: money(troughAtMax),
  };
}

/** Longest run of consecutive wins or losses (chronological order). */
export function maxConsecutive(
  outcomes: readonly ('win' | 'loss' | 'break-even')[],
  target: 'win' | 'loss',
): number {
  let current = 0;
  let best = 0;
  for (const outcome of outcomes) {
    current = outcome === target ? current + 1 : 0;
    if (current > best) best = current;
  }
  return best;
}

/** Net P&L of a trade, using stored value when present, else recomputing. */
export function netPnlOf(t: TradeLike): number {
  if (t.netPnl !== null && t.netPnl !== undefined) return money(t.netPnl);
  if (t.status !== 'closed' || t.exitPrice == null) return 0;
  return computeNetPnl({
    grossPnl: t.grossPnl ?? 0,
    commission: t.commission,
    swap: t.swap,
    fundingFee: t.fundingFee,
  });
}

function tradeRR(t: TradeLike): number {
  return computeRiskReward({
    entryPrice: t.entryPrice,
    stopLoss: t.stopLoss,
    takeProfit: t.takeProfit,
  });
}

export interface SummaryOptions {
  /** Cash balance after realized P&L; defaults to initialBalance + netProfit. */
  accountBalance?: number;
  /** Sum of floating P&L on open positions, used only for equity. */
  floatingPnl?: number;
  /** Deposits/withdrawals are NOT part of trading performance. */
  externalFlows?: number;
}

/**
 * Build the full performance summary from actual trade records.
 * Open and cancelled trades are excluded from realized P&L statistics.
 */
export function computePerformanceSummary(
  trades: readonly TradeLike[],
  initialBalance: number,
  options: SummaryOptions = {},
): PerformanceSummary {
  const chronological = [...trades].sort((a, b) => {
    const ta = new Date(a.exitAt ?? a.entryAt).getTime();
    const tb = new Date(b.exitAt ?? b.entryAt).getTime();
    return ta - tb;
  });

  const closed = chronological.filter(isClosed);
  const open = trades.filter((t) => t.status === 'open');
  const cancelled = trades.filter((t) => t.status === 'cancelled');
  const netValues = closed.map(netPnlOf);
  const outcomes = netValues.map((v) => (v > 0 ? 'win' : v < 0 ? 'loss' : 'break-even')) as Array<
    'win' | 'loss' | 'break-even'
  >;

  const wins = netValues.filter((v) => v > 0);
  const losses = netValues.filter((v) => v < 0);
  const breakEven = netValues.filter((v) => v === 0).length;
  const grossProfit = money(sum(wins));
  const grossLoss = money(sum(losses)); // negative
  const totalCosts = money(
    sum(closed.map((t) => D(t.commission).plus(D(t.swap)).plus(D(t.fundingFee)))),
  );
  const netProfit = money(sum(netValues));
  const averageWin = wins.length ? money(D(grossProfit).div(wins.length)) : 0;
  const averageLoss = losses.length ? money(abs(grossLoss).div(losses.length)) : 0;
  const wr = winRate(wins.length, closed.length);
  const riskRewards = closed.map(tradeRR).filter((v) => v > 0);
  const rs = closed.map((t) => D(t.rMultiple ?? 0));
  const averageRMultiple = rs.length ? rate(sum(rs.map((r) => r.toNumber())).div(rs.length)) : 0;
  const rrSum = riskRewards.reduce((acc, v) => acc + v, 0);
  const durations = closed
    .filter((t) => t.exitAt)
    .map((t) =>
      Math.max(
        0,
        (new Date(t.exitAt as string).getTime() - new Date(t.entryAt).getTime()) / 60000,
      ),
    );

  const dd = maxDrawdown(netValues, initialBalance);
  const balance =
    options.accountBalance !== undefined
      ? money(options.accountBalance)
      : money(D(initialBalance).plus(netProfit).plus(D(options.externalFlows ?? 0)));

  return {
    initialBalance: money(initialBalance),
    balance,
    equity: money(D(balance).plus(D(options.floatingPnl ?? 0))),
    netProfit,
    grossProfit,
    grossLoss,
    totalCosts,
    totalTrades: trades.length,
    closedTrades: closed.length,
    openTrades: open.length,
    cancelledTrades: cancelled.length,
    wins: wins.length,
    losses: losses.length,
    breakEven,
    winRate: wr,
    lossRate: closed.length ? rate(D(100).minus(wr)) : 0,
    profitFactor: profitFactor(grossProfit, grossLoss),
    expectancy: expectancy(wr, averageWin, averageLoss),
    averageWin,
    averageLoss,
    averageRMultiple,
    averageRiskReward: riskRewards.length ? rate(rrSum / riskRewards.length) : 0,
    maxDrawdown: dd.maxDrawdown,
    maxDrawdownPercent: dd.maxDrawdownPercent,
    largestWin: wins.length ? Math.max(...wins) : 0,
    largestLoss: losses.length ? Math.min(...losses) : 0,
    consecutiveWins: maxConsecutive(outcomes, 'win'),
    consecutiveLosses: maxConsecutive(outcomes, 'loss'),
    averageTradeDurationMinutes: durations.length
      ? rate(durations.reduce((a, b) => a + b, 0) / durations.length)
      : 0,
  };
}
