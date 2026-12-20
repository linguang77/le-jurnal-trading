import type { RiskSnapshot, Trade, TradingAccount, TradingRules } from '@tradelog/shared-types';
import { computePerformanceSummary, money } from '@tradelog/trading-engine';
import { buildEquityCurve, closedTrades } from './series';
import { toISODate } from './filters';

export interface RiskSnapshotInput {
  trades: readonly Trade[];
  account: TradingAccount;
  rules: TradingRules;
  /** Floating P&L on open positions. */
  floatingPnl?: number;
  now?: Date;
}

/**
 * Read-only risk monitor. It NEVER places or modifies trades — it only warns.
 */
export function computeRiskSnapshot({
  trades,
  account,
  rules,
  floatingPnl = 0,
  now = new Date(),
}: RiskSnapshotInput): RiskSnapshot {
  const warnings: string[] = [];
  const open = trades.filter((t) => t.status === 'open');
  const openRiskExposure = money(open.reduce((sum, t) => sum + (t.initialRisk ?? 0), 0));
  const balance = account.balance > 0 ? account.balance : account.initialBalance;
  const openRiskPercent = balance > 0 ? money((openRiskExposure / balance) * 100) : 0;

  const today = toISODate(now);
  const dailyPnl = money(
    closedTrades(trades)
      .filter((t) => toISODate(new Date(t.exitAt ?? t.entryAt)) === today)
      .reduce((sum, t) => sum + (t.netPnl ?? 0), 0),
  );

  const summary = computePerformanceSummary(trades, account.initialBalance, {
    accountBalance: account.balance,
    floatingPnl,
  });
  const curve = buildEquityCurve(trades, account.initialBalance, floatingPnl);
  const currentDrawdown = curve.length ? curve[curve.length - 1]!.drawdown : 0;

  const chronological = closedTrades(trades).sort(
    (a, b) => new Date(a.exitAt ?? a.entryAt).getTime() - new Date(b.exitAt ?? b.entryAt).getTime(),
  );
  let currentLossStreak = 0;
  for (let i = chronological.length - 1; i >= 0; i -= 1) {
    if ((chronological[i]?.netPnl ?? 0) < 0) currentLossStreak += 1;
    else break;
  }

  const dailyLossLimit = money((rules.maxDailyLossPercent / 100) * balance);
  const dailyProfitTarget = money((rules.maxDailyProfitTargetPercent / 100) * balance);
  const drawdownLimit = money((rules.maxDrawdownPercent / 100) * balance);

  const lossLimitBreached = dailyPnl <= -dailyLossLimit;
  const profitTargetReached = dailyPnl >= dailyProfitTarget && dailyProfitTarget > 0;
  const drawdownBreached = currentDrawdown >= drawdownLimit && drawdownLimit > 0;
  const consecutiveLossBreached = currentLossStreak >= rules.maxConsecutiveLosses;

  if (lossLimitBreached) warnings.push(`Daily loss limit breached (${dailyPnl} / -${dailyLossLimit}). Stop trading for the day.`);
  if (profitTargetReached) warnings.push('Daily profit target reached — consider stopping for the day.');
  if (drawdownBreached) warnings.push('Maximum drawdown limit breached. Review risk rules before continuing.');
  if (consecutiveLossBreached) warnings.push(`${currentLossStreak} consecutive losses — revenge-trading risk. Take a break.`);
  if (openRiskPercent > rules.maxTotalOpenRiskPercent) {
    warnings.push(`Open risk ${openRiskPercent}% exceeds limit ${rules.maxTotalOpenRiskPercent}%.`);
  }
  if (rules.requireStopLoss && open.some((t) => !t.stopLoss)) {
    warnings.push('One or more open trades have no stop loss.');
  }
  if (summary.maxDrawdownPercent > rules.maxDrawdownPercent) {
    warnings.push('Historical drawdown exceeded your configured maximum.');
  }

  return {
    openRiskExposure,
    openRiskPercent,
    dailyPnl,
    dailyLossLimit,
    dailyProfitTarget,
    lossLimitBreached,
    profitTargetReached,
    maxDrawdown: summary.maxDrawdown,
    currentDrawdown: money(currentDrawdown),
    drawdownLimit,
    drawdownBreached,
    consecutiveLosses: currentLossStreak,
    consecutiveLossLimit: rules.maxConsecutiveLosses,
    consecutiveLossBreached,
    warnings,
  };
}
