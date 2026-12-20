import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getMarketNews } from '@/lib/news/market-news';
import { listBacktests } from '@/lib/lean/backtest';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const requestSchema = z.object({
  messages: z.array(
    z.object({
      role: z.enum(['user', 'assistant', 'system']),
      content: z.string().min(1).max(4000),
    }),
  ).min(1).max(40),
});

function unavailableMessage(): string {
  return 'AI belum aktif: AI_API_KEY belum dikonfigurasi di server. Berita pasar dan hasil backtest tetap dapat dilihat di halaman News dan Dashboard.';
}

export async function POST(request: NextRequest) {
  let body: z.infer<typeof requestSchema>;
  try {
    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request', details: parsed.error.flatten() }, { status: 400 });
    }
    body = parsed.data;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const apiKey = process.env.AI_API_KEY?.trim();
  if (!apiKey) return NextResponse.json({ text: unavailableMessage() });

  try {
    // Context is fetched server-side from real sources. Only compact, public
    // headlines and engine statistics are handed to the model.
    const [news, lean] = await Promise.all([getMarketNews(), listBacktests()]);
    const context = {
      marketHeadlines: news.articles.slice(0, 10).map(({ title, source, category }) => ({ title, source, category })),
      aiBrief: news.ai.available ? news.ai : null,
      latestBacktest: lean.runs[0]
        ? {
            algorithm: lean.runs[0].algorithm,
            status: lean.runs[0].status,
            endEquity: lean.runs[0].endEquity,
            netProfitPercent: lean.runs[0].netProfitPercent,
            drawdownPercent: lean.runs[0].drawdownPercent,
            sharpeRatio: lean.runs[0].sharpeRatio,
            totalOrders: lean.runs[0].totalOrders,
          }
        : null,
    };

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
              'You are a trading-journal assistant. Answer in Bahasa Indonesia. Use ONLY the supplied context. Never invent news, prices, or backtest results. Never give trading advice or promises of profit. If the context does not contain the answer, say so plainly.',
          },
          { role: 'user', content: `Konteks nyata: ${JSON.stringify(context)}` },
          ...body.messages.map((message) => ({ role: message.role, content: message.content })),
        ],
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error(`AI provider returned ${response.status}`);
    const json = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = json.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error('AI provider returned an empty response');
    return NextResponse.json({ text });
  } catch (error) {
    return NextResponse.json(
      { text: `Layanan AI sedang tidak tersedia: ${error instanceof Error ? error.message : 'unknown error'}` },
      { status: 502 },
    );
  }
}
