'use client';

import { useCallback, useEffect, useState } from 'react';
import { Radio, RefreshCw, ShieldCheck } from 'lucide-react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';
import { getSupabaseClient } from '@/lib/supabase/client';

interface SignalAlert {
  id: string;
  symbol: string;
  action: string;
  price: number | string;
  timeframe: string | null;
  strategy: string | null;
  status: 'pending' | 'processed' | 'failed' | 'ignored';
  received_at: string;
  linked_trade_id: string | null;
}

interface SignalsResponse {
  alerts?: SignalAlert[];
  error?: string;
}

const statusTone: Record<SignalAlert['status'], 'profit' | 'warning' | 'loss' | 'default'> = {
  pending: 'warning', processed: 'profit', failed: 'loss', ignored: 'default',
};

/** TradingView alerts are signals only — never broker trades. */
export function SignalPanel() {
  const [alerts, setAlerts] = useState<SignalAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setNote(null);
    try {
      const supabase = getSupabaseClient();
      const session = supabase ? (await supabase.auth.getSession()).data.session : null;
      const response = await fetch('/api/integrations/tradingview/alerts?limit=6', {
        cache: 'no-store',
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined,
      });
      const body = (await response.json()) as SignalsResponse;
      if (response.status === 401) {
        setNote('Masuk dengan akun Supabase untuk melihat sinyal milik Anda.');
        setAlerts([]);
      } else if (response.status === 503) {
        setNote('Supabase belum terhubung. Sinyal TradingView memerlukan koneksi aktif.');
        setAlerts([]);
      } else if (!response.ok) {
        setNote(body.error ?? `HTTP ${response.status}`);
        setAlerts([]);
      } else {
        setAlerts(body.alerts ?? []);
      }
    } catch {
      setNote('Gagal memuat sinyal.');
      setAlerts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-accent" /> Sinyal TradingView
          </CardTitle>
          <p className="mt-0.5 text-[10px] text-muted">
            Alert adalah sinyal, bukan eksekusi broker. Tidak otomatis menjadi transaksi jurnal.
          </p>
        </div>
        <Button variant="outline" size="sm" disabled={loading} onClick={() => void load()}>
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} /> Muat ulang
        </Button>
      </CardHeader>
      <CardContent>
        {note && (
          <div className="flex items-start gap-2 rounded-lg border border-warning/25 bg-warning/[0.06] p-3 text-[11px] text-warning">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {note}
          </div>
        )}
        {loading ? (
          <p className="py-6 text-center text-[11px] text-muted">Memuat sinyal…</p>
        ) : !note && alerts.length === 0 ? (
          <EmptyState
            title="Belum ada sinyal"
            description="Pasang koneksi TradingView dan kirim alert untuk melihat sinyal di sini."
          />
        ) : (
          <div className="space-y-1.5">
            {alerts.map((alert) => (
              <div key={alert.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface/40 px-2.5 py-2">
                <Badge variant={String(alert.action).toUpperCase().includes('BUY') ? 'profit' : 'loss'}>
                  {String(alert.action).toUpperCase()}
                </Badge>
                <span className="text-[11px] font-semibold">{alert.symbol}</span>
                <span className="num text-[11px] text-muted">@ {Number(alert.price).toLocaleString('en-US')}</span>
                {alert.timeframe && <span className="text-[9px] text-muted">{alert.timeframe}</span>}
                <span className="ml-auto flex items-center gap-2">
                  <Badge variant={statusTone[alert.status] ?? 'default'}>{alert.status}</Badge>
                  <span className="text-[9px] text-muted">{new Date(alert.received_at).toLocaleString('id-ID')}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
