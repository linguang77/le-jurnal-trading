import { describe, expect, it } from 'vitest';
import { createDemoDataset } from '@tradelog/analytics';
import { computePerformanceSummary, computeTradeMetrics, resolveSpec } from '@tradelog/trading-engine';
import { tradeFormSchema } from '@tradelog/validation';

describe('mobile uses the same calculation contracts', () => {
  it('generates a deterministic demo dataset with open positions excluded from realized P&L', () => {
    const a = createDemoDataset();
    const b = createDemoDataset();
    expect(a.trades.length).toBe(b.trades.length);
    const summary = computePerformanceSummary(a.trades, a.account.initialBalance);
    expect(summary.closedTrades).toBeGreaterThan(100);
    expect(summary.openTrades).toBe(2);
    expect(summary.netProfit).not.toBe(0);
  });

  it('validates the trade form with the shared Zod schema', () => {
    const result = tradeFormSchema.safeParse({
      instrument: 'EURUSD', marketCategory: 'forex', side: 'buy', status: 'closed',
      entryDate: '2026-01-15', entryTime: '09:00', exitDate: '2026-01-15', exitTime: '10:00',
      entryPrice: 1.08, exitPrice: 1.09, lotSize: 0.1, commission: 0, swap: 0, fundingFee: 0,
    });
    expect(result.success).toBe(true);
  });

  it('computes gold P&L with the same engine as the web app', () => {
    const spec = resolveSpec('XAUUSD');
    const metrics = computeTradeMetrics(
      {
        side: 'buy', entryPrice: 2000, exitPrice: 2005, lotSize: 1, contractSize: spec.contractSize,
        quantity: null, stopLoss: 1995, takeProfit: 2010, commission: 0, swap: 0, fundingFee: 0,
        status: 'closed', riskPercent: null,
      },
      spec.contractSize,
    );
    expect(metrics.grossPnl).toBe(500);
    expect(metrics.initialRisk).toBe(500);
  });
});
