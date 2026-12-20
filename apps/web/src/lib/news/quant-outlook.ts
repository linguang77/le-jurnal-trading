import type { FfEvent } from './forexfactory';
import type { MarketArticle } from './market-news';

/**
 * Transparent, deterministic quantitative outlook.
 *
 * This is a score derived ONLY from real calendar events and real headlines.
 * It is not a price forecast, not a trading signal, and never claims certainty.
 */

export type Bias = 'bullish' | 'bearish' | 'neutral';

export interface QuantDimension {
  key: string;
  label: string;
  type: 'currency' | 'commodity';
  score: number;
  bias: Bias;
  evidence: string[];
  sampleSize: number;
  confidence: 'small' | 'medium' | 'moderate';
}

export interface QuantOutlook {
  generatedAt: string;
  methodology: string;
  dimensions: QuantDimension[];
  aiNarrative: { available: true; text: string } | { available: false; reason: string };
}

const CURRENCIES: Record<string, string> = {
  USD: 'US Dollar', EUR: 'Euro', GBP: 'British Pound', JPY: 'Japanese Yen',
  AUD: 'Australian Dollar', CAD: 'Canadian Dollar', CHF: 'Swiss Franc',
  NZD: 'New Zealand Dollar', CNY: 'Chinese Yuan',
};

const COMMODITIES: Record<string, { label: string; keywords: string[] }> = {
  GOLD: { label: 'Emas', keywords: ['gold', 'xau', 'bullion'] },
  OIL: { label: 'Minyak', keywords: ['oil', 'crude', 'wti', 'brent', 'opec'] },
  SILVER: { label: 'Perak', keywords: ['silver', 'xag'] },
  COPPER: { label: 'Tembaga', keywords: ['copper'] },
};

const BULLISH = ['rise', 'rises', 'rally', 'gain', 'gains', 'high', 'higher', 'advance', 'strengthen', 'surge', 'jump', 'rebound', 'recovery', 'bullish', 'hawkish', 'beat', 'top', 'up'];
const BEARISH = ['fall', 'falls', 'drop', 'slip', 'decline', 'lower', 'weak', 'weaker', 'down', 'plunge', 'tumble', 'bearish', 'dovish', 'cut', 'miss', 'slow', 'soft', 'sell-off'];

export const QUANT_METHODOLOGY =
  'Skor -100…100 dihitung dari bobot dampak Kalender Forex Factory (High=3, Medium=2, Low=1), arah ekspektasi forecast vs previous, dan sentimen kata kunci pada judul berita RSS nyata. Ini adalah ringkasan data, BUKAN prediksi harga, sinyal trading, atau jaminan hasil.';

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function sentiment(title: string): number {
  const words = title.toLowerCase().split(/[^a-z-]+/).filter(Boolean);
  let score = 0;
  for (const word of words) {
    if (BULLISH.includes(word)) score += 1;
    if (BEARISH.includes(word)) score -= 1;
  }
  return clamp(score, -5, 5);
}

