import type { AiReportPayload, Trade } from '@tradelog/shared-types';
import { computePerformanceSummary } from '@tradelog/trading-engine';
import { allStrategies, bestAndWorst, computeStrategyStats, groupBy } from '@tradelog/analytics';
import { formatMoney, formatPercent } from '@tradelog/ui';

export interface AnalysisInput {
  trades: readonly Trade[];
  period: AiReportPayload['period'];
  initialBalance: number;
  accountBalance: number;
  periodLabel: string;
}

/**
 * Deterministic, evidence-based analyst used as the local baseline and as the
 * fallback when no LLM API key is configured. It only uses records passed in.
 * It never invents trades, emotions or outcomes, and never guarantees profit.
 */
export function analyzeLocal({
  trades,
  period,
  initialBalance,
  accountBalance,
  periodLabel,
}: AnalysisInput): AiReportPayload {
  const closed = trades.filter((t) => t.status === 'closed');
  const summary = computePerformanceSummary(trades, initialBalance, { accountBalance });
  const mistakes: AiReportPayload['mistakes'] = [];

  // Overtrading: more than 6 closed trades on an average active day.
  const activeDays = new Set(closed.map((t) => (t.exitAt ?? t.entryAt).slice(0, 10)));
  const tradesPerDay = activeDays.size ? closed.length / activeDays.size : 0;
  if (tradesPerDay > 6) {
    mistakes.push({
      type: 'Overtrading',
      evidence: `${closed.length} closed trades across ${activeDays.size} active days (${tradesPerDay.toFixed(1)}/day).`,
      recommendation: 'Cap the number of trades per day in your trading plan and review the days with the most trades.',
    });
  }

  // Revenge trading: 3+ losses in a day followed by a larger-size trade within 45 minutes.
  const byDay = new Map<string, Trade[]>();
  closed.forEach((t) => {
    const key = (t.exitAt ?? t.entryAt).slice(0, 10);
    byDay.set(key, [...(byDay.get(key) ?? []), t]);
  });
  let revengeCount = 0;
  byDay.forEach((dayTrades) => {
    const sorted = [...dayTrades].sort((a, b) => a.entryAt.localeCompare(b.entryAt));
    let consecutiveLosses = 0;
    sorted.forEach((t, i) => {
      const net = t.netPnl ?? 0;
      if (net < 0) consecutiveLosses += 1;
      else consecutiveLosses = 0;
      const prev = sorted[i - 1];
      if (
        consecutiveLosses >= 3 &&
        prev &&
        net < 0 &&
        new Date(t.entryAt).getTime() - new Date(prev.exitAt ?? prev.entryAt).getTime() < 45 * 60000 &&
        t.lotSize > (prev.lotSize ?? 0)
      ) {
        revengeCount += 1;
      }
    });
  });
  if (revengeCount > 0) {
    mistakes.push({
      type: 'Revenge trading pattern',
      evidence: `${revengeCount} sequence(s) of 3+ losses followed within 45 minutes by a larger-size losing trade.`,
      recommendation: 'After three losses, stop for the day. Use a hard daily loss limit.',
    });
  }

  // Excessive risk: planned risk > 2% of the account, from recorded initialRisk/riskPercent.
  const highRisk = closed.filter((t) => (t.riskPercent ?? 0) > 2 || (t.initialRisk ?? 0) > accountBalance * 0.02);
  if (highRisk.length) {
    mistakes.push({
      type: 'Excessive risk per trade',
      evidence: `${highRisk.length}/${closed.length} closed trades recorded more than 2% account risk.`,
      recommendation: 'Reduce risk per trade to 1–2% and use the position-size calculator before entry.',
    });
  }

  const noStop = closed.filter((t) => !t.stopLoss);
  if (noStop.length) {
    mistakes.push({
      type: 'Poor stop-loss placement',
      evidence: `${noStop.length} closed trades have no recorded stop loss.`,
      recommendation: 'Record a stop loss for every trade; undefined risk makes R-multiples unreliable.',
    });
  }

  const premature = closed.filter((t) => (t.rMultiple ?? 0) > 0 && (t.rMultiple ?? 0) < 0.5 && (t.takeProfit != null));
  if (premature.length > 2) {
    mistakes.push({
      type: 'Premature exits',
      evidence: `${premature.length} winning trades closed below 0.5R despite a recorded take-profit target.`,
      recommendation: 'Review exit rules: let winners reach at least the planned 1R where market structure allows.',
    });
  }

  const noPlan = closed.filter((t) => !t.strategy?.trim());
  if (noPlan.length) {
    mistakes.push({
      type: 'Trading outside the plan',
      evidence: `${noPlan.length} closed trades have no strategy recorded.`,
      recommendation: 'Tag every trade with a strategy so performance can be evaluated by setup.',
    });
  }

  // Psychological correlation — only on recorded emotional states.
  const emotional = groupBy(closed, (t) => t.emotionalCondition ?? 'Unspecified');
  const negativeStates = emotional.filter((e) => ['revenge', 'frustrated', 'anxious', 'fearful', 'greedy'].includes(e.key));
  const negativePnl = negativeStates.reduce((s, e) => s + e.pnl, 0);
  if (negativeStates.length && negativePnl < 0) {
    mistakes.push({
      type: 'Psychology drag',
      evidence: `Recorded negative emotional states (${negativeStates.map((e) => `${e.key}: ${e.trades} trades`).join(', ')}) produced ${formatMoney(negativePnl)} net.`,
      recommendation: 'Avoid trading while in these recorded states; add a pre-trade checklist.',
    });
  }

  const strategies = computeStrategyStats(trades, initialBalance);
  const { best, worst } = bestAndWorst(strategies);
  const instruments = groupBy(closed, (t) => t.instrument);
  const sessions = groupBy(closed, (t) => t.session ?? 'Unspecified');
  const strengths: string[] = [];
  const weaknesses: string[] = [];

  if (summary.winRate >= 50) strengths.push(`Win rate is ${formatPercent(summary.winRate)} across ${summary.closedTrades} closed trades.`);
  else weaknesses.push(`Win rate is ${formatPercent(summary.winRate)}; entry quality needs review.`);
  if (summary.profitFactor > 1.5 && Number.isFinite(summary.profitFactor))
    strengths.push(`Profit factor ${summary.profitFactor.toFixed(2)} shows gross wins exceed gross losses.`);
  else weaknesses.push(`Profit factor ${formatProfitFactor(summary.profitFactor)} is below the 1.5 reference.`);
  if (summary.expectancy > 0) strengths.push(`Expectancy is positive at ${formatMoney(summary.expectancy)} per trade.`);
  else weaknesses.push(`Expectancy is ${formatMoney(summary.expectancy)} per trade — the current edge is negative.`);
  if (summary.averageRMultiple > 0) strengths.push(`Average R-multiple is ${summary.averageRMultiple.toFixed(2)}R.`);
  else weaknesses.push(`Average R-multiple is ${summary.averageRMultiple.toFixed(2)}R.`);
  if (summary.maxDrawdownPercent > 10)
    weaknesses.push(`Historical max drawdown reached ${formatPercent(summary.maxDrawdownPercent)} of peak balance.`);

  const recommendations: string[] = [
    `Keep a sample size of at least 20 closed trades per strategy before judging it (current largest: ${Math.max(0, ...strategies.map((s) => s.sampleSize))}).`,
    'Review the trades behind each detected mistake using the trade list, then adjust your written trading plan.',
    'Track risk percent and emotional state consistently so future analysis has better evidence.',
  ];
  if (best?.statisticallyReliable) recommendations.push(`${best.strategy} has ${best.sampleSize} closed trades — evaluate whether its rules can be repeated.`);
  if (worst?.statisticallyReliable) recommendations.push(`${worst.strategy} has ${worst.sampleSize} closed trades but a net result of ${formatMoney(worst.netProfit)} — pause or revise it.`);

  const sampleSize = closed.length;
  const confidenceNotes: string[] = [
    `Analysis used ${sampleSize} closed trades out of ${trades.length} total records for ${periodLabel}.`,
    'Open positions are excluded from realized performance and no unrecorded emotions are assumed.',
  ];
  if (sampleSize < 20) confidenceNotes.push('Sample size is below 20 closed trades: conclusions are directional only and not statistically reliable.');
  if (sampleSize < 5) confidenceNotes.push('Very small sample: treat all findings as anecdotal.');
  confidenceNotes.push('Past performance does not guarantee future results.');

  const hash = simpleHash(closed.map((t) => t.id).join('|'));
  return {
    period,
    summary: `Across ${sampleSize} closed trades in ${periodLabel}, net P&L was ${formatMoney(summary.netProfit)} with a ${formatPercent(summary.winRate)} win rate and ${formatProfitFactor(summary.profitFactor)} profit factor. ${mistakes.length} evidence-based improvement areas were identified.`,
    performance: {
      net_profit: summary.netProfit,
      win_rate: summary.winRate,
      profit_factor: Number.isFinite(summary.profitFactor) ? summary.profitFactor : -1,
      expectancy: summary.expectancy,
      max_drawdown: summary.maxDrawdown,
      average_r_multiple: summary.averageRMultiple,
      average_risk_reward: summary.averageRiskReward,
      closed_trades: summary.closedTrades,
      open_trades: summary.openTrades,
      best_strategy: best?.strategy ?? 'none',
      worst_strategy: worst?.strategy ?? 'none',
      top_instrument: instruments[0]?.label ?? 'none',
      top_session: sessions[0]?.label ?? 'none',
      strategies_evaluated: allStrategies(trades).length,
    },
    strengths,
    weaknesses,
    mistakes,
    recommendations,
    sample_size: sampleSize,
    confidence_notes: confidenceNotes,
    data_fingerprint: {
      tradeIds: [hash],
      tradeCount: sampleSize,
      generatedAt: new Date().toISOString(),
    },
  };
}

function formatProfitFactor(value: number): string {
  return Number.isFinite(value) ? value.toFixed(2) : '∞';
}

function simpleHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
