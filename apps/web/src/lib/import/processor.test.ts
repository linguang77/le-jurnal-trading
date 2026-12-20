import { describe, expect, it } from 'vitest';
import { buildPreview, guessMapping, parseDate, parseNumber } from './processor';
import { tradeFromRow } from '@/lib/data/mappers';

describe('import helpers', () => {
  it('parses localized numbers and negative parentheses', () => {
    expect(parseNumber('1,234.56')).toBe(1234.56);
    expect(parseNumber('($12.50)')).toBe(-12.5);
    expect(parseNumber('abc')).toBeNull();
  });

  it('parses ISO and Excel serial dates', () => {
    expect(parseDate('2026-01-15')?.toISOString().slice(0, 10)).toBe('2026-01-15');
    expect(parseDate('15/01/2026')?.toISOString().slice(0, 10)).toBe('2026-01-15');
    expect(parseDate('46027')?.getUTCFullYear()).toBe(2026);
  });

  it('auto-detects common headers', () => {
    const mapping = guessMapping(['Symbol', 'Type', 'Date', 'Entry Price', 'Volume', 'Strategy']);
    expect(mapping.instrument).toBe(0);
    expect(mapping.side).toBe(1);
    expect(mapping.entryPrice).toBe(3);
    expect(mapping.lotSize).toBe(4);
  });

  it('flags invalid, duplicate and valid rows without importing', () => {
    const rows = [
      ['Instrument', 'Side', 'Entry Date', 'Entry Price', 'Lot Size'],
      ['EURUSD', 'buy', '2026-01-15', '1.0850', '0.1'],
      ['EURUSD', 'hold', '2026-01-15', '1.0850', '0.1'],
      ['GBPUSD', 'sell', '2026-01-16', 'not-a-number', '0.2'],
    ];
    const existing = [
      tradeFromRow({
        id: 't1', user_id: 'u1', account_id: 'a1', instrument: 'EURUSD', side: 'buy',
        entry_at: '2026-01-15T09:00:00.000Z', entry_price: 1.085, lot_size: 0.1, status: 'closed',
      }),
    ];
    const { previews } = buildPreview(rows, guessMapping(rows[0] as string[]), existing);
    expect(previews).toHaveLength(3);
    expect(previews[0]?.isDuplicate).toBe(true);
    expect(previews[0]?.valid).toBe(true);
    expect(previews[1]?.valid).toBe(false);
    expect(previews[2]?.valid).toBe(false);
  });
});
