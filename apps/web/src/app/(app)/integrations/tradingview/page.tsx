'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Radio,
  RefreshCw,
  Send,
  ShieldAlert,
  Webhook,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatDateTime } from '@tradelog/ui';
import { useIntegrationApi } from '@/lib/integrations-ui/client';
import { useData } from '@/lib/data/data-provider';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

interface AlertRow {
  id: string;
  event_id?: string;
  symbol?: string;
  action?: string;
  price?: number;
  timeframe?: string;
  strategy?: string;
  status?: string;
  received_at?: string;
  error?: string | null;
  linked_trade_id?: string | null;
}

export default function TradingViewIntegrationPage() {
  const { call, live } = useIntegrationApi();
  const { account } = useData();
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [secret, setSecret] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [hasConnection, setHasConnection] = useState(false);
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-domain.example';
  const webhookUrl = `${origin}/api/integrations/tradingview/webhook`;

  const load = useCallback(async () => {
    const [alertRes, connRes] = await Promise.all([
      call<{ alerts?: AlertRow[]; rows?: AlertRow[] }>(`/api/integrations/tradingview/alerts?status=${statusFilter}`),
      call<{ connections?: Array<{ platform: string }> }>('/api/integrations/mt/connections'),
    ]);
    if (alertRes.ok) setAlerts(alertRes.data?.alerts ?? alertRes.data?.rows ?? []);
    if (connRes.ok) setHasConnection((connRes.data?.connections ?? []).some((c) => c.platform === 'TRADINGVIEW'));
  }, [call, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => ({
    total: alerts.length,
    processed: alerts.filter((a) => a.status === 'processed').length,
    failed: alerts.filter((a) => a.status === 'failed').length,
    pending: alerts.filter((a) => a.status === 'pending').length,
  }), [alerts]);

  async function testWebhook() {
    setBusy(true);
    const res = await call('/api/integrations/tradingview/test', {
      method: 'POST',
      body: {
        event_id: `TV-TEST-${Date.now()}`,
        symbol: 'XAUUSD',
        action: 'BUY',
        price: 2650.5,
        timeframe: 'M15',
        strategy: 'Breakout',
        timestamp: new Date().toISOString(),
      },
    });
    setBusy(false);
    if (!res.ok) toast.error(res.error ?? 'Test failed');
    else toast.success('Test alert accepted and queued');
    void load();
  }

  function generateSecret() {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const value = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    setSecret(value);
    toast.success('Secret generated — copy it now and add it to your server environment');
  }

  async function createConnection() {
    if (secret.trim().length < 16) {
      toast.error('Generate a secret of at least 16 characters first');
      return;
    }
    if (!account) {
      toast.error('No trading account available');
      return;
    }
    setBusy(true);
    const res = await call('/api/integrations/mt/connections', {
      method: 'POST',
      body: {
        platform: 'TRADINGVIEW',
        accountId: account.id,
        connectionName: 'TradingView Alerts',
        apiKey: secret.trim(),
        config: { webhookSecretHash: null },
      },
    });
    setBusy(false);
    if (!res.ok) toast.error(res.error ?? 'Could not create connection');
    else {
      toast.success('TradingView connection created — secret stored as hash only');
      void load();
    }
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied`);
    } catch {
      toast.error('Clipboard unavailable');
    }
  }

  return (
    <div className="jl-enter space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl border border-warning/25 bg-warning/10 text-warning"><Radio className="h-5 w-5" /></span>
          <div>
            <h2 className="text-[17px] font-semibold tracking-tight">TradingView Integration</h2>
            <p className="mt-0.5 text-[11px] text-muted">Webhook alerts and manual chart journal — signals are never treated as broker trades</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={!live || busy} onClick={() => void load()}><RefreshCw className="h-3.5 w-3.5" /> Refresh</Button>
          <Button variant="warning" size="sm" disabled={!live || busy} onClick={() => void testWebhook()}><Send className="h-3.5 w-3.5" /> Test Webhook</Button>
        </div>
      </div>

      {!live && (
        <div className="rounded-xl border border-warning/25 bg-warning/[0.06] p-3 text-[11px] text-muted">
          Live mode is required to receive alerts or send a test. Configuration below is informational until Supabase is connected in Settings.
        </div>
      )}

      <div className="flex items-start gap-3 rounded-xl border border-accent/25 bg-accent/[0.06] p-3">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        <p className="text-[11px] leading-relaxed text-muted">
          <span className="font-semibold text-foreground">Important:</span> a TradingView alert is a <em>signal</em>, not an executed trade. Alerts are stored in a separate table, never inserted into your journal automatically. Use the manual journal to record a trade you actually placed, then link the two with the matching engine.
        </p>
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-2">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Webhook className="h-4 w-4 text-accent" /> Alert Webhook</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label>Webhook URL</Label>
                <div className="flex gap-2">
                  <Input readOnly value={webhookUrl} className="font-mono text-[11px]" />
                  <Button variant="outline" size="icon" onClick={() => void copy(webhookUrl, 'Webhook URL')} aria-label="Copy webhook URL"><Copy className="h-4 w-4" /></Button>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Webhook secret</Label>
                  <div className="flex gap-2">
                    <Input value={secret} onChange={(e) => setSecret(e.target.value)} type="password" placeholder="Generate or paste your secret" className="font-mono text-[11px]" autoComplete="off" />
                    <Button variant="outline" size="icon" onClick={generateSecret} aria-label="Generate secret"><KeyRound className="h-4 w-4" /></Button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Message format (TradingView alert)</Label>
                  <pre className="overflow-x-auto rounded-lg border border-border bg-secondary/60 p-2.5 font-mono text-[10px] leading-relaxed text-muted">{`{
  "event_id": "TV-001",
  "symbol": "XAUUSD",
  "action": "BUY",
  "price": 2650.50,
  "timeframe": "M15",
  "strategy": "Breakout",
  "timestamp": "2026-11-22T10:00:00Z"
}`}</pre>
                </div>
              </div>
              <p className="rounded-lg border border-border bg-surface/40 p-2.5 text-[10px] leading-relaxed text-muted">
                Set the secret in your server environment as <code className="font-mono text-accent">TRADINGVIEW_WEBHOOK_SECRET</code>, then send it in the <code className="font-mono text-accent">x-webhook-secret</code> header. The browser never receives a stored secret. The handler validates, deduplicates by <code className="font-mono text-accent">event_id</code>, commits a queue row and returns 200 immediately — analysis runs in the background so TradingView does not time out.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Alert History</CardTitle>
              <div className="flex items-center gap-2">
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-8 rounded-lg border border-border bg-secondary/80 px-2 text-[11px]">
                  <option value="all">All</option><option value="pending">Pending</option>
                  <option value="processed">Processed</option><option value="failed">Failed</option>
                </select>
                <Badge variant="outline">{stats.total} alerts</Badge>
              </div>
            </CardHeader>
            <CardContent>
              {alerts.length === 0 ? (
                <p className="py-10 text-center text-[11px] text-muted">No alerts received yet. Use Test Webhook to verify the endpoint.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Event ID</TableHead><TableHead>Received</TableHead><TableHead>Symbol</TableHead>
                      <TableHead>Action</TableHead><TableHead className="text-right">Price</TableHead>
                      <TableHead>Timeframe</TableHead><TableHead>Strategy</TableHead><TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {alerts.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell className="font-mono text-[10px] text-muted">{a.event_id ?? a.id}</TableCell>
                        <TableCell className="whitespace-nowrap text-[10px] text-muted">{a.received_at ? formatDateTime(a.received_at) : '—'}</TableCell>
                        <TableCell className="text-[12px] font-semibold">{a.symbol ?? '—'}</TableCell>
                        <TableCell><Badge variant={(a.action ?? '').toUpperCase() === 'BUY' ? 'profit' : 'loss'}>{a.action ?? '—'}</Badge></TableCell>
                        <TableCell className="text-right text-[11px] num">{a.price ?? '—'}</TableCell>
                        <TableCell className="text-[11px] text-muted">{a.timeframe ?? '—'}</TableCell>
                        <TableCell className="text-[11px] text-muted">{a.strategy ?? '—'}</TableCell>
                        <TableCell><Badge variant={a.status === 'processed' ? 'profit' : a.status === 'failed' ? 'loss' : 'warning'}>{a.status ?? 'pending'}</Badge></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-3">
          <Card>
            <CardHeader><CardTitle>Alert Status</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {[
                { label: 'Total alerts', value: stats.total, icon: Radio, cls: 'text-foreground' },
                { label: 'Processed', value: stats.processed, icon: CheckCircle2, cls: 'text-profit' },
                { label: 'Pending', value: stats.pending, icon: RefreshCw, cls: 'text-warning' },
                { label: 'Failed', value: stats.failed, icon: AlertTriangle, cls: 'text-loss' },
              ].map((r) => {
                const Icon = r.icon;
                return (
                  <div key={r.label} className="flex items-center justify-between border-b border-border/60 pb-2 last:border-0">
                    <span className="flex items-center gap-2 text-[11px] text-muted"><Icon className={cn('h-3.5 w-3.5', r.cls)} /> {r.label}</span>
                    <span className={cn('num text-[12px] font-semibold', r.cls)}>{r.value}</span>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Webhook Connection</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-muted">Status</span>
                <Badge variant={hasConnection ? 'profit' : 'warning'}>{hasConnection ? 'Configured' : 'Not configured'}</Badge>
              </div>
              <p className="text-[10px] leading-relaxed text-muted">
                A connection links incoming alerts to your account. Its secret is stored as a hash; the plaintext is never returned to the browser.
              </p>
              <Button size="sm" className="w-full" disabled={!live || busy || hasConnection} onClick={() => void createConnection()}>
                {hasConnection ? 'Connection ready' : 'Create connection with secret'}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Next steps</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <Link href="/integrations/tradingview/journal" className="flex items-center justify-between rounded-lg border border-border bg-surface/40 p-3 text-[11px] font-semibold transition-colors hover:border-accent/30">
                Manual TradingView journal <ExternalLink className="h-3.5 w-3.5 text-accent" />
              </Link>
              <Link href="/integrations/matching" className="flex items-center justify-between rounded-lg border border-border bg-surface/40 p-3 text-[11px] font-semibold transition-colors hover:border-accent/30">
                Signal ↔ trade matching <ExternalLink className="h-3.5 w-3.5 text-accent" />
              </Link>
              <p className="pt-1 text-[10px] leading-relaxed text-muted">
                Duplicate alerts are ignored by event ID. If processing fails, the queue row is marked failed and can be retried without creating a second alert.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Security</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-[10px] leading-relaxed text-muted">
              <p>• Never put a broker password in a webhook message.</p>
              <p>• The webhook secret is validated server-side with a timing-safe comparison.</p>
              <p>• Rate limiting is applied per connection. Secrets are never returned to the browser.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
