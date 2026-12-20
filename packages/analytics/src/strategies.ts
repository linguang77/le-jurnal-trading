import type { StrategyStats, Trade } from '@tradelog/shared-types';
import { computePerformanceSummary } from '@tradelog/trading-engine';

export const DEFAULT_STRATEGIES = [
  'Price Action',
  'Support and Resistance',
  'Supply and Demand',
  'Breakout',
  'Liquidity Sweep',
  'Smart Money Concepts',
  'ICT Concepts',
  'Trend Following',
  'Scalping',
  'Swing Trading',
] as const;

export const MIN_RELIABLE_SAMPLE = 20;

export function allStrategies(trades: readonly Trade[]): string[] {
  const custom = trades
    .map((t) => t.strategy?.trim())
    .filter((s): s is string => Boolean(s));
  return [...new Set([...DEFAULT_STRATEGIES, ...custom])];
}

/**
 * Per-strategy statistics over real trades. Small samples are explicitly
 * flagged so a lucky 2-trade strategy is never called "best" with confidence.
 */
export function computeStrategyStats(
  trades: readonly Trade[],
  initialBalance: number,
  minSampleSize = MIN_RELIABLE_SAMPLE,
): StrategyStats[] {
  const names = allStrategies(trades);
  return names
    .map((strategy) => {
      const subset = trades.filter((t) => (t.strategy?.trim() || 'Unspecified') === strategy);
      if (subset.length === 0) {
        return {
          strategy,
          isCustom: !(DEFAULT_STRATEGIES as readonly string[]).includes(strategy),
          totalTrades: 0,
          closedTrades: 0,
          wins: 0,
          losses: 0,
          winRate: 0,
          netProfit: 0,
          profitFactor: 0,
          averageRMultiple: 0,
          averageRiskReward: 0,
          maxDrawdown: 0,
          sampleSize: 0,
          statisticallyReliable: false,
          reliabilityNote: 'No trades recorded for this strategy.',
        } satisfies StrategyStats;
      }
      const summary = computePerformanceSummary(subset, initialBalance);
      const reliable = summary.closedTrades >= minSampleSize;
      return {
        strategy,
        isCustom: !(DEFAULT_STRATEGIES as readonly string[]).includes(strategy),
        totalTrades: summary.totalTrades,
        closedTrades: summary.closedTrades,
        wins: summary.wins,
        losses: summary.losses,
        winRate: summary.winRate,
        netProfit: summary.netProfit,
        profitFactor: Number.isFinite(summary.profitFactor) ? summary.profitFactor : 0,
        averageRMultiple: summary.averageRMultiple,
        averageRiskReward: summary.averageRiskReward,
        maxDrawdown: summary.maxDrawdown,
        sampleSize: summary.closedTrades,
        statisticallyReliable: reliable,
        reliabilityNote: reliable
          ? `Sufficient sample (${summary.closedTrades} closed trades).`
          : `Insufficient sample (${summary.closedTrades}/${minSampleSize} closed trades) — ranking is indicative only, not statistically reliable.`,
      } satisfies StrategyStats;
    })
    .sort((a, b) => b.netProfit - a.netProfit);
}

export function bestAndWorst(stats: readonly StrategyStats[]): {
  best: StrategyStats | null;
  worst: StrategyStats | null;
} {
  const withTrades = stats.filter((s) => s.closedTrades > 0);
  if (!withTrades.length) return { best: null, worst: null };
  return { best: withTrades[0] ?? null, worst: withTrades[withTrades.length - 1] ?? null };
}
