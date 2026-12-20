'use client';

import { useState } from 'react';
import { CheckCircle2, Copy, Download, Loader2, PlugZap, Radio, Server } from 'lucide-react';
import { toast } from 'sonner';
import { useIntegrationApi } from '@/lib/integrations-ui/client';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives';

type Platform = 'TRADINGVIEW' | 'MT4' | 'MT5';

interface SetupResult {
  platform: Platform;
  connectionId?: string;
  webhookUrl?: string;
  secret?: string;
  message?: string;
  eaInputs?: string;
  eaFile?: string;
  eaFileName?: string;
  eaSourceBase64?: string | null;
  origin?: string;
  error?: string;
}

const OPTIONS: Array<{ platform: Platform; title: string; icon: typeof Radio; desc: string }> = [
  { platform: 'TRADINGVIEW', title: 'TradingView', icon: Radio, desc: 'Alert masuk sebagai sinyal, lalu dicocokkan manual ke transaksi.' },
  { platform: 'MT4', title: 'MetaTrader 4', icon: Server, desc: 'EA kirim transaksi otomatis dengan idempotency.' },
  { platform: 'MT5', title: 'MetaTrader 5', icon: PlugZap, desc: 'EA kirim deal/position otomatis dengan idempotency.' },
];

export default function ConnectPage() {
  const { call, live } = useIntegrationApi();
  const [results, setResults] = useState<Partial<Record<Platform, SetupResult>>>({});
  const [busy, setBusy] = useState<Platform | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function setup(platform: Platform) {
    setBusy(platform);
    setError(null);
    const response = await call<SetupResult>('/api/integrations/setup', {
      method: 'POST',
      body: { platform },
    });
    setBusy(null);
    if (!response.ok || !response.data) {
      setError(response.error ?? 'Gagal membuat koneksi.');
      return;
    }
    setResults((current) => ({ ...current, [platform]: response.data! }));
    toast.success('Koneksi siap — salin nilai di bawah ini.');
  }

  function downloadEa(result: SetupResult) {
    const name = result.eaFileName ?? 'EA.mq4';
    if (result.eaSourceBase64) {
      try {
        const binary = atob(result.eaSourceBase64);
        const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bytes], { type: 'text/plain' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = name;
        link.click();
        URL.revokeObjectURL(url);
        return;
      } catch {
        // Fall back to the generic EA file below.
      }
    }
    window.location.href = result.eaFile ?? '#';
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} tersalin`);
    } catch {
      toast.error('Clipboard tidak tersedia');
    }
  }

  return (
    <div className="jl-enter space-y-5">
      <header className="border-b border-border pb-5">
        <p className="eyebrow">Integrasi sekali klik</p>
        <h1 className="mt-2 text-[24px] font-semibold tracking-tight">Hubungkan</h1>
        <p className="mt-2 max-w-2xl text-[12px] leading-relaxed text-muted">
          Pilih platform, klik sekali, lalu salin nilai yang muncul. Koneksi dan kunci dibuat otomatis oleh server.
          Gunakan akun Supabase (bukan tamu). Untuk orang lain, ganti alamat dengan HTTPS publik Anda.
        </p>
      </header>

      {!live && (
        <div className="rounded-xl border border-warning/25 bg-warning/[0.06] p-3 text-[11px] text-warning">
          Mode demo aktif. Hubungkan Supabase di Settings agar tombol koneksi bisa dipakai.
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-loss/25 bg-loss/[0.06] p-3 text-[11px] text-loss">{error}</div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        {OPTIONS.map(({ platform, title, icon: Icon, desc }) => {
          const result = results[platform];
          return (
            <Card key={platform}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Icon className="h-4 w-4 text-accent" /> {title}</CardTitle>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">{desc}</p>
              </CardHeader>
              <CardContent>
                <Button className="w-full" disabled={!live || busy === platform} onClick={() => void setup(platform)}>
                  {busy === platform ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlugZap className="h-4 w-4" />}
                  {result ? 'Buat ulang koneksi' : 'Buat koneksi otomatis'}
                </Button>

                {result && (
                  <div className="mt-4 space-y-3">
                    <Badge variant="profit"><CheckCircle2 className="mr-1 h-3 w-3" /> Siap dipakai</Badge>

                    {platform === 'TRADINGVIEW' ? (
                      <>
                        <Step number={1} label="Tempel di TradingView → Webhook URL">
                          <CopyRow text={result.webhookUrl ?? ''} onCopy={() => void copy(result.webhookUrl ?? '', 'Webhook URL')} />
                        </Step>
                        <Step number={2} label="Header x-webhook-secret">
                          <CopyRow text={result.secret ?? ''} onCopy={() => void copy(result.secret ?? '', 'Secret')} />
                        </Step>
                        <Step number={3} label="Message (isian Alert)">
                          <CopyRow text={result.message ?? ''} onCopy={() => void copy(result.message ?? '', 'Message')} />
                        </Step>
                      </>
                    ) : (
                      <>
                        <Step number={1} label="Unduh EA yang sudah terisi kunci, lalu compile (F7)">
                          <Button variant="outline" size="sm" onClick={() => downloadEa(result)}>
                            <Download className="h-3.5 w-3.5" /> Unduh EA {platform} (siap pakai)
                          </Button>
                        </Step>
                        <Step number={2} label="Pasang EA di chart (input sudah terisi)">
                          <textarea
                            readOnly
                            value={result.eaInputs ?? ''}
                            rows={4}
                            className="w-full rounded-lg border border-border bg-secondary/40 p-2 font-mono text-[10px] text-foreground"
                          />
                          <Button variant="outline" size="sm" onClick={() => void copy(result.eaInputs ?? '', 'Input EA')}>
                            <Copy className="h-3.5 w-3.5" /> Salin input EA
                          </Button>
                        </Step>
                        <Step number={3} label="Allow WebRequest — origin saja">
                          <CopyRow text={result.origin ?? ''} onCopy={() => void copy(result.origin ?? '', 'Origin')} />
                        </Step>
                      </>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <p className="text-[10px] leading-relaxed text-muted/70">
        Alert TradingView adalah sinyal, bukan transaksi broker. EA tetap berjalan di terminal Anda; kunci disimpan sebagai hash di server dan hanya ditampilkan sekali saat dibuat.
      </p>
    </div>
  );
}

function Step({ number, label, children }: { number: number; label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-secondary/30 p-2.5">
      <p className="text-[10px] font-semibold text-foreground">{number}. {label}</p>
      <div className="mt-2 space-y-2">{children}</div>
    </div>
  );
}

function CopyRow({ text, onCopy }: { text: string; onCopy: () => void }) {
  return (
    <div className="flex items-start gap-2">
      <code className="min-w-0 flex-1 break-all rounded bg-surface/60 p-2 text-[10px] text-muted">{text}</code>
      <Button variant="ghost" size="icon" onClick={onCopy} aria-label="Salin"><Copy className="h-3.5 w-3.5" /></Button>
    </div>
  );
}
