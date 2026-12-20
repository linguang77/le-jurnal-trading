import { describe, expect, it } from 'vitest';
import { scoreOutlook } from './quant-outlook';
import type { FfEvent } from './forexfactory';
import type { MarketArticle } from './market-news';

const now = new Date('2026-12-03T12:00:00Z');

const event = (overrides: Partial<FfEvent> = {}): FfEvent => ({
  id: 'e1',
  title: 'Non-Farm Employment Change',
  country: 'USD',
  date: '2026-12-03T14:00:00Z',
  impact: 'High',
  forecast: '120K',
  previous: '100K',
  ...overrides,
});

const article = (title: string, category: MarketArticle['category'] = 'commodity'): MarketArticle => ({
  id: title,
  title,
  url: 'https://example.com/news',
  source: 'Example',
  category,
  publishedAt: now.toISOString(),
});

describe('scoreOutlook', () => {
  it('produces a deterministic, bounded score from real inputs', () => {
    const events = [event()];
    const headlines = [article('Gold rallies higher as dollar weakens')];
    const first = scoreOutlook(events, headlines, now);
    const second = scoreOutlook(events, headlines, now);
    expect(first).toEqual(second);
    for (const dim of first) {
      expect(dim.score).toBeGreaterThanOrEqual(-100);
      expect(dim.score).toBeLessThanOrEqual(100);
    }
  });

  it('ignores calendar events outside the 72h horizon', () => {
    const old = [event({ date: '2026-11-01T00:00:00Z' })];
    const result = scoreOutlook(old, [], now);
    const usd = result.find((dim) => dim.key === 'USD');
    expect(usd).toBeUndefined();
  });

  it('labels gold from commodity headlines and records evidence', () => {
    const result = scoreOutlook([], [article('Gold surges to record high')], now);
    const gold = result.find((dim) => dim.key === 'GOLD');
    expect(gold?.type).toBe('commodity');
    expect(gold?.evidence[0]).toContain('Gold');
    expect(gold?.bias).toBe('bullish');
  });
});
