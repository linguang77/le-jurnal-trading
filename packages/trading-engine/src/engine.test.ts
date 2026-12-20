import { describe, expect, it } from 'vitest';
import {
  calculatePositionSize,
  computeFloatingPnl,
  computeGrossPnl,
  computeInitialRisk,
  computeNetPnl,
  computePerformanceSummary,
  computeRMultiple,
  computeRiskReward,
  computeTradeMetrics,
  expectancy,
  isFinancialZero,
  maxConsecutive,
  maxDrawdown,
  profitFactor,
  resolveBrokerSpec,
  resolveQuoteToAccountRate,
  resolveSpec,
  safeDiv,
  winRate,
  type TradeLike,
} from './index';

const forex = resolveSpec('EURUSD');
const gold = resolveSpec('XAUUSD');
const btc = resolveSpec('BTCUSDT');

describe('decimal-safe money helpers', () => {
  it('never divides by zero', () => {
    expect(safeDiv(10, 0).toNumber()).toBe(0);
    expect(safeDiv(0, 0).toNumber()).toBe(0);
  });

  it('avoids float drift (0.1 + 0.2)', () => {
    expect(computeNetPnl({ grossPnl: 0.1 + 0.2, commission: 0, swap: 0, fundingFee: 0 })).toBe(0.3);
  });

  it('detects break-even after rounding', () => {
    expect(isFinancialZero(0.004)).toBe(true);
    expect(isFinancialZero(0.01)).toBe(false);
  });
});

describe('instrument specifications and conversion', () => {
  it('uses instrument-specific contract sizes', () => {
    expect(forex.contractSize).toBe(100000);
    expect(gold.contractSize).toBe(100);
    expect(btc.contractSize).toBe(1);
    expect(forex.pipSize).toBe(0.0001);
    expect(gold.pipSize).toBe(0.01);
  });

  it('applies broker overrides without mutating defaults', () => {
    const custom = resolveBrokerSpec('EURUSD', 'BrokerX', [
      { symbol: 'EURUSD', contractSize: 10000, pipSize: 0.0001, tickSize: 0.00001 },
      { symbol: 'EURUSD', broker: 'BrokerX', contractSize: 1000 },
    ]);
    expect(custom.contractSize).toBe(1000);
    expect(resolveSpec('EURUSD').contractSize).toBe(100000);
  });

  it('converts quote to account currency explicitly', () => {
    const r = resolveQuoteToAccountRate(forex, 'EUR', 0.92, 1.08);
    expect(r.rate).toBeCloseTo(0.92, 8);
    expect(r.source).toBe('explicit');
    const inverse = resolveQuoteToAccountRate(forex, 'EUR', null, 1.08);
    expect(inverse.source).toBe('base-inverse');
    expect(inverse.rate).toBeCloseTo(1 / 1.08, 6);
    expect(resolveQuoteToAccountRate(forex, 'USD').rate).toBe(1);
  });

  it('converts USD quotes into US cents for a cent account', () => {
    const cents = resolveQuoteToAccountRate(forex, 'USC');
    expect(cents.rate).toBe(100);
    expect(cents.source).toBe('cent-parity');
    expect(cents.assumed).toBe(false);
    expect(resolveQuoteToAccountRate(forex, 'usc').rate).toBe(100);
  });
});

