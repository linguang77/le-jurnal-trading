import { describe, expect, it } from 'vitest';
import type { Trade } from '@tradelog/shared-types';
import { createDemoDataset } from './demo';
import { buildCalendar, dailyPnl, monthlyPnl, groupBy } from './series';
import { filterByRange, resolvePreset } from './filters';
import { MIN_RELIABLE_SAMPLE, bestAndWorst, computeStrategyStats } from './strategies';
import { computeRiskSnapshot } from './risk';

const dataset = createDemoDataset();

describe('analytics', () => {
  it('builds deterministic demo data with open positions', () => {
    expect(dataset.trades.length).toBe(148);
    expect(dataset.trades.filter((t) => t.status === 'open')).toHaveLength(2);
    expect(dataset.trades.every((t) => t.userId === dataset.account.userId)).toBe(true);
  });

  it('converts JPY quote P&L into the USD account currency', () => {
    const jpy = dataset.trades.filter((t) => t.instrument === 'USDJPY' && t.status === 'closed');
    expect(jpy.length).toBeGreaterThan(0);
    // Without conversion, JPY price differences were treated as USD and could
    // exceed $20,000 per trade. Proper conversion keeps values realistic.
    expect(jpy.every((t) => Math.abs(t.netPnl ?? 0) < 5000)).toBe(true);
  });

  it('resolves date presets and filters trades inclusively', () => {
    const range = resolvePreset('month');
    expect(range.from <= range.to).toBe(true);
    const filtered = filterByRange(dataset.trades, range);
    expect(filtered.length).toBeLessThanOrEqual(dataset.trades.length);
  });

  it('groups realized P&L by day, month and arbitrary keys', () => {
    const daily = dailyPnl(dataset.trades);
    const monthly = monthlyPnl(dataset.trades);
    expect(daily.length).toBeGreaterThan(0);
    expect(monthly.length).toBeGreaterThan(0);
    expect(daily[0]!.key).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(groupBy(dataset.trades, (t) => t.instrument).length).toBeGreaterThan(1);
  });

  it('builds a calendar for the current month', () => {
    const now = new Date();
    const days = buildCalendar(dataset.trades, now.getUTCFullYear(), now.getUTCMonth() + 1);
    expect(days.length).toBeGreaterThanOrEqual(28);
    expect(days.every((d) => ['profit', 'loss', 'flat', 'none'].includes(d.netResult))).toBe(true);
  });

  it('flags insufficient strategy sample sizes', () => {
    const stats = computeStrategyStats(dataset.trades, dataset.account.initialBalance);
    expect(stats.length).toBeGreaterThan(0);
    expect(MIN_RELIABLE_SAMPLE).toBe(20);
    const { best, worst } = bestAndWorst(stats);
    expect(best).not.toBeNull();
    expect(worst).not.toBeNull();
    expect(stats.some((s) => !s.statisticallyReliable)).toBe(true);
  });

  it('computes a risk snapshot with warnings for open exposure', () => {
    const snapshot = computeRiskSnapshot({
      trades: dataset.trades,
      account: dataset.account,
      rules: dataset.rules,
    });
    expect(snapshot.openRiskExposure).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(snapshot.warnings)).toBe(true);
    expect(snapshot.consecutiveLosses).toBeGreaterThanOrEqual(0);
  });

  it('does not include cancelled trades in grouped results', () => {
    const fake = [
      { ...dataset.trades[0]!, status: 'cancelled' as Trade['status'], netPnl: 1000 },
    ];
    expect(dailyPnl(fake)).toHaveLength(0);
  });
});
