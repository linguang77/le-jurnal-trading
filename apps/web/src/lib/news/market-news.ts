import { z } from 'zod';
import { fetchFfEvents } from './forexfactory';
import { addAiNarrative, QUANT_METHODOLOGY, scoreOutlook, type QuantOutlook } from './quant-outlook';

/**
 * Server-only market news aggregator.
 *
 * Sources are real public RSS feeds. Nothing is invented: a failed feed is
 * reported as a failure, and the AI summary is explicitly unavailable when no
 * API key is configured.
 */

export interface MarketArticle {
  id: string;
  title: string;
  url: string;
  source: string;
  category: 'forex' | 'commodity';
  publishedAt: string;
}

export interface MarketFeedStatus {
  category: MarketArticle['category'];
  source: string;
  ok: boolean;
  error?: string;
}

export interface AiSummary {
  available: boolean;
  headline?: string;
  takeaways?: string[];
  riskNote?: string;
  reason?: string;
}

export interface MarketNewsResponse {
  articles: MarketArticle[];
  feeds: MarketFeedStatus[];
  ai: AiSummary;
  quant: QuantOutlook;
  fetchedAt: string;
}

const FEEDS: Array<{ category: MarketArticle['category']; label: string; url: string }> = [
  {
    category: 'forex',
    label: 'Google News — Forex',
    url: 'https://news.google.com/rss/search?q=forex+market+currency+USD+EUR+GBP+JPY&hl=en-US&gl=US&ceid=US:en',
  },
  {
    category: 'commodity',
    label: 'Google News — Komoditas',
    url: 'https://news.google.com/rss/search?q=gold+oil+silver+copper+commodity+prices&hl=en-US&gl=US&ceid=US:en',
  },
];

const articleSchema = z.object({
  title: z.string().min(1),
  url: z.string().url(),
  source: z.string(),
  publishedAt: z.string(),
  category: z.enum(['forex', 'commodity']),
});

const aiSchema = z.object({
  headline: z.string().min(1),
  takeaways: z.array(z.string()).min(1).max(6),
  riskNote: z.string(),
});

function decodeEntities(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .trim();
}

function tag(block: string, name: string): string {
  const match = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i').exec(block);
  return match?.[1] ? decodeEntities(match[1]) : '';
}

/** Minimal RSS item parser — only public feed content is accepted as input. */
export function parseRssItems(xml: string, category: MarketArticle['category']): MarketArticle[] {
  const blocks = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  return blocks
    .map((block, index): MarketArticle | null => {
      const title = tag(block, 'title');
      const url = tag(block, 'link');
      if (!title || !url) return null;
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
        const rawDate = tag(block, 'pubDate');
        const timestamp = Date.parse(rawDate);
        const candidate = articleSchema.safeParse({
          title: title.slice(0, 300),
          url: parsed.toString(),
          source: tag(block, 'source') || parsed.hostname,
          publishedAt: Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : new Date(0).toISOString(),
          category,
        });
        if (!candidate.success) return null;
        return { ...candidate.data, id: `${category}-${index}-${Buffer.from(url).toString('base64url').slice(0, 12)}` };
      } catch {
        return null;
      }
    })
    .filter((item): item is MarketArticle => item !== null);
}

export async function fetchFeed(
  feed: (typeof FEEDS)[number],
): Promise<{ articles: MarketArticle[]; status: MarketFeedStatus }> {
  try {
    const response = await fetch(feed.url, {
      headers: { 'User-Agent': 'LE-JURNAL-TRADING/2.0', Accept: 'application/rss+xml, application/xml, text/xml' },
      signal: AbortSignal.timeout(10000),
      next: { revalidate: 300 },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const xml = await response.text();
    const articles = parseRssItems(xml, feed.category);
    return {
      articles,
      status: { category: feed.category, source: feed.label, ok: true },
    };
  } catch (error) {
    return {
      articles: [],
      status: {
        category: feed.category,
        source: feed.label,
        ok: false,
        error: error instanceof Error ? error.message : 'Feed tidak dapat dijangkau',
      },
    };
  }
}

async function summarize(articles: MarketArticle[]): Promise<AiSummary> {
  const apiKey = process.env.AI_API_KEY?.trim();
  if (!apiKey) {
    return { available: false, reason: 'AI_API_KEY belum dikonfigurasi di server.' };
  }
  if (articles.length === 0) {
    return { available: false, reason: 'Tidak ada berita nyata untuk diringkas.' };
  }
  try {
    const baseUrl = process.env.AI_BASE_URL?.trim() || 'https://api.openai.com/v1';
    const input = articles.slice(0, 12).map(({ title, source, category, publishedAt }) => ({
      title, source, category, publishedAt,
    }));
    const response = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: process.env.AI_MODEL?.trim() || 'gpt-4o-mini',
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You summarize financial headlines for a trading journal. Use ONLY the supplied headlines. Never invent prices, events, or predictions. Never give trading advice. Return JSON: {"headline":string,"takeaways":string[],"riskNote":string}.',
          },
          { role: 'user', content: JSON.stringify(input) },
        ],
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error(`AI provider returned ${response.status}`);
    const json = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = json.choices?.[0]?.message?.content;
    if (!content) throw new Error('AI provider returned an empty response');
    return { available: true, ...aiSchema.parse(JSON.parse(content)) };
  } catch (error) {
    return {
      available: false,
      reason: error instanceof Error ? error.message : 'Ringkasan AI gagal dibuat',
    };
  }
}

export async function getMarketNews(): Promise<MarketNewsResponse> {
  const results = await Promise.all(FEEDS.map((feed) => fetchFeed(feed)));
  const seen = new Set<string>();
  const articles = results
    .flatMap((result) => result.articles)
    .filter((article) => {
      const key = article.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 80);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, 24);

  // Calendar data is real; a failed calendar must not fabricate a score.
  let events: Awaited<ReturnType<typeof fetchFfEvents>> = [];
  let calendarError: string | null = null;
  try {
    events = await fetchFfEvents();
  } catch (error) {
    calendarError = error instanceof Error ? error.message : 'Kalender tidak tersedia';
  }

  const dimensions = calendarError ? [] : scoreOutlook(events, articles);
  const base: QuantOutlook = {
    generatedAt: new Date().toISOString(),
    methodology: calendarError ? `Kalender tidak dapat dimuat: ${calendarError}` : QUANT_METHODOLOGY,
    dimensions,
    aiNarrative: { available: false, reason: 'Menyiapkan narasi…' },
  };

  return {
    articles,
    feeds: results.map((result) => result.status),
    ai: await summarize(articles),
    quant: await addAiNarrative(base, articles),
    fetchedAt: new Date().toISOString(),
  };
}