describe('P&L engine and sign convention', () => {
  it('computes long profit: buy 1 lot EURUSD 1.1000 -> 1.1100 = +$1000', () => {
    const gross = computeGrossPnl({
      side: 'buy',
      entryPrice: 1.1,
      exitPrice: 1.11,
      lotSize: 1,
      contractSize: forex.contractSize,
    });
    expect(gross).toBe(1000);
  });

  it('computes short profit and long loss symmetrically', () => {
    const base = {
      entryPrice: 1.1,
      exitPrice: 1.09,
      lotSize: 1,
      contractSize: 100000,
    };
    expect(computeGrossPnl({ ...base, side: 'sell' })).toBe(1000);
    expect(computeGrossPnl({ ...base, side: 'buy' })).toBe(-1000);
  });

  it('handles gold with contract size 100 oz', () => {
    expect(
      computeGrossPnl({
        side: 'buy',
        entryPrice: 2000,
        exitPrice: 2005,
        lotSize: 1,
        contractSize: gold.contractSize,
      }),
    ).toBe(500);
  });

  it('handles crypto quantity and conversion rate', () => {
    expect(
      computeGrossPnl({
        side: 'buy',
        entryPrice: 60000,
        exitPrice: 61000,
        lotSize: 1,
        quantity: 0.5,
        contractSize: 1,
        conversionRate: 0.92,
      }),
    ).toBe(460);
  });

  it('subtracts positive costs and computes R + break-even', () => {
    const net = computeNetPnl({ grossPnl: 1000, commission: 8, swap: -2, fundingFee: 0 });
    expect(net).toBe(994);
    expect(computeRMultiple(net, 200)).toBeCloseTo(4.97, 2);
    expect(computeRMultiple(100, 0)).toBe(0);
    expect(computeNetPnl({ grossPnl: 10, commission: 10, swap: 0, fundingFee: 0 })).toBe(0);
    // A negative swap credit is subtracted as a credit, even when it exceeds commission.
    expect(computeNetPnl({ grossPnl: 100, commission: 5, swap: -20, fundingFee: 0 })).toBe(115);
  });

  it('computes risk and R:R with zero-safe denominators', () => {
    const risk = computeInitialRisk({
      entryPrice: 1.1,
      stopLoss: 1.095,
      lotSize: 1,
      contractSize: 100000,
    });
    expect(risk).toBe(500);
    expect(computeRiskReward({ entryPrice: 1.1, stopLoss: 1.095, takeProfit: 1.11 })).toBe(2);
    expect(computeRiskReward({ entryPrice: 1.1, stopLoss: 1.1, takeProfit: 1.11 })).toBe(0);
  });

  it('marks open positions to market without realizing P&L', () => {
    const floating = computeFloatingPnl({
      side: 'buy',
      entryPrice: 1.1,
      currentPrice: 1.105,
      lotSize: 1,
      contractSize: 100000,
    });
    expect(floating.unrealizedGross).toBe(500);
    expect(floating.unrealizedNet).toBe(500);
  });

  it('derives full trade metrics and outcome', () => {
    const metrics = computeTradeMetrics(
      {
        side: 'buy',
        entryPrice: 1.1,
        exitPrice: 1.11,
        lotSize: 1,
        contractSize: null,
        quantity: null,
        stopLoss: 1.095,
        takeProfit: 1.115,
        commission: 5,
        swap: 0,
        fundingFee: 0,
        status: 'closed',
        riskPercent: null,
      },
      100000,
      1,
      10000,
    );
    expect(metrics.grossPnl).toBe(1000);
    expect(metrics.netPnl).toBe(995);
    expect(metrics.initialRisk).toBe(500);
    expect(metrics.outcome).toBe('win');
    expect(metrics.rMultiple).toBeCloseTo(1.99, 2);
  });
});

