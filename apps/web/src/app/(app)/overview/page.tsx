'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  Bot,
  CalendarDays,
  ChartNoAxesCombined,
  Database,
  FileSpreadsheet,
  Newspaper,
  Plus,
  Radio,
  ShieldCheck,
  Terminal,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { formatSignedMoney, formatPercent, formatProfitFactor, pnlColorClass } from '@tradelog/ui';
import { computePerformanceSummary } from '@tradelog/trading-engine';
import { useData } from '@/lib/data/data-provider';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Textarea,
} from '@/components/ui/primitives';
import { BOOKS } from '@/lib/books/content';
import { addNews, loadNews, removeNews, type NewsItem } from '@/lib/news/store';
import { BrandMark } from '@/components/layout/brand-mark';
import { LeanBacktestPanel } from '@/components/lean/lean-backtest-panel';
import { SignalPanel } from '@/components/signals/signal-panel';

const QUICK_LINKS = [
  { href: '/integrations/mt4', label: 'MT4 Integration', desc: 'Attach the EA and auto-sync every order.', icon: Terminal, tone: 'text-accent' },
  { href: '/integrations/mt5', label: 'MT5 Integration', desc: 'Deals, positions and orders — without duplicates.', icon: Database, tone: 'text-accent' },
  { href: '/integrations/tradingview', label: 'TradingView', desc: 'Webhook alerts and manual chart journal.', icon: Radio, tone: 'text-warning' },
  { href: '/import', label: 'Excel / CSV Import', desc: 'Map, validate and import history safely.', icon: FileSpreadsheet, tone: 'text-accent' },
  { href: '/ai', label: 'AI Trading Coach', desc: 'Evidence-based review of your own records.', icon: Bot, tone: 'text-accent' },
  { href: '/risk', label: 'Risk Management', desc: 'Position sizing, limits and breach alerts.', icon: ShieldCheck, tone: 'text-loss' },
] as const;

