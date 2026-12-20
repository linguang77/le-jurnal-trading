'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import dynamic from 'next/dynamic';
import { ExternalLink, Newspaper, RefreshCw, Trash2 } from 'lucide-react';
import { formatDateTime } from '@tradelog/ui';
import { addNews, loadNews, removeNews, type NewsItem } from '@/lib/news/store';
import { useI18n } from '@/lib/i18n';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Dialog, DialogContent, DialogDescription, DialogTitle, Input, Label, Textarea } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

interface FfEvent {
  id: string;
  title: string;
  country: string;
  date: string;
  impact: 'High' | 'Medium' | 'Low' | 'Holiday' | 'Unknown';
  forecast: string;
  previous: string;
}

interface FfResponse {
  items?: FfEvent[];
  source?: string;
  sourceUrl?: string;
  fetchedAt?: string;
  error?: string;
}

interface MarketArticle {
  id: string;
  title: string;
  url: string;
  source: string;
  category: 'forex' | 'commodity';
  publishedAt: string;
}

interface QuantDimension {
  key: string;
  label: string;
  type: 'currency' | 'commodity';
  score: number;
  bias: 'bullish' | 'bearish' | 'neutral';
  evidence: string[];
  sampleSize: number;
  confidence: string;
}

interface MarketNewsResponse {
  articles?: MarketArticle[];
  quant?: {
    methodology: string;
    dimensions: QuantDimension[];
    aiNarrative: { available: boolean; text?: string; reason?: string };
  };
  feeds?: Array<{ category: string; source: string; ok: boolean; error?: string }>;
  ai?: {
    available: boolean;
    headline?: string;
    takeaways?: string[];
    riskNote?: string;
    reason?: string;
  };
  fetchedAt?: string;
  error?: string;
}

type Period = 'month' | 'all';
type PanelTab = 'calendar' | 'market' | 'mine';
const REFRESH_MS = 5 * 60 * 1000;

const Globe3D = dynamic(() => import('@/components/news/globe-3d'), {
  ssr: false,
  loading: () => <div className="flex h-[340px] items-center justify-center text-[11px] text-muted">Menyiapkan 3D Bumi…</div>,
});

const impactTone: Record<FfEvent['impact'], 'loss' | 'warning' | 'default' | 'accent'> = {
  High: 'loss', Medium: 'warning', Low: 'default', Holiday: 'accent', Unknown: 'default',
};

function formatLocalDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Waktu tidak tersedia';
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(date);
}

function inCurrentMonth(value: string, now: Date): boolean {
  const date = new Date(value);
  return !Number.isNaN(date.getTime())
    && date.getMonth() === now.getMonth()
    && date.getFullYear() === now.getFullYear();
}