function numeric(value: string): number | null {
  const cleaned = value.replace(/[^0-9.\-]/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '.') return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function confidenceFor(n: number): QuantDimension['confidence'] {
  return n < 3 ? 'small' : n < 8 ? 'medium' : 'moderate';
}

/** Pure scoring function — safe to unit test without network access. */
export function scoreOutlook(events: FfEvent[], articles: MarketArticle[], now = new Date()): QuantDimension[] {
  const horizonMs = 72 * 60 * 60 * 1000;
  const dimensions: QuantDimension[] = [];
  const titles = articles.map((article) => article.title);

  for (const [code, label] of Object.entries(CURRENCIES)) {
    const relevant = events.filter((event) => {
      const ts = Date.parse(event.date);
      return event.country === code && ts >= now.getTime() && ts <= now.getTime() + horizonMs;
    });
    const names = [code, ...label.toLowerCase().split(' ').filter((word) => word.length > 3)];
    const headlines = titles.filter((title) => names.some((name) => title.toLowerCase().includes(name.toLowerCase())));
    const sampleSize = relevant.length + headlines.length;
    if (sampleSize === 0) continue;

    const weights: Record<string, number> = { High: 3, Medium: 2, Low: 1, Holiday: 0, Unknown: 0 };
    const weight = relevant.reduce((sum, event) => sum + (weights[event.impact] ?? 0), 0);
    const expectations = relevant
      .map((event) => {
        const forecast = numeric(event.forecast);
        const previous = numeric(event.previous);
        if (forecast === null || previous === null || previous === 0) return 0;
        return clamp((forecast - previous) / Math.abs(previous), -1, 1);
      })
      .filter((value) => value !== 0);
    const expectation = expectations.length ? expectations.reduce((a, b) => a + b, 0) / expectations.length : 0;
    const headlineScore = headlines.reduce((sum, title) => sum + sentiment(title), 0) / Math.max(1, headlines.length);
    const score = Math.round(clamp(expectation * 40 + headlineScore * 25 + Math.min(weight, 12) * 2.5, -100, 100));

    dimensions.push({
      key: code,
      label,
      type: 'currency',
      score,
      bias: score >= 20 ? 'bullish' : score <= -20 ? 'bearish' : 'neutral',
      evidence: [...relevant.slice(0, 2).map((event) => `${event.country} ${event.title}`), ...headlines.slice(0, 2)].slice(0, 3),
      sampleSize,
      confidence: confidenceFor(sampleSize),
    });
  }

  for (const [key, config] of Object.entries(COMMODITIES)) {
    const matches = articles.filter((article) =>
      config.keywords.some((word) => article.title.toLowerCase().includes(word)),
    );
    if (matches.length === 0) continue;
    const avg = matches.reduce((sum, article) => sum + sentiment(article.title), 0) / matches.length;
    const score = Math.round(clamp(avg * 55 + Math.min(matches.length, 10) * 4, -100, 100));
    dimensions.push({
      key,
      label: config.label,
      type: 'commodity',
      score,
      bias: score >= 20 ? 'bullish' : score <= -20 ? 'bearish' : 'neutral',
      evidence: matches.slice(0, 3).map((article) => article.title),
      sampleSize: matches.length,
      confidence: confidenceFor(matches.length),
    });
  }

  return dimensions.sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
}

export async function addAiNarrative(outlook: QuantOutlook, articles: MarketArticle[]): Promise<QuantOutlook> {
  const apiKey = process.env.AI_API_KEY?.trim();
  if (!apiKey) return { ...outlook, aiNarrative: { available: false, reason: 'AI_API_KEY belum dikonfigurasi di server.' } };
  if (outlook.dimensions.length === 0) {
    return { ...outlook, aiNarrative: { available: false, reason: 'Tidak ada data nyata untuk dianalisis.' } };
  }
  try {
    const baseUrl = (process.env.AI_BASE_URL?.trim() || 'https://api.openai.com/v1').replace(/\/$/, '');
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: process.env.AI_MODEL?.trim() || 'gpt-4o-mini',
        temperature: 0.2,
        messages: [
          {
            role: 'system',
            content:
              'You explain a transparent quantitative score in Bahasa Indonesia. Use ONLY supplied scores and headlines. Call it "bias agregat", never a price prediction. Never give trading advice or guarantees. Max 3 sentences.',
          },
          {
            role: 'user',
            content: JSON.stringify({
              scores: outlook.dimensions.map(({ key, score, bias, evidence }) => ({ key, score, bias, evidence })),
              headlines: articles.slice(0, 10).map((article) => article.title),
            }),
          },
        ],
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error(`AI provider returned ${response.status}`);
    const json = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = json.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error('Empty AI response');
    return { ...outlook, aiNarrative: { available: true, text } };
  } catch (error) {
    return {
      ...outlook,
      aiNarrative: { available: false, reason: error instanceof Error ? error.message : 'Narasi AI gagal dibuat' },
    };
  }
}
