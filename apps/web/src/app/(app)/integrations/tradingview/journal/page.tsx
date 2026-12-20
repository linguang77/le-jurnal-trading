'use client';

import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Camera, ExternalLink, Link2, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { MarketCategory, TradeInput } from '@tradelog/shared-types';
import { MARKET_CATEGORIES, TIMEFRAMES, TRADING_SESSIONS } from '@tradelog/shared-types';
import { useData } from '@/lib/data/data-provider';
import { Button, Card, CardContent, CardHeader, CardTitle, Field, Input, Label, Select, Textarea } from '@/components/ui/primitives';
import { TimeDial } from '@/components/ui/time-dial';

type ShotKey = 'preTradeScreenshotUrl' | 'entryConfirmationScreenshotUrl' | 'duringTradeScreenshotUrl' | 'postTradeScreenshotUrl';

const SHOTS: Array<{ key: ShotKey; label: string; hint: string }> = [
  { key: 'preTradeScreenshotUrl', label: 'Before Entry', hint: 'Chart before the setup formed' },
  { key: 'entryConfirmationScreenshotUrl', label: 'Entry Confirmation', hint: 'The signal that confirmed entry' },
  { key: 'duringTradeScreenshotUrl', label: 'During Trade', hint: 'Management while the trade was open' },
  { key: 'postTradeScreenshotUrl', label: 'After Exit', hint: 'Chart at the moment of exit' },
];

function categoryFor(symbol: string): MarketCategory {
  const s = symbol.toUpperCase();
  if (/XAU|XAG|GOLD|SILVER/.test(s)) return 'xauusd';
  if (/BTC|ETH|SOL|DOGE|XRP/.test(s)) return 'crypto';
  return 'forex';
}

function iso(date: string, time: string): string {
  return new Date(`${date}T${time || '00:00'}:00`).toISOString();
}

