'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Copy,
  Download,
  PlugZap,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatDateTime } from '@tradelog/ui';
import { useIntegrationApi } from '@/lib/integrations-ui/client';
import { useData } from '@/lib/data/data-provider';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

type Platform = 'MT4' | 'MT5';

interface StagedRow {
  id: string;
  external_id?: string;
  platform?: string;
  record_type?: string;
  sync_status?: string;
  last_seen_at?: string;
  normalized_payload?: {
    instrument?: string;
    side?: string;
    entryPrice?: number;
    exitPrice?: number;
    lotSize?: number;
    netPnl?: number;
    entryAt?: string;
    exitAt?: string;
    status?: string;
  };
}

interface Summary {
  connections?: {
    total?: number;
    by_platform?: Record<string, number>;
    by_status?: Record<string, number>;
  };
  last_sync_at?: string | null;
  imported_trades?: number;
  staged_pending?: number;
  failed_jobs?: number;
  recent_logs?: Array<{ id: string; level: string; message: string; created_at: string }>;
}

function statusOf(summary: Summary | null, failed: number): { label: string; tone: 'profit' | 'warning' | 'loss' | 'default' } {
  if (failed > 0) return { label: 'Sync Failed', tone: 'loss' };
  if (!summary?.connections?.total) return { label: 'Not Connected', tone: 'default' };
  const byStatus = summary.connections.by_status ?? {};
  if ((byStatus.synchronizing ?? 0) > 0) return { label: 'Synchronizing', tone: 'warning' };
  if ((byStatus.active ?? 0) > 0 || (byStatus.connected ?? 0) > 0) return { label: 'Connected', tone: 'profit' };
  if ((byStatus.error ?? 0) > 0) return { label: 'Sync Failed', tone: 'loss' };
  return { label: 'Disconnected', tone: 'default' };
}

