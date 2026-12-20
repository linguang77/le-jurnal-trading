// TRADELOG PRO — Supabase Edge Function (server-side only).
// Authenticates the caller, reads only their RLS-scoped trades, builds aggregate
// statistics, calls the configured LLM with those aggregates, and returns a
// validated structured report. The service-role key is NEVER sent to clients.
//
// Deploy: supabase functions deploy ai-analyst
// Secrets: supabase secrets set AI_API_KEY=... AI_MODEL=gpt-4o-mini

import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type Report = {
  period: string;
  summary: string;
  performance: Record<string, number | string>;
  strengths: string[];
  weaknesses: string[];
  mistakes: Array<{ type: string; evidence: string; recommendation: string }>;
  recommendations: string[];
  sample_size: number;
  confidence_notes: string[];
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.replace(/^Bearer\s+/i, '');
    if (!token) return json({ error: 'Unauthorized' }, 401);

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const client = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false },
    });
    const { data: userData, error: userError } = await client.auth.getUser(token);
    if (userError || !userData.user) return json({ error: 'Unauthorized' }, 401);

    const body = await req.json() as { period?: string };
    const period = ['weekly', 'monthly', 'quarterly', 'yearly'].includes(body.period ?? '')
      ? body.period!
      : 'monthly';
    const days = period === 'weekly' ? 7 : period === 'monthly' ? 30 : period === 'quarterly' ? 90 : 365;
    const since = new Date(Date.now() - days * 86400000).toISOString();

    // RLS guarantees these are the caller's records; explicit filter is defence in depth.
    const { data: trades, error } = await client
      .from('trades')
      .select('id, net_pnl, gross_pnl, commission, swap, funding_fee, initial_risk, r_multiple, strategy, instrument, emotional_condition, entry_at, exit_at')
      .eq('user_id', userData.user.id)
      .gte('exit_at', since)
      .limit(5000);
    if (error) throw error;

    const closed = (trades ?? []).filter((t) => t.status === undefined || t.exit_at);
    const pnls = closed.map((t) => Number(t.net_pnl ?? 0));
    const wins = pnls.filter((v) => v > 0);
    const losses = pnls.filter((v) => v < 0);
    const grossProfit = wins.reduce((a, b) => a + b, 0);
    const grossLoss = Math.abs(losses.reduce((a, b) => a + b, 0));
    const stats: Report['performance'] = {
      closed_trades: closed.length,
      net_profit: Number(pnls.reduce((a, b) => a + b, 0).toFixed(2)),
      win_rate: closed.length ? Number(((wins.length / closed.length) * 100).toFixed(2)) : 0,
      profit_factor: grossLoss > 0 ? Number((grossProfit / grossLoss).toFixed(2)) : 0,
      average_r_multiple: closed.length
        ? Number((closed.reduce((a, t) => a + Number(t.r_multiple ?? 0), 0) / closed.length).toFixed(2))
        : 0,
    };

    const baseline: Report = {
      period,
      summary: `Analysis of ${closed.length} closed trades: net ${stats.net_profit}, win rate ${stats.win_rate}%.`,
      performance: stats,
      strengths: [],
      weaknesses: [],
      mistakes: [],
      recommendations: [
        'Maintain at least 20 closed trades per strategy before ranking performance.',
      ],
      sample_size: closed.length,
      confidence_notes: [
        `Based on ${closed.length} real records fetched with the caller's authenticated session.`,
        'Past performance does not guarantee future results.',
      ],
    };

    const apiKey = Deno.env.get('AI_API_KEY');
    if (!apiKey) {
      return json({
        ...baseline,
        confidence_notes: [...baseline.confidence_notes, 'LLM not configured in Edge Function; deterministic baseline returned.'],
      });
    }

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: Deno.env.get('AI_MODEL') ?? 'gpt-4o-mini',
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: 'Analyse only the supplied aggregate statistics. Never invent trades, emotions or guarantees. Return JSON with keys: summary, strengths[], weaknesses[], mistakes[{type,evidence,recommendation}], recommendations[], confidence_notes[].',
          },
          { role: 'user', content: JSON.stringify(baseline) },
        ],
      }),
    });
    if (!response.ok) throw new Error(`LLM provider returned ${response.status}`);
    const llm = await response.json();
    const content = llm?.choices?.[0]?.message?.content;
    if (!content) throw new Error('Empty LLM response');
    const generated = JSON.parse(content) as Partial<Report>;

    return json({
      ...baseline,
      ...generated,
      period,
      sample_size: closed.length,
      performance: stats, // server-computed values cannot be overridden by the LLM
    });
  } catch (error) {
    return json({ error: 'AI analysis failed', message: error instanceof Error ? error.message : String(error) }, 500);
  }
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
