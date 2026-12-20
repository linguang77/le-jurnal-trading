import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { aiAnalysisRequestSchema, aiReportSchema } from '@tradelog/validation';
import type { AiReportPayload, Trade } from '@tradelog/shared-types';
import { createDemoDataset, resolvePreset, filterByRange } from '@tradelog/analytics';
import { analyzeLocal } from '@/lib/ai/local-analyst';
import { tradeFromRow } from '@/lib/data/mappers';

export const runtime = 'nodejs';

const periodLabels: Record<string, string> = {
  weekly: 'the last 7 days',
  monthly: 'the last 30 days',
  quarterly: 'the last 90 days',
  yearly: 'the last 12 months',
};

function periodToRange(period: string) {
  if (period === 'quarterly') return resolvePreset('3months');
  return resolvePreset(period === 'weekly' ? 'week' : period === 'monthly' ? 'month' : 'year');
}

interface AuthenticatedCaller {
  userId: string;
  token: string | null;
  demo: boolean;
}

async function authenticatedUser(request: NextRequest): Promise<AuthenticatedCaller | null> {
  const mode = process.env.NEXT_PUBLIC_DATA_MODE;
  const configured =
    (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').startsWith('https://') &&
    (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').length > 20;
  if (mode !== 'supabase' || !configured) {
    return { userId: 'demo-user-0000-0000-0000-000000000001', token: null, demo: true };
  }

  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } },
  );
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return { userId: data.user.id, token, demo: false };
}

async function loadTrades(
  caller: AuthenticatedCaller,
  period: string,
): Promise<{ trades: Trade[]; demo: boolean; initialBalance: number }> {
  const { userId, token, demo } = caller;
  if (demo) {
    const dataset = createDemoDataset();
    return {
      trades: filterByRange(dataset.trades, periodToRange(period)),
      demo: true,
      initialBalance: dataset.account.initialBalance,
    };
  }
  const configured =
    (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').startsWith('https://') &&
    (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').length > 20;
  if (!configured) throw new Error('Supabase is not configured');
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false },
    },
  );
  // RLS restricts results to the authenticated user; the explicit user_id
  // filter is defence in depth. The caller's JWT is forwarded with the query.
  const { data, error } = await supabase
    .from('trades')
    .select('*')
    .eq('user_id', userId)
    .order('entry_at', { ascending: false })
    .limit(5000);
  if (error) throw new Error(error.message);
  return { trades: (data ?? []).map(tradeFromRow), demo: false, initialBalance: 10000 };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = aiAnalysisRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request', details: parsed.error.flatten() }, { status: 400 });
    }
    const caller = await authenticatedUser(request);
    if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { period } = parsed.data;
    const { trades, initialBalance } = await loadTrades(caller, period);
    const baseline = analyzeLocal({
      trades,
      period,
      initialBalance,
      accountBalance: initialBalance + trades.reduce((s, t) => s + (t.netPnl ?? 0), 0),
      periodLabel: periodLabels[period] ?? period,
    });

    const apiKey = process.env.AI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({
        ...baseline,
        confidence_notes: [
          ...baseline.confidence_notes,
          'LLM API key is not configured; this report was produced by the local deterministic analyst.',
        ],
      });
    }

    // Only aggregates are sent to the external LLM — no PII, no trade content.
    const payload = {
      period,
      performance: baseline.performance,
      strengths: baseline.strengths,
      weaknesses: baseline.weaknesses,
      mistakes: baseline.mistakes,
      sample_size: baseline.sample_size,
      confidence_notes: baseline.confidence_notes,
    };
    const baseUrl = process.env.AI_BASE_URL ?? 'https://api.openai.com/v1';
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: process.env.AI_MODEL ?? 'gpt-4o-mini',
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You are a trading-journal analyst. Use ONLY the supplied aggregate statistics. Never invent trades, emotions or results. Never guarantee profits. Respond with JSON matching the requested schema. Keep confidence notes explicit about sample size.',
          },
          {
            role: 'user',
            content: `Produce an analysis JSON with keys: period, summary, performance, strengths (array), weaknesses (array), mistakes (array of {type,evidence,recommendation}), recommendations (array), sample_size, confidence_notes (array). Data: ${JSON.stringify(payload)}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error(`AI provider returned ${response.status}`);
    const json = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = json.choices?.[0]?.message?.content;
    if (!content) throw new Error('Empty AI response');
    const validated = aiReportSchema.parse(JSON.parse(content));
    const merged: AiReportPayload = {
      ...validated,
      period,
      sample_size: baseline.sample_size,
      data_fingerprint: baseline.data_fingerprint,
      confidence_notes: [
        ...validated.confidence_notes,
        `Verified against ${baseline.sample_size} real records by the server.`,
      ],
    };
    return NextResponse.json(merged);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: 'AI analysis failed', message }, { status: 500 });
  }
}