export default function OverviewPage() {
  const { trades, account, floatingPnl, mode } = useData();
  const summary = computePerformanceSummary(trades, account?.initialBalance ?? 0, {
    accountBalance: account?.balance ?? 0,
    floatingPnl,
  });
  const currency = account?.currency ?? 'USD';

  const [news, setNews] = useState<NewsItem[]>([]);
  const [newsForm, setNewsForm] = useState({ title: '', source: '', url: '', summary: '' });
  const [ffHigh, setFfHigh] = useState<Array<{ id: string; title: string; country: string; date: string; forecast: string }>>([]);

  // localStorage hanya ada di browser — muat setelah mount agar aman saat SSR.
  useEffect(() => {
    setNews(loadNews());
  }, []);

  // Kalender Forex Factory (data nyata dari endpoint server).
  useEffect(() => {
    let active = true;
    fetch('/api/news/forexfactory', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('feed unavailable'))))
      .then((data: { items?: Array<{ id: string; title: string; country: string; date: string; impact: string; forecast: string }> }) => {
        if (!active) return;
        setFfHigh(
          (data.items ?? [])
            .filter((e) => e.impact === 'High')
            .slice(0, 5)
            .map((e) => ({ id: e.id, title: e.title, country: e.country, date: e.date, forecast: e.forecast })),
        );
      })
      .catch(() => { if (active) setFfHigh([]); });
    return () => { active = false; };
  }, []);

  const updateNewsForm = (field: keyof typeof newsForm) => (value: string) => {
    setNewsForm((current) => ({ ...current, [field]: value }));
  };

  const submitNews = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newsForm.title.trim() || !newsForm.source.trim()) return;
    setNews(
      addNews({
        title: newsForm.title,
        source: newsForm.source,
        url: newsForm.url,
        publishedAt: new Date().toISOString(),
        summary: newsForm.summary,
      }),
    );
    setNewsForm({ title: '', source: '', url: '', summary: '' });
  };

  const formatNewsDate = (value: string) =>
    new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' }).format(new Date(value));

  return (
    <div className="jl-enter space-y-5">
      {/* Hero */}
      <section className="panel relative overflow-hidden">
        <div className="absolute inset-0 grid-fade opacity-60" />
        <div className="relative flex flex-col gap-6 px-6 py-8 lg:flex-row lg:items-end lg:justify-between lg:px-9 lg:py-10">
          <div className="max-w-2xl">
            <div className="mb-4 flex items-center gap-2">
              <BrandMark size={36} />
              <Badge variant="accent">v2.0 · Professional Edition</Badge>
            </div>
            <h1 className="text-3xl font-semibold tracking-tight lg:text-[38px]">
              LE JURNAL <span className="text-accent">TRADING</span>
            </h1>
            <p className="mt-2 text-[13px] font-medium tracking-wide text-muted">
              Trade Smart. Track Everything. Improve Consistently.
            </p>
            <p className="mt-4 max-w-xl text-[12px] leading-relaxed text-muted/80">
              One workspace for every trade — from MetaTrader execution and TradingView signals to
              accurate analytics, risk control and an AI coach that only uses your real data.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link href="/trades/new" className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent px-4 text-[12px] font-semibold text-[#14213D] shadow-glow transition-colors hover:bg-accent/90">
                Add a trade <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link href="/dashboard" className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-surface/50 px-4 text-[12px] font-semibold transition-colors hover:border-accent/30">
                <ChartNoAxesCombined className="h-3.5 w-3.5" /> Open dashboard
              </Link>
            </div>
          </div>

          <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4 lg:w-auto">
            {[
              { label: 'Balance', value: formatSignedMoney(summary.balance, currency), cls: 'text-foreground' },
              { label: 'Net P&L', value: formatSignedMoney(summary.netProfit, currency), cls: pnlColorClass(summary.netProfit) },
              { label: 'Win Rate', value: formatPercent(summary.winRate), cls: 'text-foreground' },
              { label: 'Profit Factor', value: formatProfitFactor(summary.profitFactor), cls: summary.profitFactor > 1 ? 'text-profit' : 'text-loss' },
            ].map((s) => (
              <div key={s.label} className="min-w-[120px] rounded-xl border border-border bg-background/70 p-3 backdrop-blur">
                <p className="eyebrow">{s.label}</p>
                <p className={`num mt-2 text-[17px] font-semibold ${s.cls}`}>{s.value}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Hasil backtest LEAN — langsung terlihat di halaman utama */}
      <LeanBacktestPanel />
      <SignalPanel />

      {mode === 'demo' && (
        <div className="flex items-center gap-2 rounded-lg border border-warning/25 bg-warning/[0.06] px-3 py-2 text-[11px] text-muted">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-warning" />
          Demo mode — figures above come from a deterministic sample dataset. Connect Supabase in Settings for real records.
        </div>
      )}

      {/* Quick links */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[14px] font-semibold tracking-tight">Connect your workspace</h2>
          <span className="text-[10px] text-muted">Integration status is shown on each page</span>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {QUICK_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} className="panel group flex items-start gap-3 p-4 transition-colors hover:border-accent/30">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border bg-surface ${item.tone}`}>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold">{item.label}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
                  </span>
                  <span className="mt-1 block text-[10px] leading-relaxed text-muted">{item.desc}</span>
                </span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Ebook — menggantikan kartu Edukasi */}
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-accent" />
            <div>
              <CardTitle>Perpustakaan E-BOOK</CardTitle>
              <CardDescription>Baca materi seperti buku: daftar isi, halaman kertas, bookmark, dan navigasi bab.</CardDescription>
            </div>
          </div>
          <Link href="/ebooks" className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent px-3 text-[11px] font-semibold text-[#14213D] hover:bg-accent/90">
            Buka rak buku <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center gap-2">
            {BOOKS.map((book) => (
              <Link
                key={book.slug}
                href={`/ebooks/${book.slug}`}
                className="flex items-center gap-2 rounded-xl border border-border bg-surface/40 px-4 py-3 transition-colors hover:border-accent/40"
              >
                <div>
                  <p className="text-[12px] font-semibold">{book.title}</p>
                  <p className="mt-0.5 text-[10px] text-muted">{book.chapters.length} bab · ± {book.totalMinutes} menit</p>
                </div>
                <Badge variant="accent">Baca</Badge>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Forex Factory preview */}
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <div className="flex items-center gap-2"><Newspaper className="h-4 w-4 text-accent" /><CardTitle>Forex Factory — High Impact</CardTitle></div>
            <CardDescription>Kalender ekonomi mendatang, langsung dari sumbernya.</CardDescription>
          </div>
          <Link href="/news" className="text-[10px] font-semibold text-accent hover:underline">Lihat kalender penuh →</Link>
        </CardHeader>
        <CardContent>
          {ffHigh.length === 0 ? (
            <p className="py-6 text-center text-[11px] text-muted">Tidak ada event High Impact yang bisa dimuat saat ini. Buka halaman News untuk mencoba lagi.</p>
          ) : (
            <div className="space-y-1.5">
              {ffHigh.map((e) => (
                <div key={e.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface/40 px-3 py-2 text-[11px]">
                  <Badge variant="loss">{e.country}</Badge>
                  <span className="min-w-0 flex-1 font-medium">{e.title}</span>
                  <span className="text-muted">{new Date(e.date).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                  <span className="num text-muted">Forecast {e.forecast || '—'}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* NEWS */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Newspaper className="h-4 w-4 text-accent" />
            <CardTitle>NEWS</CardTitle>
          </div>
          <CardDescription>Berita/Thesis Anda sendiri — disimpan lokal di browser</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={submitNews} className="grid gap-3 rounded-xl border border-border bg-secondary/20 p-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="news-title">Judul</Label>
              <Input
                id="news-title"
                value={newsForm.title}
                onChange={(event) => updateNewsForm('title')(event.target.value)}
                placeholder="Judul berita atau thesis"
                maxLength={200}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="news-source">Sumber</Label>
              <Input
                id="news-source"
                value={newsForm.source}
                onChange={(event) => updateNewsForm('source')(event.target.value)}
                placeholder="Nama sumber / publikasi"
                maxLength={120}
                required
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="news-url">URL (opsional)</Label>
              <Input
                id="news-url"
                type="url"
                value={newsForm.url}
                onChange={(event) => updateNewsForm('url')(event.target.value)}
                placeholder="https://..."
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="news-summary">Ringkasan (opsional)</Label>
              <Textarea
                id="news-summary"
                value={newsForm.summary}
                onChange={(event) => updateNewsForm('summary')(event.target.value)}
                placeholder="Catatan atau ringkasan singkat"
                rows={2}
                maxLength={1000}
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" size="sm">
                <Plus className="h-3.5 w-3.5" /> Tambah berita
              </Button>
            </div>
          </form>

          {news.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-secondary/20 px-4 py-8 text-center text-[12px] text-muted">
              Belum ada berita. Tambahkan berita pertama Anda di atas.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {news.map((item) => (
                <li key={item.id} className="rounded-xl border border-border bg-surface/40 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      {item.url ? (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[12px] font-semibold text-accent hover:underline"
                        >
                          {item.title}
                        </a>
                      ) : (
                        <p className="text-[12px] font-semibold">{item.title}</p>
                      )}
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-muted">
                        <span>{item.source}</span>
                        <span aria-hidden>·</span>
                        <time dateTime={item.publishedAt}>{formatNewsDate(item.publishedAt)}</time>
                      </p>
                      {item.summary ? <p className="mt-2 text-[11px] leading-relaxed text-muted">{item.summary}</p> : null}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Hapus berita ${item.title}`}
                      onClick={() => setNews(removeNews(item.id))}
                    >
                      <Trash2 className="h-4 w-4 text-loss" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Summary strip */}
      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-center gap-2"><TrendingUp className="h-4 w-4 text-accent" /><h3 className="text-[12px] font-semibold">Trading journal</h3></div>
          <p className="num mt-3 text-2xl font-semibold">{summary.totalTrades}</p>
          <p className="mt-1 text-[10px] text-muted">Recorded trades · {summary.closedTrades} closed</p>
          <Link href="/trades" className="mt-4 inline-block text-[11px] font-semibold text-accent hover:underline">Open journal →</Link>
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-accent" /><h3 className="text-[12px] font-semibold">Consistency</h3></div>
          <p className="num mt-3 text-2xl font-semibold">{formatPercent(summary.winRate)}</p>
          <p className="mt-1 text-[10px] text-muted">Win rate across closed trades</p>
          <Link href="/calendar" className="mt-4 inline-block text-[11px] font-semibold text-accent hover:underline">Open calendar →</Link>
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-accent" /><h3 className="text-[12px] font-semibold">Risk control</h3></div>
          <p className="num mt-3 text-2xl font-semibold">{formatSignedMoney(summary.maxDrawdown, currency)}</p>
          <p className="mt-1 text-[10px] text-muted">Maximum drawdown observed</p>
          <Link href="/risk" className="mt-4 inline-block text-[11px] font-semibold text-accent hover:underline">Open risk →</Link>
        </Card>
      </div>
    </div>
  );
}
