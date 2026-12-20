import { describe, expect, it } from 'vitest';
import { formatMoney, formatSignedMoney } from './format';

describe('formatMoney', () => {
  it('formats ISO currencies normally', () => {
    expect(formatMoney(1234.5, 'USD')).toContain('1,234.50');
    expect(formatMoney(1234.5, 'IDR')).toContain('1,234.50');
  });

  it('formats non-ISO account currencies such as USC without throwing', () => {
    for (const formatted of [formatMoney(1234.5, 'USC'), formatSignedMoney(1234.5, 'USC')]) {
      expect(formatted).toContain('1,234.50');
      expect(formatted).toContain('USC');
    }
    expect(formatSignedMoney(1234.5, 'USC')).toContain('+');
  });
});