describe('performance statistics', () => {
  it('computes win rate, profit factor and expectancy', () => {
    expect(winRate(3, 5)).toBe(60);
    expect(winRate(0, 0)).toBe(0);
    expect(profitFactor(300, -100)).toBe(3);
    expect(profitFactor(300, 0)).toBe(Number.POSITIVE_INFINITY);
    expect(expectancy(60, 100, 50)).toBe(40);
  });

  it('computes peak-to-trough drawdown', () => {
    const dd = maxDrawdown([100, -50, -30, 80, -20], 1000);
    expect(dd.maxDrawdown).toBe(80);
    expect(dd.peak).toBe(1100);
    expect(dd.trough).toBe(1020);
    expect(dd.maxDrawdownPercent).toBeCloseTo(7.27, 2);
    expect(maxDrawdown([], 1000).maxDrawdown).toBe(0);
  });

  it('computes consecutive streaks', () => {
    const outcomes = ['win', 'win', 'loss', 'win', 'loss', 'loss', 'loss', 'break-even'] as const;
    expect(maxConsecutive([...outcomes], 'win')).toBe(2);
    expect(maxConsecutive([...outcomes], 'loss')).toBe(3);
  });

  it('excludes open and cancelled trades from realized statistics', () => {
    const t = (
      id: string,
      status: TradeLike['status'],
      netPnl: number,
      exitAt: string,
    ): TradeLike => ({
      id,
      status,
      entryAt: '2026-01-01T00:00:00Z',
      exitAt,
      entryPrice: 1,
      exitPrice: 1,
      stopLoss: null,
      takeProfit: null,
      grossPnl: netPnl,
      netPnl,
      commission: 0,
      swap: 0,
      fundingFee: 0,
      initialRisk: 100,
      rMultiple: netPnl / 100,
    });
    const summary = computePerformanceSummary(
      [
        t('1', 'closed', 200, '2026-01-02T00:00:00Z'),
        t('2', 'closed', -100, '2026-01-03T00:00:00Z'),
        t('3', 'open', 100000, '2026-01-04T00:00:00Z'),
        t('4', 'cancelled', 500, '2026-01-05T00:00:00Z'),
      ],
      1000,
      { floatingPnl: 40 },
    );
    expect(summary.closedTrades).toBe(2);
    expect(summary.netProfit).toBe(100);
    expect(summary.wins).toBe(1);
    expect(summary.losses).toBe(1);
    expect(summary.openTrades).toBe(1);
    expect(summary.equity).toBe(1140);
    expect(summary.totalTrades).toBe(4);
  });
});

describe('position sizing', () => {
  it('sizes forex lots from 1% risk on $10,000', () => {
    const result = calculatePositionSize({
      accountBalance: 10000,
      riskPercent: 1,
      entryPrice: 1.1,
      stopLoss: 1.095,
      contractSize: 100000,
    });
    expect(result.riskAmount).toBe(100);
    expect(result.riskPerLot).toBe(500);
    expect(result.lotSize).toBe(0.2);
    expect(result.actualRisk).toBe(100);
  });

  it('rounds down to the broker lot step', () => {
    const result = calculatePositionSize({
      accountBalance: 10000,
      riskPercent: 1,
      entryPrice: 1.1,
      stopLoss: 1.096,
      contractSize: 100000,
      lotStep: 0.01,
    });
    expect(result.lotSize).toBe(0.25);
    expect(result.actualRisk).toBeLessThanOrEqual(100);
  });

  it('handles gold and crypto with their own specs', () => {
    const goldResult = calculatePositionSize({
      accountBalance: 10000,
      riskAmount: 200,
      entryPrice: 2000,
      stopLoss: 1990,
      contractSize: gold.contractSize,
    });
    expect(goldResult.riskPerLot).toBe(1000);
    expect(goldResult.lotSize).toBe(0.2);

    const cryptoResult = calculatePositionSize({
      accountBalance: 10000,
      riskAmount: 100,
      entryPrice: 60000,
      stopLoss: 59000,
      contractSize: 1,
      conversionRate: 0.92,
      lotStep: 0.001,
      lotPrecision: 3,
    });
    expect(cryptoResult.riskPerLot).toBe(920);
    expect(cryptoResult.lotSize).toBeCloseTo(0.108, 3);
  });

  it('returns zero safely for invalid stop and missing risk', () => {
    const result = calculatePositionSize({
      accountBalance: 10000,
      entryPrice: 1.1,
      stopLoss: 1.1,
      contractSize: 100000,
    });
    expect(result.lotSize).toBe(0);
    expect(result.warnings.length).toBeGreaterThan(0);
  });
});
