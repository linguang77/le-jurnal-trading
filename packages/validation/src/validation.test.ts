import { describe, expect, it } from 'vitest';
import { tradeFormSchema, combineDateTime, splitDateTime } from './trade';
import { signUpSchema } from './auth';
import { guessMapping } from './import';
import { aiReportSchema } from './ai';

const base = {
  instrument: 'EURUSD',
  marketCategory: 'forex' as const,
  side: 'buy' as const,
  status: 'closed' as const,
  entryDate: '2026-01-15',
  entryTime: '09:30',
  exitDate: '2026-01-15',
  exitTime: '10:30',
  entryPrice: 1.08,
  exitPrice: 1.09,
  lotSize: 0.1,
  commission: 0,
  swap: 0,
  fundingFee: 0,
};

describe('validation', () => {
  it('accepts a complete closed trade', () => {
    expect(tradeFormSchema.safeParse(base).success).toBe(true);
  });

  it('requires exit fields for closed trades', () => {
    const { exitDate: _d, exitPrice: _p, ...missing } = base;
    expect(tradeFormSchema.safeParse(missing).success).toBe(false);
  });

  it('rejects a zero entry price', () => {
    expect(tradeFormSchema.safeParse({ ...base, entryPrice: 0 }).success).toBe(false);
  });

  it('round-trips date/time helpers', () => {
    const iso = combineDateTime('2026-01-15', '09:30');
    expect(splitDateTime(iso).time).toBe('09:30');
  });

  it('checks password confirmation', () => {
    expect(signUpSchema.safeParse({ email: 'a@b.co', password: 'secret1', confirmPassword: 'secret1', fullName: 'AB' }).success).toBe(true);
    expect(signUpSchema.safeParse({ email: 'a@b.co', password: 'secret1', confirmPassword: 'other', fullName: 'AB' }).success).toBe(false);
  });

  it('auto-maps import headers', () => {
    const mapping = guessMapping(['Pair', 'Type', 'Date', 'Entry', 'Volume']);
    expect(mapping.instrument).toBe(0);
    expect(mapping.side).toBe(1);
  });

  it('validates structured AI output', () => {
    expect(
      aiReportSchema.safeParse({
        period: 'monthly', summary: 'A long enough summary', performance: {}, strengths: [],
        weaknesses: [], mistakes: [], recommendations: [], sample_size: 12, confidence_notes: [],
      }).success,
    ).toBe(true);
  });
});
