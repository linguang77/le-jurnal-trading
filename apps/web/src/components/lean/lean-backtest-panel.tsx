'use client';

import { useCallback, useEffect, useState } from 'react';
import { Activity, Play, RefreshCw, Server } from 'lucide-react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Select } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';
import { getSupabaseClient } from '@/lib/supabase/client';

interface LeanRunSummary {
  algorithm: string;
  fileName: string;
  modifiedAt: string;
  status: string;
  startEquity: number | null;
  endEquity: number | null;
  netProfitPercent: number | null;
  drawdownPercent: number | null;
  sharpeRatio: number | null;
  totalOrders: number | null;
  winRatePercent: number | null;
  totalFees: number | null;
  statistics: Record<string, string>;
}

interface LeanResponse {
  runs?: LeanRunSummary[];
  resultsDirectory?: string;
  configuredAlgorithm?: string | null;
  engineAvailable?: boolean;
  error?: string;
}

function num(value: number | null, digits = 2): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function LeanBacktestPanel() {
  const [data, setData] = useState<LeanResponse | null>(null);
  const [selected, setSelected] = useState('');
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/lean/backtest', { cache: 'no-store' });
      const body = (await response.json()) as LeanResponse;
      if (!response.ok) throw new Error(body.error ?? `HTTP ${response.status}`);
      setData(body);
      const first = body.runs?.[0]?.algorithm ?? '';
      setSelected((current) => (current && body.runs?.some((r) => r.algorithm === current) ? current : first));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat hasil LEAN');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function runBacktest() {
    setRunning(true);
    setError(null);
    try {
      const supabase = getSupabaseClient();
      const session = supabase ? (await supabase.auth.getSession()).data.session : null;
      const response = await fetch('/api/lean/backtest', {
        method: 'POST',
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined,
      });
      const body = (await response.json()) as LeanResponse;
      if (!response.ok) throw new Error(body.error ?? `HTTP ${response.status}`);
      setData(body);
      if (body.runs?.[0]) setSelected(body.runs[0].algorithm);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menjalankan backtest');
    } finally {
      setRunning(false);
    }
  }

  const run = data?.runs?.find((item) => item.algorithm === selected) ?? data?.runs?.[0] ?? null;

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-accent" /> LEAN Engine — Backtest
          </CardTitle>
          <p className="mt-0.5 text-[10px] text-muted">
            Angka berasal langsung dari artifacts QuantConnect/LEAN, tidak dihitung ulang di UI.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {data?.engineAvailable !== undefined && (
            <Badge variant={data.engineAvailable ? 'profit' : 'warning'}>
              <Server className="mr-1 h-3 w-3" /> {data.engineAvailable ? 'Engine siap' : 'Engine tidak ditemukan'}
            </Badge>
          )}
          <Button variant="outline" size="sm" disabled={loading || running} onClick={() => void load()}>
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} /> Muat ulang
          </Button>
          <Button size="sm" disabled={running || !data?.engineAvailable} onClick={() => void runBacktest()}>
            <Play className="h-3.5 w-3.5" /> {running ? 'Menjalankan…' : 'Jalankan backtest'}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {error && (
          <div className="mb-3 rounded-lg border border-loss/25 bg-loss/[0.06] p-3 text-[11px] text-loss">{error}</div>
        )}
        {loading && !data ? (
          <p className="py-8 text-center text-[11px] text-muted">Membaca hasil backtest…</p>
        ) : !run ? (
          <EmptyState
            title="Belum ada hasil backtest"
            description="Jalankan LEAN sekali melalui jalankan-lean.cmd, lalu muat ulang panel ini."
          />
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Select value={run.algorithm} onChange={(e) => setSelected(e.target.value)} aria-label="Pilih hasil backtest" className="h-8 w-auto min-w-[220px] text-[11px]">
                {data?.runs?.map((item) => (
                  <option key={item.fileName} value={item.algorithm}>
                    {item.algorithm} · {new Date(item.modifiedAt).toLocaleString('id-ID')}
                  </option>
                ))}
              </Select>
              <Badge variant={run.status === 'Completed' ? 'profit' : 'warning'}>{run.status}</Badge>
              <span className="text-[10px] text-muted">Config: {data?.configuredAlgorithm ?? '—'}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
              <Metric label="End Equity" value={run.endEquity === null ? '—' : `$${num(run.endEquity)}`} tone={run.endEquity !== null && run.startEquity !== null && run.endEquity >= run.startEquity ? 'profit' : 'loss'} />
              <Metric label="Net Profit" value={run.netProfitPercent === null ? '—' : `${num(run.netProfitPercent, 3)}%`} tone={run.netProfitPercent !== null && run.netProfitPercent >= 0 ? 'profit' : 'loss'} />
              <Metric label="Drawdown" value={run.drawdownPercent === null ? '—' : `${num(run.drawdownPercent, 3)}%`} />
              <Metric label="Sharpe" value={num(run.sharpeRatio)} />
              <Metric label="Win Rate" value={run.winRatePercent === null ? '—' : `${num(run.winRatePercent, 1)}%`} />
              <Metric label="Total Orders" value={run.totalOrders === null ? '—' : num(run.totalOrders, 0)} />
              <Metric label="Total Fees" value={run.totalFees === null ? '—' : `$${num(run.totalFees)}`} />
            </div>
            <p className="mt-3 text-[9px] text-muted/70">
              Sumber: {data?.resultsDirectory} · artifact LEAN lokal · tidak dihitung ulang di UI
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: 'profit' | 'loss' }) {
  return (
    <div className="rounded-lg border border-border bg-secondary/40 p-2.5">
      <p className="eyebrow">{label}</p>
      <p className={cn('num mt-1 text-sm font-semibold', tone === 'profit' ? 'text-profit' : tone === 'loss' ? 'text-loss' : 'text-foreground')}>{value}</p>
    </div>
  );
}
