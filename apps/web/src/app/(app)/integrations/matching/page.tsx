'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, GitCompareArrows, Link2, RefreshCw, ShieldQuestion } from 'lucide-react';
import { toast } from 'sonner';
import { formatDateTime, formatSignedMoney, pnlColorClass } from '@tradelog/ui';
import { useIntegrationApi } from '@/lib/integrations-ui/client';
import { useData } from '@/lib/data/data-provider';
import { Badge, Button, Card, CardContent, Select } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

interface ApiAlert {
  id: string;
  event_id?: string;
  symbol?: string;
  action?: string;
  price?: number;
  timeframe?: string;
  strategy?: string;
  received_at?: string;
  status?: string;
}

interface ApiCandidate {
  tradeId: string;
  score: number;
  reasons?: string[];
  priceDifference?: number;
  priceDifferencePercent?: number;
  executionDelaySeconds?: number;
}

interface ApiSuggestion {
  alertId: string;
  status: 'matched' | 'unmatched' | 'manually_linked';
  selectedTradeId?: string | null;
  ambiguous: boolean;
  score: number | null;
  reasons?: string[];
  candidates: ApiCandidate[];
}

const pct = (n?: number | null) => `${Math.round((n ?? 0) * 100)}%`;

export default function MatchingPage() {
  const { call, live } = useIntegrationApi();
  const { trades } = useData();
  const [suggestions, setSuggestions] = useState<ApiSuggestion[]>([]);
  const [alerts, setAlerts] = useState<ApiAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [manualChoice, setManualChoice] = useState<Record<string, string>>({});

  const tradeMap = useMemo(() => new Map(trades.map((t) => [t.id, t])), [trades]);

  const load = useCallback(async () => {
    setLoading(true);
    const [matchRes, alertRes] = await Promise.all([
      call<{ suggestions?: ApiSuggestion[] }>('/api/integrations/matches'),
      call<{ alerts?: ApiAlert[] }>('/api/integrations/tradingview/alerts?limit=200'),
    ]);
    if (matchRes.ok) setSuggestions(matchRes.data?.suggestions ?? []);
    if (alertRes.ok) setAlerts(alertRes.data?.alerts ?? []);
    setLoading(false);
  }, [call]);

  useEffect(() => {
    void load();
  }, [load]);

  const alertMap = useMemo(() => new Map(alerts.map((a) => [a.id, a])), [alerts]);
  const stats = useMemo(() => ({
    total: suggestions.length,
    ambiguous: suggestions.filter((r) => r.ambiguous).length,
    matched: suggestions.filter((r) => r.status === 'matched' || r.status === 'manually_linked').length,
    unmatched: suggestions.filter((r) => r.status === 'unmatched').length,
  }), [suggestions]);

  async function link(alertId: string, tradeId: string) {
    setBusy(alertId);
    const res = await call('/api/integrations/matches', {
      method: 'POST',
      body: { alert_id: alertId, trade_id: tradeId },
    });
    setBusy(null);
    if (!res.ok) toast.error(res.error ?? 'Could not link signal to trade');
    else toast.success('Signal linked to the selected trade');
    void load();
  }

  return (
    <div className="jl-enter space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl border border-accent/25 bg-accent/10 text-accent"><GitCompareArrows className="h-5 w-5" /></span>
          <div>
            <h2 className="text-[17px] font-semibold tracking-tight">TradingView Signal ↔ Actual Trade Matching</h2>
            <p className="mt-0.5 text-[11px] text-muted">Compare chart signals with real MT4/MT5 executions — ambiguous cases always require your confirmation</p>
          </div>
        </div>
        <Button variant="outline" size="sm" disabled={!live || loading} onClick={() => void load()}>
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} /> Refresh
        </Button>
      </div>

      {!live && (
        <div className="rounded-xl border border-warning/25 bg-warning/[0.06] p-3 text-[11px] text-muted">
          Live mode is required to load real alerts and trades. Nothing is simulated here.
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {[
          { label: 'Alerts analysed', value: stats.total, icon: GitCompareArrows, cls: 'text-foreground' },
          { label: 'Matched', value: stats.matched, icon: CheckCircle2, cls: 'text-profit' },
          { label: 'Needs review', value: stats.ambiguous, icon: ShieldQuestion, cls: 'text-warning' },
          { label: 'Unmatched', value: stats.unmatched, icon: AlertTriangle, cls: 'text-muted' },
        ].map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.label} className="flex items-center justify-between p-4">
              <div><p className="eyebrow">{s.label}</p><p className={cn('num mt-2 text-xl font-semibold', s.cls)}>{s.value}</p></div>
              <Icon className={cn('h-4 w-4', s.cls)} />
            </Card>
          );
        })}
      </div>

      <Card>
        <CardContent className="pt-5">
          {loading ? (
            <p className="py-14 text-center text-[11px] text-muted">Loading suggestions…</p>
          ) : suggestions.length === 0 ? (
            <div className="py-14 text-center">
              <GitCompareArrows className="mx-auto h-7 w-7 text-muted/50" />
              <p className="mt-3 text-[12px] font-semibold">No alerts to match yet</p>
              <p className="mx-auto mt-1 max-w-md text-[11px] text-muted">
                Receive a TradingView alert and record a manual trade. Suggestions appear here only when both exist.
              </p>
              <Link href="/integrations/tradingview" className="mt-4 inline-block text-[11px] font-semibold text-accent hover:underline">Open TradingView integration →</Link>
            </div>
          ) : (
            <div className="space-y-4">
              {suggestions.map((row) => {
                const alert = alertMap.get(row.alertId);
                const candidates = row.candidates ?? [];
                const best = candidates[0];
                const chosen = manualChoice[row.alertId] ?? row.selectedTradeId ?? best?.tradeId;
                return (
                  <div key={row.alertId} className="overflow-hidden rounded-xl border border-border bg-secondary/30">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="text-[13px] font-semibold">{alert?.symbol ?? '—'}</span>
                        <Badge variant={(alert?.action ?? '').toUpperCase() === 'BUY' ? 'profit' : 'loss'}>{alert?.action ?? '—'}</Badge>
                        <span className="text-[11px] text-muted">Signal <span className="num font-semibold text-foreground">{alert?.price ?? '—'}</span></span>
                        <span className="text-[11px] text-muted">{alert?.timeframe ?? '—'} · {alert?.strategy ?? 'No strategy'}</span>
                        <span className="text-[10px] text-muted/70">{alert?.received_at ? formatDateTime(alert.received_at) : ''}</span>
                      </div>
                      <Badge variant={row.status === 'matched' ? 'profit' : row.status === 'manually_linked' ? 'accent' : row.ambiguous ? 'warning' : 'default'}>
                        {row.status}{row.ambiguous ? ' · ambiguous' : ''}
                      </Badge>
                    </div>

                    {row.ambiguous && (
                      <div className="flex items-start gap-2 border-b border-warning/20 bg-warning/[0.06] px-4 py-2.5 text-[11px] text-warning">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        Multiple plausible executions found. Automatic matching is disabled — choose the correct trade manually.
                      </div>
                    )}

                    <div className="px-4 py-3">
                      {row.reasons && row.reasons.length > 0 && !row.ambiguous && (
                        <div className="mb-3 flex flex-wrap gap-1.5">
                          {row.reasons.map((r) => <span key={r} className="rounded border border-border bg-background/60 px-2 py-0.5 text-[10px] text-muted">{r}</span>)}
                        </div>
                      )}

                      {candidates.length === 0 ? (
                        <p className="py-4 text-center text-[11px] text-muted">No candidate trades within the matching window.</p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-[11px]">
                            <thead>
                              <tr className="border-b border-border text-[10px] uppercase tracking-wide text-muted">
                                <th className="py-2 text-left">Actual trade</th>
                                <th className="py-2 text-left">Execution time</th>
                                <th className="py-2 text-right">Delay</th>
                                <th className="py-2 text-right">Price diff</th>
                                <th className="py-2 text-right">Score</th>
                                <th className="py-2 text-right">Result</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border/60">
                              {candidates.map((c) => {
                                const trade = tradeMap.get(c.tradeId);
                                return (
                                  <tr key={c.tradeId} className={cn(chosen === c.tradeId && 'bg-profit/[0.04]')}>
                                    <td className="py-2 font-semibold">{trade?.instrument ?? '—'} <span className="num text-muted">{trade?.entryPrice ?? '—'}</span></td>
                                    <td className="py-2 text-muted">{trade?.entryAt ? formatDateTime(trade.entryAt) : '—'}</td>
                                    <td className="py-2 text-right num">{c.executionDelaySeconds ?? '—'}s</td>
                                    <td className="py-2 text-right num">{c.priceDifference ?? '—'}</td>
                                    <td className="py-2 text-right num font-semibold text-accent">{pct(c.score)}</td>
                                    <td className={cn('py-2 text-right num font-semibold', pnlColorClass(trade?.netPnl))}>{formatSignedMoney(trade?.netPnl)}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {best?.reasons && best.reasons.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {best.reasons.map((r) => <span key={r} className="rounded border border-border bg-background/60 px-2 py-0.5 text-[10px] text-muted">{r}</span>)}
                        </div>
                      )}

                      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                        <Select
                          value={chosen ?? ''}
                          onChange={(e) => setManualChoice((p) => ({ ...p, [row.alertId]: e.target.value }))}
                          className="h-8 w-64 text-[11px]"
                          aria-label="Choose trade to link"
                        >
                          {candidates.map((c) => {
                            const t = tradeMap.get(c.tradeId);
                            return <option key={c.tradeId} value={c.tradeId}>{t?.instrument ?? 'Trade'} · {t?.entryAt ? formatDateTime(t.entryAt) : c.tradeId}</option>;
                          })}
                        </Select>
                        <Button size="sm" disabled={!live || busy === row.alertId || !chosen} onClick={() => chosen && void link(row.alertId, chosen)}>
                          <Link2 className="h-3.5 w-3.5" /> {row.ambiguous ? 'Confirm Manual Link' : 'Link to Trade'}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