export default function NewsPage() {
  const { t } = useI18n();
  const [events, setEvents] = useState<FfEvent[]>([]);
  const [meta, setMeta] = useState<FfResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const [period, setPeriod] = useState<Period>('month');
  const [impact, setImpact] = useState('all');
  const [country, setCountry] = useState('all');
  const [tab, setTab] = useState<PanelTab>('calendar');
  const [market, setMarket] = useState<MarketNewsResponse | null>(null);
  const [marketLoading, setMarketLoading] = useState(false);
  const [selected, setSelected] = useState<FfEvent | null>(null);
  const [focus, setFocus] = useState<{ country: string; impact?: string } | null>(null);
  const [localNews, setLocalNews] = useState<NewsItem[]>([]);
  const [form, setForm] = useState({ title: '', source: '', url: '', summary: '' });
  const refreshingRef = useRef(false);

  useEffect(() => { setLocalNews(loadNews()); }, []);

  const loadFeed = useCallback(async (silent = false) => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/news/forexfactory', { cache: 'no-store' });
      const data = (await res.json()) as FfResponse;
      if (!res.ok) {
        setError(data.error ?? `HTTP ${res.status}`);
        if (!silent) setEvents([]);
      } else {
        setEvents(data.items ?? []);
        setMeta(data);
        setLastUpdated(new Date());
        setNow(new Date());
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat kalender');
    } finally {
      setLoading(false);
      setRefreshing(false);
      refreshingRef.current = false;
    }
  }, []);

  const loadMarket = useCallback(async () => {
    setMarketLoading(true);
    try {
      const response = await fetch('/api/news/market', { cache: 'no-store' });
      setMarket((await response.json()) as MarketNewsResponse);
    } catch (cause) {
      setMarket({ error: cause instanceof Error ? cause.message : 'Gagal memuat berita pasar' });
    } finally {
      setMarketLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFeed(false);
    void loadMarket();
    const id = window.setInterval(() => {
      void loadFeed(true);
      void loadMarket();
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [loadFeed, loadMarket]);

  const countries = useMemo(() => [...new Set(events.map((e) => e.country))].sort(), [events]);
  const filtered = useMemo(() => {
    const date = now ?? new Date();
    return events.filter((e) => {
      if (period === 'month' && !inCurrentMonth(e.date, date)) return false;
      if (impact !== 'all' && e.impact !== impact) return false;
      if (country !== 'all' && e.country !== country) return false;
      return true;
    });
  }, [events, period, impact, country, now]);

  const globeMarkers = useMemo(
    () => filtered.map((e) => ({ country: e.country, impact: e.impact })),
    [filtered],
  );

  function submitNews(e: FormEvent) {
    e.preventDefault();
    if (!form.title.trim() || !form.source.trim()) return;
    setLocalNews(addNews({
      title: form.title.trim(),
      source: form.source.trim(),
      url: form.url.trim() || undefined,
      summary: form.summary.trim() || undefined,
      publishedAt: new Date().toISOString(),
    }));
    setForm({ title: '', source: '', url: '', summary: '' });
  }

  const monthLabel = now
    ? new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(now)
    : '—';

  return (
    <div className="jl-enter space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold tracking-tight">{t('page.news')}</h2>
          <p className="mt-0.5 text-[11px] text-muted">
            Satu frame: Bumi 3D dengan daratan nyata dan panel berita mengambang.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5 text-[10px] text-muted" role="status">
            <span className="jl-live-dot h-1.5 w-1.5 rounded-full bg-accent" />
            Auto-update aktif{lastUpdated ? ` · ${lastUpdated.toLocaleTimeString('id-ID')}` : ''}
          </span>
          <Button variant="outline" size="sm" disabled={loading || refreshing} onClick={() => void loadFeed(true)}>
            <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} /> Muat ulang
          </Button>
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="grid lg:grid-cols-[minmax(0,1.2fr)_minmax(340px,0.8fr)]">
          {/* LEFT — 3D globe */}
          <div className="border-b border-border p-3 sm:p-4 lg:border-b-0 lg:border-r">
            <CardHeader className="px-1 pb-2 pt-0">
              <p className="eyebrow mb-1">Economic Globe</p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Bumi Ekonomi — {monthLabel}</CardTitle>
                {focus && <Button variant="outline" size="sm" onClick={() => setFocus(null)}>Reset fokus {focus.country}</Button>}
              </div>
              <p className="mt-0.5 text-[10px] text-muted">
                Klik berita di kanan — Bumi berputar ke negara tersebut dan melakukan zoom.
              </p>
            </CardHeader>
            <CardContent className="px-0 pb-1 pt-0">
              <Globe3D markers={globeMarkers} focus={focus} />
              <div className="mt-1 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[10px] text-muted">
                <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-[#FF6B4A]" /> High</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-[#E8C87A]" /> Medium</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-[#87CEEB]" /> Low</span>
                <span>· seret untuk memutar · {filtered.length} event</span>
              </div>
            </CardContent>
          </div>

          {/* RIGHT — floating news panel */}
          <aside className="relative bg-[#0B1424]/50 p-3 sm:p-4">
            <div className="sticky top-4 rounded-xl border border-border bg-card/90 p-3 shadow-[0_18px_50px_rgba(0,0,0,0.35)] backdrop-blur-xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex gap-1 rounded-lg border border-border bg-secondary/60 p-1">
                  {(['calendar', 'market', 'mine'] as const).map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setTab(item)}
                      className={cn(
                        'rounded-md px-3 py-1 text-[11px] font-semibold transition-colors',
                        tab === item ? 'bg-accent/15 text-accent' : 'text-muted hover:text-foreground',
                      )}
                    >
                      {item === 'calendar' ? 'Kalender' : item === 'market' ? 'Pasar & AI' : 'Berita Saya'}
                    </button>
                  ))}
                </div>
                <Newspaper className="h-4 w-4 text-accent" />
              </div>

              {tab === 'calendar' ? (
                <>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <select value={period} onChange={(e) => setPeriod(e.target.value as Period)} className="h-8 rounded-lg border border-border bg-secondary/70 px-2 text-[11px]" aria-label="Periode">
                      <option value="month">Bulan ini</option>
                      <option value="all">Semua</option>
                    </select>
                    <select value={impact} onChange={(e) => setImpact(e.target.value)} className="h-8 rounded-lg border border-border bg-secondary/70 px-2 text-[11px]" aria-label="Dampak">
                      <option value="all">Semua dampak</option>
                      <option value="High">High</option><option value="Medium">Medium</option><option value="Low">Low</option>
                    </select>
                    <select value={country} onChange={(e) => setCountry(e.target.value)} className="h-8 rounded-lg border border-border bg-secondary/70 px-2 text-[11px]" aria-label="Negara">
                      <option value="all">Semua negara</option>
                      {countries.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>

                  <div className="mt-2 max-h-[340px] space-y-1.5 overflow-y-auto pr-1">
                    {loading ? (
                      <p className="py-10 text-center text-[11px] text-muted">Memuat kalender…</p>
                    ) : error ? (
                      <div className="rounded-lg border border-loss/25 bg-loss/[0.06] p-3 text-center text-[11px] text-loss">
                        {error}
                        <Button variant="outline" size="sm" className="mt-2" onClick={() => void loadFeed(true)}>Coba lagi</Button>
                      </div>
                    ) : filtered.length === 0 ? (
                      <p className="py-10 text-center text-[11px] text-muted">Tidak ada event untuk periode ini.</p>
                    ) : (
                      filtered.slice(0, 120).map((e) => (
                        <button
                          key={e.id}
                          type="button"
                          onClick={() => { setSelected(e); setFocus({ country: e.country, impact: e.impact }); }}
                          className="flex w-full items-center gap-2 rounded-lg border border-border bg-surface/40 px-2.5 py-2 text-left transition-colors hover:border-accent/40 hover:bg-surface"
                        >
                          <Badge variant={impactTone[e.impact]}>{e.country}</Badge>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[11px] font-medium">{e.title}</span>
                            <span className="block text-[9px] text-muted">{formatDateTime(e.date)} · {e.impact}</span>
                          </span>
                          <span className="num shrink-0 text-[10px] text-muted">{e.forecast || '—'}</span>
                        </button>
                      ))
                    )}
                  </div>
                  <p className="mt-2 text-[9px] leading-relaxed text-muted/70">
                    Sumber: {meta?.source ?? 'Forex Factory'} · cache 5 menit. Forex Factory tidak menyediakan API publik resmi; ini mirror kalender komunitas.
                  </p>
                </>
              ) : tab === 'market' ? (
                <>
                  <div className="mt-3 rounded-lg border border-border bg-secondary/40 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="eyebrow">AI Quant Outlook</p>
                      <Badge variant="outline">bukan sinyal trading</Badge>
                    </div>
                    <p className="mt-1 text-[10px] leading-relaxed text-muted/80">
                      {market?.quant?.methodology ?? 'Menghitung skor dari kalender dan berita nyata…'}
                    </p>
                    {market?.quant?.aiNarrative.available ? (
                      <p className="mt-2 rounded-md border border-accent/20 bg-accent/[0.06] p-2 text-[11px] leading-relaxed text-foreground">
                        {market.quant.aiNarrative.text}
                      </p>
                    ) : (
                      <p className="mt-2 text-[10px] text-muted">
                        Narasi AI: {market?.quant?.aiNarrative.reason ?? 'memuat…'}
                      </p>
                    )}
                    <div className="mt-2 max-h-[220px] space-y-1.5 overflow-y-auto pr-1">
                      {(market?.quant?.dimensions.length ?? 0) === 0 ? (
                        <p className="py-4 text-center text-[11px] text-muted">Belum ada data kalender/berita untuk dihitung.</p>
                      ) : (
                        market?.quant?.dimensions.map((dim) => (
                          <details key={dim.key} className="rounded-md border border-border bg-surface/40 px-2.5 py-2">
                            <summary className="flex cursor-pointer list-none items-center gap-2">
                              <Badge variant={dim.bias === 'bullish' ? 'profit' : dim.bias === 'bearish' ? 'loss' : 'default'}>
                                {dim.bias}
                              </Badge>
                              <span className="min-w-0 flex-1 text-[11px] font-semibold">{dim.label}</span>
                              <span className="num shrink-0 text-[11px] text-foreground">{dim.score > 0 ? '+' : ''}{dim.score}</span>
                              <span className="shrink-0 text-[9px] text-muted">n={dim.sampleSize}</span>
                            </summary>
                            <ul className="mt-2 list-inside list-disc space-y-0.5 pl-1 text-[10px] leading-relaxed text-muted">
                              {dim.evidence.map((item) => <li key={item}>{item}</li>)}
                              {dim.evidence.length === 0 && <li>Tidak ada bukti teks yang cocok.</li>}
                            </ul>
                          </details>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="mt-3 rounded-lg border border-accent/25 bg-accent/[0.06] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="eyebrow">AI Market Brief</p>
                      <Button variant="outline" size="sm" disabled={marketLoading} onClick={() => void loadMarket()}>
                        <RefreshCw className={cn('h-3 w-3', marketLoading && 'animate-spin')} /> Segarkan
                      </Button>
                    </div>
                    {market?.ai?.available ? (
                      <>
                        <p className="mt-2 text-[12px] font-semibold text-foreground">{market.ai.headline}</p>
                        <ul className="mt-1 list-inside list-disc space-y-0.5 text-[11px] text-muted">
                          {market.ai.takeaways?.slice(0, 5).map((point) => <li key={point}>{point}</li>)}
                        </ul>
                        {market.ai.riskNote && <p className="mt-2 text-[10px] text-warning">Risiko: {market.ai.riskNote}</p>}
                      </>
                    ) : (
                      <p className="mt-2 text-[11px] text-muted">
                        Ringkasan AI tidak tersedia: {market?.ai?.reason ?? 'memuat…'}
                      </p>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {market?.feeds?.map((feed) => (
                      <Badge key={feed.category + feed.source} variant={feed.ok ? 'profit' : 'loss'}>
                        {feed.category}: {feed.ok ? 'aktif' : 'gagal'}
                      </Badge>
                    ))}
                  </div>

                  <div className="mt-2 max-h-[300px] space-y-1.5 overflow-y-auto pr-1">
                    {marketLoading && !market ? (
                      <p className="py-10 text-center text-[11px] text-muted">Memuat berita pasar…</p>
                    ) : market?.error ? (
                      <div className="rounded-lg border border-loss/25 bg-loss/[0.06] p-3 text-center text-[11px] text-loss">{market.error}</div>
                    ) : (market?.articles?.length ?? 0) === 0 ? (
                      <p className="py-10 text-center text-[11px] text-muted">Tidak ada berita yang dapat dimuat dari RSS publik.</p>
                    ) : (
                      market?.articles?.map((article) => (
                        <a
                          key={article.id}
                          href={article.url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-start gap-2 rounded-lg border border-border bg-surface/40 px-2.5 py-2 transition-colors hover:border-accent/40 hover:bg-surface"
                        >
                          <Badge variant={article.category === 'forex' ? 'accent' : 'warning'}>{article.category}</Badge>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[11px] font-medium leading-snug">{article.title}</span>
                            <span className="mt-0.5 block text-[9px] text-muted">
                              {article.source} · {formatLocalDateTime(article.publishedAt)}
                            </span>
                          </span>
                          <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 text-muted" />
                        </a>
                      ))
                    )}
                  </div>
                  <p className="mt-2 text-[9px] leading-relaxed text-muted/70">
                    Sumber: Google News RSS (publik). Ringkasan AI hanya memakai judul yang tersedia dan tidak memberikan saran trading.
                  </p>
                </>
              ) : (
                <>
                  <form onSubmit={submitNews} className="mt-3 grid gap-2">
                    <div className="space-y-1"><Label>Judul</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Judul berita" /></div>
                    <div className="space-y-1"><Label>Sumber</Label><Input value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} placeholder="Sumber berita" /></div>
                    <div className="space-y-1"><Label>URL (opsional)</Label><Input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://…" /></div>
                    <div className="space-y-1"><Label>Ringkasan</Label><Textarea value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} rows={2} /></div>
                    <Button type="submit" size="sm" disabled={!form.title.trim() || !form.source.trim()}>Tambah berita</Button>
                  </form>
                  <div className="mt-3 max-h-[260px] space-y-1.5 overflow-y-auto pr-1">
                    {localNews.length === 0 ? (
                      <p className="py-8 text-center text-[11px] text-muted">Belum ada berita. Tambahkan berita pertama Anda.</p>
                    ) : localNews.map((item) => (
                      <div key={item.id} className="flex items-start justify-between gap-2 rounded-lg border border-border bg-surface/40 p-2">
                        <div className="min-w-0">
                          {item.url ? (
                            <a href={item.url} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-[11px] font-semibold hover:text-accent">{item.title}<ExternalLink className="h-3 w-3" /></a>
                          ) : <span className="text-[11px] font-semibold">{item.title}</span>}
                          <p className="mt-0.5 truncate text-[9px] text-muted">{item.source} · {formatDateTime(item.publishedAt)}</p>
                        </div>
                        <button onClick={() => setLocalNews(removeNews(item.id))} className="text-loss" aria-label="Hapus berita"><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </aside>
        </div>
      </Card>

      <Dialog open={selected !== null} onOpenChange={(open) => { if (!open) { setSelected(null); setFocus(null); } }}>
        <DialogContent>
          {selected && (
            <>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                {selected.title}
                <Badge variant={impactTone[selected.impact]}>{selected.impact}</Badge>
              </DialogTitle>
              <DialogDescription>
                {formatLocalDateTime(selected.date)} · {selected.country} · Forecast {selected.forecast || '—'} · Previous {selected.previous || '—'}
              </DialogDescription>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
