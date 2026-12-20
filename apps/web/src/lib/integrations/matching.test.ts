import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MATCH_OPTIONS,
  MATCH_WEIGHTS,
  confirmMatch,
  scorePair,
  suggestMatches,
} from './matching';
import type { MatchableAlert, MatchableTrade } from './types';

const alert: MatchableAlert = {
  id: 'alert-1',
  symbol: 'xauusd',
  action: 'BUY',
  price: 2000,
  timeframe: 'H1',
  strategy: 'Breakout',
  accountId: 'acc-1',
  receivedAt: '2026-01-15T10:00:00.000Z',
};

function trade(overrides: Partial<MatchableTrade> = {}): MatchableTrade {
  return {
    id: 'trade-1',
    instrument: 'XAUUSD',
    side: 'buy',
    entryAt: '2026-01-15T10:05:00.000Z',
    entryPrice: 2000.5,
    timeframe: 'H1',
    strategy: 'Breakout',
    accountId: 'acc-1',
    ...overrides,
  };
}

describe('weights', () => {
  it('exports a normalized weight set and documented defaults', () => {
    expect(Object.values(MATCH_WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(DEFAULT_MATCH_OPTIONS.autoMatchThreshold).toBe(0.85);
    expect(DEFAULT_MATCH_OPTIONS.maxCandidates).toBe(5);
  });
});

describe('scorePair', () => {
  it('scores an exact signal/trade pair highly with human-readable reasons', () => {
    const result = scorePair(alert, trade());
    expect(result.score).toBeGreaterThan(0.95);
    expect(result.score).toBeLessThanOrEqual(1);
    expect(result.reasons).toContain('Symbol XAUUSD matches');
    expect(result.reasons).toContain('Side buy matches');
    expect(result.reasons).toContain('Timeframe H1 matches');
    expect(result.executionDelaySeconds).toBe(300);
    expect(result.priceDifference).toBe(0.5);
    expect(result.priceDifferencePercent).toBeCloseTo(0.025, 5);
  });

  it('penalizes a symbol mismatch', () => {
    const match = scorePair(alert, trade());
    const mismatch = scorePair(alert, trade({ instrument: 'EURUSD' }));
    expect(mismatch.score).toBeLessThan(match.score);
    expect(mismatch.reasons).toContain('Symbol mismatch (XAUUSD vs EURUSD)');
  });

  it('reports an unknown symbol as unknown', () => {
    const result = scorePair(alert, trade({ instrument: '' }));
    expect(result.reasons).toContain('Symbol mismatch (XAUUSD vs unknown)');
  });

  it('penalizes a side mismatch', () => {
    const result = scorePair(alert, trade({ side: 'sell' }));
    expect(result.reasons).toContain('Side mismatch (buy vs sell)');
    expect(result.score).toBeLessThan(scorePair(alert, trade()).score);
  });

  it('treats an unrecognized action as neutral on the side factor', () => {
    const result = scorePair({ ...alert, action: 'NEWS' }, trade());
    expect(result.reasons).toContain('Alert action "NEWS" has no known side');
  });

  it('treats LONG/SHORT aliases as buy/sell', () => {
    expect(scorePair({ ...alert, action: 'LONG' }, trade()).reasons).toContain('Side buy matches');
    expect(scorePair({ ...alert, action: 'SHORT' }, trade({ side: 'sell' })).reasons).toContain(
      'Side sell matches',
    );
  });

  it('decays the time factor as the execution delay grows', () => {
    const immediate = scorePair(alert, trade({ entryAt: '2026-01-15T10:00:00.000Z' }));
    const late = scorePair(alert, trade({ entryAt: '2026-01-15T12:00:00.000Z' }));
    expect(immediate.score).toBeGreaterThan(late.score);
    expect(late.reasons.some((r) => r.includes('min from signal'))).toBe(true);
    expect(late.executionDelaySeconds).toBe(7200);
  });

  it('uses a neutral time factor when the signal timestamp is missing', () => {
    const result = scorePair({ ...alert, receivedAt: null }, trade());
    expect(result.reasons).toContain('Signal time unavailable (neutral)');
    expect(result.executionDelaySeconds).toBe(0);
  });

  it('uses a neutral price factor for zero/NaN prices', () => {
    expect(scorePair({ ...alert, price: 0 }, trade()).reasons).toContain(
      'Price comparison unavailable (neutral)',
    );
    expect(scorePair({ ...alert, price: Number.NaN }, trade()).reasons).toContain(
      'Price comparison unavailable (neutral)',
    );
  });

  it('includes timeframe alignment only when enabled', () => {
    expect(scorePair(alert, trade(), { useTimeframe: false }).reasons.some((r) => r.includes('Timeframe'))).toBe(false);
    expect(scorePair(alert, trade({ timeframe: null }), { useTimeframe: true }).reasons).toContain(
      'Timeframe unavailable (neutral)',
    );
    expect(scorePair(alert, trade({ timeframe: 'M15' }), { useTimeframe: true }).reasons).toContain(
      'Timeframe mismatch (H1 vs M15)',
    );
  });

  it('includes account alignment only when enabled', () => {
    expect(scorePair(alert, trade({ accountId: 'other' })).reasons.some((r) => r.includes('Account'))).toBe(false);
    expect(scorePair(alert, trade(), { useAccount: true }).reasons).toContain('Account matches');
    expect(scorePair(alert, trade({ accountId: 'other' }), { useAccount: true }).reasons).toContain(
      'Account mismatch',
    );
    expect(
      scorePair({ ...alert, accountId: null }, trade(), { useAccount: true }).reasons,
    ).toContain('Account unavailable (neutral)');
  });
});

describe('suggestMatches', () => {
  it('auto-selects a single clear winner', () => {
    const [result] = suggestMatches([alert], [trade()]);
    expect(result.status).toBe('matched');
    expect(result.ambiguous).toBe(false);
    expect(result.selectedTradeId).toBe('trade-1');
    expect(result.score).toBeGreaterThanOrEqual(DEFAULT_MATCH_OPTIONS.autoMatchThreshold);
  });

  it('flags ambiguity and refuses to auto-select when two candidates are close', () => {
    const candidates = [trade({ id: 'trade-a' }), trade({ id: 'trade-b', entryPrice: 2000.6 })];
    const [result] = suggestMatches([alert], candidates, { ambiguityMargin: 0.2 });
    expect(result.ambiguous).toBe(true);
    expect(result.status).toBe('unmatched');
    expect(result.selectedTradeId).toBeNull();
    expect(result.candidates).toHaveLength(2);
    expect(result.reasons.some((r) => r.startsWith('Ambiguous:'))).toBe(true);
  });

  it('flags ambiguity when there are more than maxCandidates plausible candidates', () => {
    const candidates = [
      trade({ id: 'a', entryAt: '2026-01-15T10:01:00.000Z' }),
      trade({ id: 'b', entryAt: '2026-01-15T10:20:00.000Z' }),
      trade({ id: 'c', entryAt: '2026-01-15T10:40:00.000Z' }),
    ];
    const [result] = suggestMatches([alert], candidates, { maxCandidates: 2 });
    expect(result.ambiguous).toBe(true);
    expect(result.status).toBe('unmatched');
    expect(result.selectedTradeId).toBeNull();
    expect(result.reasons.some((r) => r.includes('3 plausible candidates'))).toBe(true);
  });

  it('does not auto-match a clear winner below the threshold', () => {
    const [result] = suggestMatches([alert], [trade()], { autoMatchThreshold: 0.999 });
    expect(result.ambiguous).toBe(false);
    expect(result.status).toBe('unmatched');
    expect(result.selectedTradeId).toBeNull();
    expect(result.reasons.some((r) => r.includes('below the auto-match threshold'))).toBe(true);
  });

  it('returns unmatched with no candidates when every trade is implausible', () => {
    const [result] = suggestMatches([alert], [trade({ instrument: 'BTCUSD', side: 'sell' })], {
      plausibleThreshold: 0.9,
    });
    expect(result.candidates).toHaveLength(0);
    expect(result.score).toBeNull();
    expect(result.ambiguous).toBe(false);
    expect(result.reasons).toContain('No plausible candidate found');
  });

  it('ranks candidates deterministically by score then id', () => {
    const [result] = suggestMatches(
      [alert],
      [trade({ id: 'z' }), trade({ id: 'a', entryPrice: 2000.6 })],
      { ambiguityMargin: 0.2 },
    );
    expect(result.candidates[0].tradeId).toBe('z');
    expect(result.candidates[1].tradeId).toBe('a');
  });
});

describe('confirmMatch', () => {
  it('creates a manually_linked record with price and delay details', () => {
    const result = confirmMatch(alert, trade(), 'manual');
    expect(result.status).toBe('manually_linked');
    expect(result.reasons).toContain('Manually linked by user');
    expect(result.reasons.some((r) => r.startsWith('Price difference: 0.50'))).toBe(true);
    expect(result.reasons).toContain('Execution delay: 300s');
    expect(result.priceDifference).toBe(0.5);
    expect(result.executionDelaySeconds).toBe(300);
  });

  it('creates a matched record in auto mode without the manual marker', () => {
    const result = confirmMatch(alert, trade(), 'auto');
    expect(result.status).toBe('matched');
    expect(result.reasons).not.toContain('Manually linked by user');
    expect(result.score).toBeGreaterThan(0.9);
  });
});