export function PlatformIntegrationPage({ platform }: { platform: Platform }) {
  const { call, live } = useIntegrationApi();
  const { account } = useData();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [staged, setStaged] = useState<StagedRow[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [from, setFrom] = useState(() => new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [statusFilter, setStatusFilter] = useState('pending');
  const [busy, setBusy] = useState<string | null>(null);
  const [connectionName, setConnectionName] = useState(`${platform} Main Account`);
  const [apiKey, setApiKey] = useState('');
  const [lastApiKey, setLastApiKey] = useState('');
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-domain.example';
  const webhookUrl = `${origin}/api/integrations/mt/sync`;

  const refresh = useCallback(async () => {
    const [s, p] = await Promise.all([
      call<Summary>('/api/integrations/mt/summary'),
      call<{ rows?: StagedRow[] }>(
        `/api/integrations/mt/staged?platform=${platform}` +
        `&from=${encodeURIComponent(new Date(`${from}T00:00:00Z`).toISOString())}` +
        `&to=${encodeURIComponent(new Date(`${to}T23:59:59Z`).toISOString())}` +
        `&status=${statusFilter}`,
      ),
    ]);
    if (s.ok) setSummary(s.data);
    if (p.ok) setStaged(p.data?.rows ?? []);
    return { s, p };
  }, [call, platform, from, to, statusFilter]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const status = statusOf(summary, summary?.failed_jobs ?? 0);
  const pending = staged.filter((r) => (r.sync_status ?? 'pending') === 'pending');

  async function saveConnection() {
    if (!apiKey.trim() || apiKey.trim().length < 16) {
      toast.error('API key must be at least 16 characters');
      return;
    }
    if (!account) {
      toast.error('No trading account available');
      return;
    }
    setBusy('connection');
    const res = await call('/api/integrations/mt/connections', {
      method: 'POST',
      body: { platform, accountId: account.id, connectionName, apiKey: apiKey.trim() },
    });
    setBusy(null);
    if (!res.ok) {
      toast.error(res.error ?? 'Could not save connection');
      return;
    }
    setLastApiKey(apiKey.trim());
    setApiKey('');
    toast.success('Connection saved — the API key is stored as a hash only');
    void refresh();
  }

  async function importRows(ids: string[], action: string) {
    if (!ids.length) {
      toast.error('No trades selected');
      return;
    }
    setBusy(action);
    const res = await call<{ imported?: number; skipped?: number; failed?: number }>('/api/integrations/mt/staged/import', {
      method: 'POST',
      body: { ids },
    });
    setBusy(null);
    if (!res.ok) {
      toast.error(res.error ?? 'Import failed');
      return;
    }
    toast.success(`Imported ${res.data?.imported ?? 0} · skipped ${res.data?.skipped ?? 0} · failed ${res.data?.failed ?? 0}`);
    setSelected(new Set());
    void refresh();
  }

  async function retryFailed() {
    setBusy('retry');
    const jobsRes = await call<{ jobs?: Array<{ id: string; status: string }> }>('/api/integrations/mt/jobs?limit=100');
    const failed = (jobsRes.data?.jobs ?? []).filter((j) => j.status === 'failed').map((j) => j.id);
    let retried = 0;
    for (const jobId of failed) {
      const res = await call('/api/integrations/mt/jobs', { method: 'POST', body: { action: 'retry', jobId } });
      if (res.ok) retried += 1;
    }
    setBusy(null);
    if (!jobsRes.ok) toast.error(jobsRes.error ?? 'Could not load jobs');
    else if (failed.length === 0) toast.success('No failed jobs to retry');
    else toast.success(`${retried} of ${failed.length} failed jobs queued for retry`);
    void refresh();
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied`);
    } catch {
      toast.error('Clipboard unavailable');
    }
  }

  const setupSteps = useMemo(
    () => [
      `Copy LE_JURNAL_${platform}_SYNC.mq${platform === 'MT4' ? '4' : '5'} into MQL${platform === 'MT4' ? '4' : '5'}/Experts and compile in MetaEditor.`,
      'Enable Algo Trading and attach the EA to any chart.',
      `In Tools → Options → Expert Advisors → Allow WebRequest, add: ${new URL(webhookUrl).origin}`,
      'Set ApiBaseUrl and ApiKey in the EA inputs to the values below, then reload the chart.',
      'Start with DryRun = true and a demo account. Check the Experts log before enabling live sync.',
    ],
    [platform, webhookUrl],
  );

  return (
    <div className="jl-enter space-y-4">
      {!live && (
        <div className="flex items-start gap-3 rounded-xl border border-warning/25 bg-warning/[0.06] p-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <div>
            <p className="text-[12px] font-semibold text-warning">Live mode required</p>
            <p className="mt-0.5 text-[11px] text-muted">
              Integration controls execute against your own Supabase project. Configure Supabase in Settings to use them. In demo mode all actions are intentionally disabled — no sync is simulated.
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl border border-accent/25 bg-accent/10 text-accent">
            <Terminal className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-[17px] font-semibold tracking-tight">{platform} Integration</h2>
            <p className="mt-0.5 text-[11px] text-muted">Automatic and manual synchronization through a shared idempotent engine</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={status.tone}>{status.label}</Badge>
          <Button variant="outline" size="sm" disabled={!live || busy !== null} onClick={() => void refresh()}>
            <RefreshCw className={cn('h-3.5 w-3.5', busy && 'animate-spin')} /> Refresh
          </Button>
        </div>
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-2">
          {/* Connection */}
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2"><PlugZap className="h-4 w-4 text-accent" /> Connection</CardTitle>
              <Badge variant="outline">{summary?.connections?.total ?? 0} configured</Badge>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Connection name</Label>
                  <Input value={connectionName} onChange={(e) => setConnectionName(e.target.value)} disabled={!live} />
                </div>
                <div className="space-y-1.5">
                  <Label>API key (stored as hash)</Label>
                  <Input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="Paste the key configured in the EA" disabled={!live} autoComplete="off" />
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1 rounded-lg border border-border bg-secondary/50 p-2">
                  <p className="eyebrow">API endpoint</p>
                  <p className="truncate font-mono text-[10px] text-muted">{webhookUrl}</p>
                </div>
                <Button variant="ghost" size="icon" onClick={() => void copy(webhookUrl, 'Endpoint')} aria-label="Copy endpoint"><Copy className="h-4 w-4" /></Button>
                <Button size="sm" disabled={!live || busy === 'connection'} onClick={() => void saveConnection()}>Save connection</Button>
              </div>
              {summary?.connections?.total ? (
                <div className="mt-3 flex items-center justify-between rounded-lg border border-border bg-surface/40 px-3 py-2 text-[11px]">
                  <span className="font-medium">{platform} connections</span>
                  <span className="text-muted">
                    {Object.entries(summary.connections.by_status ?? {}).map(([k, v]) => `${k}: ${v}`).join(' · ') || 'active'}
                  </span>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {/* Copy-paste EA configuration — makes setup easy for other people */}
          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2"><Copy className="h-4 w-4 text-accent" /> Siap pakai untuk EA {platform}</CardTitle>
                <p className="mt-0.5 text-[10px] text-muted">
                  Salin nilai ini ke input EA. Kunci hanya disimpan sebagai hash; teks asli hanya tampil di sesi ini.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={!lastApiKey}
                onClick={() => void copy(
                  `InpApiBaseUrl=${new URL(webhookUrl).origin}\nInpApiKey=${lastApiKey}\nInpAccountLabel=${connectionName}\nInpDryRun=true`,
                  'Semua input EA',
                )}
              >
                <Copy className="h-3.5 w-3.5" /> Salin semua
              </Button>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {[
                  { label: 'InpApiBaseUrl', value: new URL(webhookUrl).origin },
                  { label: 'InpApiKey', value: lastApiKey || '— simpan koneksi untuk melihat —' },
                  { label: 'InpAccountLabel', value: connectionName },
                  { label: 'InpDryRun', value: 'true' },
                ].map((row) => (
                  <div key={row.label} className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2">
                    <code className="w-40 shrink-0 text-[11px] font-semibold text-foreground">{row.label}</code>
                    <code className="min-w-0 flex-1 truncate text-[11px] text-muted">{row.value}</code>
                    <Button variant="ghost" size="icon" disabled={!lastApiKey} onClick={() => void copy(row.value, row.label)} aria-label={`Salin ${row.label}`}>
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[10px] leading-relaxed text-muted/80">
                Untuk orang lain, ganti origin dengan HTTPS publik Anda (mis. <code>https://jurnal.example.com</code>) dan daftarkan origin itu di MetaTrader → Allow WebRequest. Tanpa itu EA mendapat error 4066.
              </p>
            </CardContent>
          </Card>

          {/* Manual sync */}
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2"><RefreshCw className="h-4 w-4 text-accent" /> Manual Synchronization</CardTitle>
              <Badge variant="outline">{pending.length} pending in preview</Badge>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-end gap-2">
                <div className="space-y-1.5">
                  <Label>From</Label>
                  <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" disabled={!live} />
                </div>
                <div className="space-y-1.5">
                  <Label>To</Label>
                  <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" disabled={!live} />
                </div>
                <div className="space-y-1.5">
                  <Label>Status</Label>
                  <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-10 rounded-lg border border-border bg-secondary/80 px-3 text-[12px]" disabled={!live}>
                    <option value="pending">Pending</option>
                    <option value="imported">Imported</option>
                    <option value="failed">Failed</option>
                    <option value="all">All</option>
                  </select>
                </div>
                <div className="ml-auto flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" disabled={!live || busy !== null} onClick={() => void refresh()}>Preview</Button>
                  <Button variant="outline" size="sm" disabled={!live || busy !== null} onClick={() => void importRows(pending.map((r) => r.id), 'sync-now')}>Sync Now</Button>
                  <Button variant="outline" size="sm" disabled={!live || busy !== null} onClick={() => void retryFailed()}>
                    <RotateCcw className="h-3.5 w-3.5" /> Retry Failed
                  </Button>
                  <Button size="sm" disabled={!live || busy !== null || pending.length === 0} onClick={() => void importRows(staged.map((r) => r.id), 'sync-all')}>
                    <Download className="h-3.5 w-3.5" /> Sync All History
                  </Button>
                </div>
              </div>

              <div className="mt-4 overflow-hidden rounded-lg border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10" />
                      <TableHead>External ID</TableHead><TableHead>Symbol</TableHead><TableHead>Side</TableHead>
                      <TableHead>Type</TableHead><TableHead className="text-right">Entry</TableHead>
                      <TableHead className="text-right">Lot</TableHead><TableHead className="text-right">Net P&amp;L</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {staged.length === 0 ? (
                      <TableRow><TableCell colSpan={9} className="py-10 text-center text-[11px] text-muted">
                        No staged transactions in this range. The EA pushes data to the endpoint above; it appears here for review.
                      </TableCell></TableRow>
                    ) : (
                      staged.map((row) => {
                        const p = row.normalized_payload ?? {};
                        const checked = selected.has(row.id);
                        return (
                          <TableRow key={row.id}>
                            <TableCell>
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={!live || row.sync_status === 'imported'}
                                onChange={(e) => {
                                  const next = new Set(selected);
                                  if (e.target.checked) next.add(row.id);
                                  else next.delete(row.id);
                                  setSelected(next);
                                }}
                              />
                            </TableCell>
                            <TableCell className="max-w-[180px] truncate font-mono text-[10px] text-muted">{row.external_id ?? row.id}</TableCell>
                            <TableCell className="text-[12px] font-semibold">{p.instrument ?? '—'}</TableCell>
                            <TableCell className="text-[11px] uppercase text-muted">{p.side ?? '—'}</TableCell>
                            <TableCell className="text-[11px] text-muted">{row.record_type ?? 'trade'}</TableCell>
                            <TableCell className="text-right text-[11px] num text-muted">{p.entryPrice ?? '—'}</TableCell>
                            <TableCell className="text-right text-[11px] num text-muted">{p.lotSize ?? '—'}</TableCell>
                            <TableCell className={cn('text-right text-[11px] num font-semibold', (p.netPnl ?? 0) >= 0 ? 'text-profit' : 'text-loss')}>{p.netPnl ?? '—'}</TableCell>
                            <TableCell><Badge variant={row.sync_status === 'imported' ? 'profit' : row.sync_status === 'failed' ? 'loss' : 'warning'}>{row.sync_status ?? 'pending'}</Badge></TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              <div className="mt-3 flex items-center justify-between">
                <p className="text-[10px] text-muted">{selected.size} selected · duplicates are always skipped by idempotency key</p>
                <Button size="sm" disabled={!live || selected.size === 0 || busy !== null} onClick={() => void importRows([...selected], 'selected')}>
                  Sync Selected Trades
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Sync logs */}
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Server className="h-4 w-4 text-accent" /> Sync Logs</CardTitle></CardHeader>
            <CardContent>
              {!summary?.recent_logs?.length ? (
                <p className="py-6 text-center text-[11px] text-muted">No sync activity recorded yet.</p>
              ) : (
                <div className="max-h-64 space-y-1.5 overflow-y-auto font-mono text-[10px]">
                  {summary.recent_logs!.map((log) => (
                    <div key={log.id} className="flex gap-2 rounded bg-secondary/50 px-2 py-1.5">
                      <span className="shrink-0 text-muted">{formatDateTime(log.created_at)}</span>
                      <span className={cn('shrink-0 uppercase', log.level === 'error' ? 'text-loss' : log.level === 'warn' ? 'text-warning' : 'text-accent')}>{log.level}</span>
                      <span className="text-foreground/80">{log.message}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right rail */}
        <div className="space-y-3">
          <Card>
            <CardHeader><CardTitle>Connection Status</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {[
                { label: 'Status', value: status.label, icon: ShieldCheck },
                { label: 'Last sync', value: summary?.last_sync_at ? formatDateTime(summary.last_sync_at) : 'Never', icon: Clock3 },
                { label: 'Imported trades', value: String(summary?.imported_trades ?? 0), icon: CheckCircle2 },
                { label: 'Failed transactions', value: String(summary?.failed_jobs ?? 0), icon: AlertTriangle },
                { label: 'Pending preview', value: String(summary?.staged_pending ?? 0), icon: RefreshCw },
              ].map((row) => {
                const Icon = row.icon;
                return (
                  <div key={row.label} className="flex items-center justify-between border-b border-border/60 pb-2 last:border-0">
                    <span className="flex items-center gap-2 text-[11px] text-muted"><Icon className="h-3.5 w-3.5" /> {row.label}</span>
                    <span className="text-[11px] font-semibold">{row.value}</span>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Installation</CardTitle></CardHeader>
            <CardContent>
              <ol className="space-y-2.5">
                {setupSteps.map((step, i) => (
                  <li key={step} className="flex gap-2.5 text-[11px] leading-relaxed text-muted">
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-accent/30 bg-accent/10 text-[10px] font-bold text-accent">{i + 1}</span>
                    {step}
                  </li>
                ))}
              </ol>
              <div className="mt-4 rounded-lg border border-warning/25 bg-warning/[0.06] p-2.5 text-[10px] leading-relaxed text-warning">
                WebRequest is unavailable in the Strategy Tester. Test with a demo terminal and the mock API instead. Never use HTTP (non-TLS) outside localhost.
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Idempotency</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-[11px] leading-relaxed text-muted">
              <p>Every record carries a stable external ID (<code className="font-mono text-accent">{platform}_&lt;account&gt;_&lt;ticket&gt;</code>) and a unique constraint. Auto sync and manual sync share the same key, so running both can never create a duplicate trade.</p>
              <p className="text-[10px]">Conflicts are logged and reported as skipped — never silently dropped.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
