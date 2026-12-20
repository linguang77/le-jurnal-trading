'use client';

import { useState } from 'react';
import { Bot, Loader2, ShieldCheck, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import type { AiReportPayload } from '@tradelog/shared-types';
import { formatMoney } from '@tradelog/ui';
import { useData } from '@/lib/data/data-provider';
import { getSupabaseClient } from '@/lib/supabase/client';
import { Button, Card, CardContent, CardHeader, CardTitle, Select } from '@/components/ui/primitives';
import { MarketAssistant } from '@/components/ai/market-assistant';

const PERIODS = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'yearly', label: 'Yearly' },
] as const;

export default function AiPage() {
  const { mode } = useData();
  const [period, setPeriod] = useState<AiReportPayload['period']>('monthly');
  const [report, setReport] = useState<AiReportPayload | null>(null);
  const [loading, setLoading] = useState(false);

  async function analyze() {
    setLoading(true);
    try {
      const supabase = getSupabaseClient();
      const token = mode === 'supabase' ? (await supabase?.auth.getSession())?.data.session?.access_token : undefined;
      const response = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ period }),
      });
      const data = (await response.json()) as AiReportPayload & { error?: string };
      if (!response.ok) throw new Error(data.error ?? 'Analysis failed');
      setReport(data);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not generate analysis');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">AI Trading Analyst</h2>
          <p className="text-xs text-muted">Evidence-based review of your actual recorded trades — never invented, never guaranteed.</p>
        </div>
        <div className="flex gap-2">
          <Select value={period} onChange={(e) => setPeriod(e.target.value as AiReportPayload['period'])} className="w-36">
            {PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </Select>
          <Button onClick={analyze} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {loading ? 'Analyzing…' : 'Generate report'}
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-lg border border-border bg-secondary/40 p-3 text-xs text-muted">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        <p>
          The server fetches your own records using your authenticated session. Only aggregate statistics (no email, names or trade content) are sent to an external LLM, and only when an API key is configured. Without a key, a local deterministic analyst produces the report. The AI never modifies trades and never guarantees profits.
        </p>
      </div>

      <Card>
        <CardHeader><CardTitle>Bahan apa yang dipakai Trading Coach?</CardTitle></CardHeader>
        <CardContent>
          <p className="text-[11px] leading-relaxed text-muted">
            Coach hanya menganalisis <span className="font-semibold text-foreground">catatan transaksi Anda sendiri</span> — bukan materi E-BOOK, bukan data contoh, dan bukan sinyal TradingView.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {[
              'Harga entry/exit, lot, stop loss, take profit, komisi & swap',
              'P&L bersih, R-multiple, risiko awal dan durasi transaksi',
              'Strategi, setup, instrumen, timeframe dan sesi trading',
              'Emosi, tingkat keyakinan, kesalahan, alasan masuk & keluar',
              'Aturan risiko personal (batas loss harian, drawdown, dll.)',
              'Jumlah sampel dan periode analisis (weekly/monthly/…)',
            ].map((item) => (
              <div key={item} className="flex gap-2 rounded-lg border border-border bg-surface/40 p-2.5 text-[11px] leading-relaxed text-muted">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" /> {item}
              </div>
            ))}
          </div>
          <p className="mt-3 text-[10px] text-muted/80">
            Materi di perpustakaan E-BOOK adalah referensi belajar Anda dan sengaja tidak dijadikan bahan analisis. Rekomendasi bersifat edukatif dan tidak menjamin keuntungan.
          </p>
        </CardContent>
      </Card>

      {!report ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-20 text-center">
            <Bot className="h-10 w-10 text-accent" />
            <p className="text-sm font-medium">No report generated yet</p>
            <p className="max-w-md text-xs text-muted">Choose a period and generate an analysis based on your real trade history.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Summary — {report.period}</CardTitle></CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed">{report.summary}</p>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {Object.entries(report.performance).slice(0, 8).map(([key, value]) => (
                  <div key={key} className="rounded-md border border-border bg-secondary/30 p-3">
                    <p className="text-[10px] uppercase tracking-wide text-muted">{key.replace(/_/g, ' ')}</p>
                    <p className="mt-1 text-sm font-semibold tabular-nums">{typeof value === 'number' ? (key.includes('profit') || key.includes('drawdown') ? formatMoney(value) : value.toFixed(2)) : value}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Strengths</CardTitle></CardHeader>
              <CardContent><ul className="list-disc space-y-1 pl-5 text-xs text-muted">{report.strengths.length ? report.strengths.map((s, i) => <li key={i}>{s}</li>) : <li>No clear strength identified in this sample.</li>}</ul></CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Weaknesses</CardTitle></CardHeader>
              <CardContent><ul className="list-disc space-y-1 pl-5 text-xs text-muted">{report.weaknesses.length ? report.weaknesses.map((s, i) => <li key={i}>{s}</li>) : <li>None identified from the available data.</li>}</ul></CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader><CardTitle>Detected mistakes (with evidence)</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {report.mistakes.length === 0 ? (
                <p className="text-xs text-muted">No mistake patterns were detected in the recorded data.</p>
              ) : (
                report.mistakes.map((m, i) => (
                  <div key={i} className="rounded-md border border-loss/25 bg-loss/5 p-3">
                    <p className="text-sm font-medium text-loss">{m.type}</p>
                    <p className="mt-1 text-xs text-muted"><span className="text-foreground/80">Evidence: </span>{m.evidence}</p>
                    <p className="mt-1 text-xs text-muted"><span className="text-foreground/80">Suggestion: </span>{m.recommendation}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Recommendations</CardTitle></CardHeader>
              <CardContent><ol className="list-decimal space-y-1 pl-5 text-xs text-muted">{report.recommendations.map((r, i) => <li key={i}>{r}</li>)}</ol></CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Confidence &amp; data provenance</CardTitle></CardHeader>
              <CardContent>
                <ul className="list-disc space-y-1 pl-5 text-xs text-muted">{report.confidence_notes.map((c, i) => <li key={i}>{c}</li>)}</ul>
                <p className="mt-3 text-[10px] text-muted/70">Fingerprint {report.data_fingerprint.tradeIds[0]} · {report.data_fingerprint.tradeCount} records · {new Date(report.data_fingerprint.generatedAt).toLocaleString()}</p>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Asisten Pasar (assistant-ui)</CardTitle>
          <p className="mt-0.5 text-[10px] text-muted">
            Chat ini memakai runtime assistant-ui dan hanya menjawab dari berita RSS serta hasil backtest LEAN yang tersedia di server.
          </p>
        </CardHeader>
        <CardContent><MarketAssistant /></CardContent>
      </Card>
    </div>
  );
}