export default function TradingViewJournalPage() {
  const search = useSearchParams();
  const alertId = search.get('alert') ?? '';
  const { account, saveTrade } = useData();
  const [symbol, setSymbol] = useState('XAUUSD');
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [timeframe, setTimeframe] = useState('M15');
  const [session, setSession] = useState('london');
  const [category, setCategory] = useState<MarketCategory>('xauusd');
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [entryTime, setEntryTime] = useState('09:00');
  const [exitDate, setExitDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [exitTime, setExitTime] = useState('10:00');
  const [entryPrice, setEntryPrice] = useState('2650.50');
  const [sl, setSl] = useState('2640.00');
  const [tp, setTp] = useState('2675.00');
  const [exitPrice, setExitPrice] = useState('2670.00');
  const [volume, setVolume] = useState('0.10');
  const [strategy, setStrategy] = useState('Breakout');
  const [analysis, setAnalysis] = useState('');
  const [entryReason, setEntryReason] = useState('');
  const [exitReason, setExitReason] = useState('');
  const [chartUrl, setChartUrl] = useState('');
  const [shots, setShots] = useState<Partial<Record<ShotKey, string>>>({});
  const [saving, setSaving] = useState(false);
  const fileRefs = useRef<Partial<Record<ShotKey, HTMLInputElement | null>>>({});

  const rr = useMemo(() => {
    const entry = Number(entryPrice);
    const stop = Number(sl);
    const target = Number(tp);
    const risk = Math.abs(entry - stop);
    const reward = Math.abs(target - entry);
    return risk > 0 ? (reward / risk).toFixed(2) : '—';
  }, [entryPrice, sl, tp]);

  async function upload(key: ShotKey, file: File | undefined) {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      toast.error('Image must be smaller than 4 MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setShots((prev) => ({ ...prev, [key]: String(reader.result) }));
    reader.onerror = () => toast.error('Could not read image');
    reader.readAsDataURL(file);
  }

  async function save(draft: boolean) {
    if (!account) {
      toast.error('No trading account available');
      return;
    }
    const entry = Number(entryPrice);
    if (!Number.isFinite(entry) || entry <= 0) {
      toast.error('Enter a valid entry price');
      return;
    }
    if (!draft && (!exitPrice || Number(exitPrice) <= 0)) {
      toast.error('Enter a valid exit price for a completed trade');
      return;
    }
    setSaving(true);
    try {
      const input: TradeInput = {
        accountId: account.id,
        instrument: symbol.trim().toUpperCase(),
        marketCategory: category,
        side,
        timeframe,
        session,
        entryAt: iso(entryDate, entryTime),
        exitAt: draft ? null : iso(exitDate, exitTime),
        entryPrice: entry,
        stopLoss: sl ? Number(sl) : null,
        takeProfit: tp ? Number(tp) : null,
        exitPrice: draft ? null : Number(exitPrice),
        lotSize: Number(volume) || 0.01,
        commission: 0,
        swap: 0,
        fundingFee: 0,
        strategy: strategy || null,
        setup: 'TradingView analysis',
        entryReason: entryReason || null,
        exitReason: exitReason || null,
        notes: [analysis ? `Analysis: ${analysis}` : '', chartUrl ? `TradingView chart: ${chartUrl}` : ''].filter(Boolean).join('\n') || null,
        mistakes: [],
        tags: ['tradingview'],
        chartUrl: chartUrl || null,
        preTradeScreenshotUrl: shots.preTradeScreenshotUrl ?? null,
        entryConfirmationScreenshotUrl: shots.entryConfirmationScreenshotUrl ?? null,
        duringTradeScreenshotUrl: shots.duringTradeScreenshotUrl ?? null,
        postTradeScreenshotUrl: shots.postTradeScreenshotUrl ?? null,
        source: 'tradingview',
        linkedAlertId: alertId || null,
        status: draft ? 'open' : 'closed',
      };
      const saved = await saveTrade(input);
      toast.success(draft ? 'Draft saved' : 'Trade saved from TradingView');
      window.location.href = `/trades/${saved.id}`;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save trade');
      setSaving(false);
    }
  }

  return (
    <div className="jl-enter space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <h2 className="text-[17px] font-semibold tracking-tight">TradingView Manual Journal</h2>
            <span className="rounded-md border border-warning/30 bg-warning/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-warning">Manual</span>
          </div>
          <p className="text-[11px] text-muted">Record a trade you actually placed after analysing a TradingView chart.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {alertId && <span className="flex items-center gap-1 rounded-lg border border-accent/25 bg-accent/10 px-2.5 py-1.5 text-[10px] font-semibold text-accent"><Link2 className="h-3 w-3" /> Linked alert: {alertId}</span>}
          <Link href="/integrations/matching"><Button variant="outline" size="sm">Open matching engine <ExternalLink className="h-3 w-3" /></Button></Link>
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle>Chart &amp; signal</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Symbol"><Input value={symbol} onChange={(e) => { const v = e.target.value; setSymbol(v); setCategory(categoryFor(v)); }} /></Field>
          <Field label="Market category">
            <Select value={category} onChange={(e) => setCategory(e.target.value as MarketCategory)}>
              {MARKET_CATEGORIES.map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}
            </Select>
          </Field>
          <Field label="Side">
            <Select value={side} onChange={(e) => setSide(e.target.value as typeof side)}>
              <option value="buy">BUY</option><option value="sell">SELL</option>
            </Select>
          </Field>
          <Field label="Timeframe">
            <Select value={timeframe} onChange={(e) => setTimeframe(e.target.value)}>
              {TIMEFRAMES.map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
          </Field>
          <Field label="TradingView Chart URL" className="sm:col-span-2 lg:col-span-4">
            <Input value={chartUrl} onChange={(e) => setChartUrl(e.target.value)} placeholder="https://www.tradingview.com/chart/..." />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Execution</CardTitle>
          <p className="text-[10px] text-muted">Planned R:R <span className="font-semibold text-accent">{rr} : 1</span></p>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Entry date"><Input type="date" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} /></Field>
          <Field label="Entry time"><Input type="time" value={entryTime} onChange={(e) => setEntryTime(e.target.value)} /></Field>
          <Field label="Exit date"><Input type="date" value={exitDate} onChange={(e) => setExitDate(e.target.value)} /></Field>
          <Field label="Exit time"><Input type="time" value={exitTime} onChange={(e) => setExitTime(e.target.value)} /></Field>
          <Field label="Entry price"><Input type="number" step="any" value={entryPrice} onChange={(e) => setEntryPrice(e.target.value)} /></Field>
          <Field label="Stop loss"><Input type="number" step="any" value={sl} onChange={(e) => setSl(e.target.value)} /></Field>
          <Field label="Take profit"><Input type="number" step="any" value={tp} onChange={(e) => setTp(e.target.value)} /></Field>
          <Field label="Exit price"><Input type="number" step="any" value={exitPrice} onChange={(e) => setExitPrice(e.target.value)} /></Field>
          <Field label="Volume / lot"><Input type="number" step="any" value={volume} onChange={(e) => setVolume(e.target.value)} /></Field>
          <Field label="Strategy"><Input value={strategy} onChange={(e) => setStrategy(e.target.value)} /></Field>
          <Field label="Trading session">
            <Select value={session} onChange={(e) => setSession(e.target.value)}>
              {TRADING_SESSIONS.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
            </Select>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Analysis &amp; reasons</CardTitle></CardHeader>
        <CardContent className="grid gap-4 lg:grid-cols-3">
          <Field label="Analysis"><Textarea className="min-h-[110px]" value={analysis} onChange={(e) => setAnalysis(e.target.value)} placeholder="What did the chart tell you?" /></Field>
          <Field label="Entry reason"><Textarea className="min-h-[110px]" value={entryReason} onChange={(e) => setEntryReason(e.target.value)} /></Field>
          <Field label="Exit reason"><Textarea className="min-h-[110px]" value={exitReason} onChange={(e) => setExitReason(e.target.value)} /></Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2"><Camera className="h-4 w-4 text-accent" /> Chart Screenshots</CardTitle>
          <span className="text-[10px] text-muted">Max 4 MB each · stored with the trade</span>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {SHOTS.map((shot) => {
            const url = shots[shot.key];
            return (
              <div key={shot.key} className="rounded-xl border border-border bg-secondary/40 p-3">
                <Label>{shot.label}</Label>
                <p className="mb-2 mt-0.5 text-[10px] text-muted">{shot.hint}</p>
                <div
                  className="flex h-28 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-dashed border-border bg-background/60 transition-colors hover:border-accent/40"
                  onClick={() => fileRefs.current[shot.key]?.click()}
                >
                  {url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt={shot.label} className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex flex-col items-center gap-1 text-muted"><Camera className="h-5 w-5" /><span className="text-[10px]">Click to upload</span></span>
                  )}
                </div>
                <input
                  ref={(el) => { fileRefs.current[shot.key] = el; }}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void upload(shot.key, e.target.files?.[0])}
                />
                {url && (
                  <button type="button" onClick={() => setShots((prev) => ({ ...prev, [shot.key]: undefined }))} className="mt-2 flex items-center gap-1 text-[10px] text-loss hover:underline">
                    <Trash2 className="h-3 w-3" /> Remove
                  </button>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card/95 p-3 backdrop-blur">
        <p className="text-[10px] text-muted">A draft is an open position. Only “Save Trade” creates a completed journal entry with realized P&amp;L.</p>
        <div className="flex gap-2">
          <Button variant="outline" disabled={saving} onClick={() => void save(true)}><Save className="h-3.5 w-3.5" /> Save as Draft</Button>
          <Button disabled={saving} onClick={() => void save(false)}><Save className="h-3.5 w-3.5" /> Save Trade</Button>
        </div>
      </div>
    </div>
  );
}
