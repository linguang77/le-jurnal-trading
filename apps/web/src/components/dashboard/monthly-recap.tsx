'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Sparkles } from 'lucide-react';
import type { Trade } from '@tradelog/shared-types';
import { computePerformanceSummary } from '@tradelog/trading-engine';
import { closedTrades, groupBy } from '@tradelog/analytics';
import {
  formatMoney,
  formatNumber,
  formatPercent,
  formatProfitFactor,
  formatSignedMoney,
  pnlColorClass,
} from '@tradelog/ui';
import { Badge, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives';
import { RadialGauge } from '@/components/dashboard/premium';
import { cn } from '@/lib/utils';

const STORAGE_KEY = 'lejurnal_monthly_recaps';

type Tone = 'default' | 'profit' | 'loss' | 'accent' | 'warning';

const toneText: Record<Tone, string> = {
  default: 'text-foreground',
  profit: 'text-profit',
  loss: 'text-loss',
  accent: 'text-accent',
  warning: 'text-warning',
};

/**
 * Persisted snapshot. Only real, computed values are stored — no placeholders
 * or invented statistics. `tradeIds` keeps the snapshot auditable.
 */
interface RecapSnapshot {
  month: string;
  generatedAt: string;
  netPnl: number;
  closedTrades: number;
  winRate: number;
  profitFactor: number;
  largestWin: number;
  largestLoss: number;
  bestInstrument: string | null;
  worstInstrument: string | null;
  tradeIds: string[];
}

function isRecapSnapshot(value: unknown): value is RecapSnapshot {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<RecapSnapshot>;
  return (
    typeof candidate.month === 'string' &&
    typeof candidate.generatedAt === 'string' &&
    typeof candidate.netPnl === 'number' &&
    typeof candidate.closedTrades === 'number'
  );
}

/** SSR-safe read; malformed or unavailable storage simply yields no recaps. */
function readRecaps(): Record<string, RecapSnapshot> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const result: Record<string, RecapSnapshot> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (isRecapSnapshot(value)) result[key] = value;
    }
    return result;
  } catch {
    return {};
  }
}

function writeRecap(key: string, snapshot: RecapSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    const all = readRecaps();
    all[key] = snapshot;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Storage can be disabled (private mode / quota). The live calculation
    // still renders correctly, so a failed write is not a UI error.
  }
}

/** Local calendar month key, matching the last-day-of-month detection below. */
function monthKeyOf(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${month}`;
}

/**
 * 28 / 29 (leap year) / 30 / 31 — always the real last day of the month.
 * No hard-coded "31" so short months still trigger the auto recap.
 */
function lastDayOfMonth(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

function inMonth(trade: Trade, key: string): boolean {
  const date = new Date(trade.exitAt ?? trade.entryAt);
  if (Number.isNaN(date.getTime())) return false;
  return monthKeyOf(date) === key;
}

/** Subtle count-up; respects reduced-motion and never animates non-finite values. */
function useCountUp(target: number, duration = 750): number {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!Number.isFinite(target)) {
      setValue(0);
      return;
    }
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true;
    if (reduceMotion || typeof window === 'undefined') {
      setValue(target);
      return;
    }

    let frame = 0;
    const startedAt = performance.now();
    const tick = (time: number) => {
      const progress = Math.min(1, (time - startedAt) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(target * eased);
      if (progress < 1) frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [target, duration]);

  return value;
}

function StatTile({
  label,
  value,
  sub,
  tone = 'default',
  delay = 0,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: Tone;
  delay?: number;
}) {
  return (
    <div
      className="animate-fade-up rounded-lg border border-border bg-secondary/40 px-3 py-2.5"
      style={{ animationDelay: `${delay}ms` }}
    >
      <p className="eyebrow truncate">{label}</p>
      <p className={cn('num mt-1.5 truncate text-[15px] font-semibold tracking-tight', toneText[tone])}>
        {value}
      </p>
      {sub && <p className="num mt-0.5 truncate text-[10px] text-muted">{sub}</p>}
    </div>
  );
}

interface MonthRecap {
  key: string;
  label: string;
  netPnl: number;
  closedTrades: number;
  wins: number;
  losses: number;
  winRate: number;
  profitFactor: number;
  largestWin: number;
  largestLoss: number;
  bestInstrument: { label: string; pnl: number } | null;
  worstInstrument: { label: string; pnl: number } | null;
  tradeIds: string[];
}

export function MonthlyRecap({
  trades,
  accountCurrency,
}: {
  trades: Trade[];
  accountCurrency: string;
}) {
  // Defer "now" to mount so server and client first renders match (SSR-safe).
  const [now, setNow] = useState<Date | null>(null);
  const [storedAt, setStoredAt] = useState<string | null>(null);
  const [justGenerated, setJustGenerated] = useState(false);
  const handledMonthRef = useRef<string | null>(null);

  useEffect(() => {
    setNow(new Date());
  }, []);

  const monthKey = now ? monthKeyOf(now) : null;
  const isLastDay = now ? lastDayOfMonth(now) === now.getDate() : false;

  const recap = useMemo<MonthRecap | null>(() => {
    if (!now || !monthKey) return null;

    const monthTrades = trades.filter((trade) => inMonth(trade, monthKey));
    const closed = closedTrades(monthTrades);
    // computePerformanceSummary uses the documented sign convention:
    // netPnl = grossPnl - (commission + swap + fundingFee); > 0 = win.
    const summary = computePerformanceSummary(monthTrades, 0);
    const instruments = groupBy(monthTrades, (trade) => trade.instrument);
    const first = instruments[0];
    const last = instruments[instruments.length - 1];

    return {
      key: monthKey,
      label: new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(now),
      netPnl: summary.netProfit,
      closedTrades: summary.closedTrades,
      wins: summary.wins,
      losses: summary.losses,
      winRate: summary.winRate,
      profitFactor: summary.profitFactor,
      largestWin: summary.largestWin,
      largestLoss: summary.largestLoss,
      bestInstrument: first ? { label: first.label, pnl: first.pnl } : null,
      worstInstrument: last ? { label: last.label, pnl: last.pnl } : null,
      tradeIds: closed.map((trade) => trade.id),
    };
  }, [now, monthKey, trades]);

  // Auto-generate once per last day of month when no snapshot exists yet.
  useEffect(() => {
    if (!now || !monthKey || !isLastDay || !recap) return;
    if (handledMonthRef.current === monthKey) return;
    handledMonthRef.current = monthKey;

    const existing = readRecaps()[monthKey];
    if (existing) {
      setStoredAt(existing.generatedAt);
      return;
    }

    const generatedAt = new Date().toISOString();
    writeRecap(monthKey, {
      month: monthKey,
      generatedAt,
      netPnl: recap.netPnl,
      closedTrades: recap.closedTrades,
      winRate: recap.winRate,
      profitFactor: recap.profitFactor,
      largestWin: recap.largestWin,
      largestLoss: recap.largestLoss,
      bestInstrument: recap.bestInstrument?.label ?? null,
      worstInstrument: recap.worstInstrument?.label ?? null,
      tradeIds: recap.tradeIds,
    });
    setStoredAt(generatedAt);
    setJustGenerated(true);
  }, [now, monthKey, isLastDay, recap]);

  const animatedNetPnl = useCountUp(recap?.netPnl ?? 0);
  const animatedWinRate = useCountUp(recap?.winRate ?? 0, 600);

  if (!now || !recap) {
    return (
      <Card className="jl-enter animate-fade-up p-5">
        <div className="flex items-center gap-2 text-muted">
          <span className="jl-live-dot h-2 w-2 rounded-full bg-accent" />
          <p className="eyebrow">Menyiapkan rekap bulanan…</p>
        </div>
      </Card>
    );
  }

  const gaugeColor = recap.winRate >= 50 ? '#87CEEB' : '#F59E0B';
  const hasClosedTrades = recap.closedTrades > 0;

  return (
    <Card className="jl-enter animate-fade-up relative overflow-hidden p-5">
      <div className="pointer-events-none absolute -right-10 -top-14 h-40 w-40 rounded-full border border-accent/[0.09]" />
      <div className="pointer-events-none absolute -right-4 -top-8 h-24 w-24 rounded-full border border-accent/[0.07]" />

      <CardHeader className="flex-row items-start justify-between gap-3 px-0 pb-0 pt-0">
        <div className="flex items-start gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-accent/25 bg-accent/10">
            <CalendarDays className="h-4 w-4 text-accent" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <CardTitle>Rekap Trading Bulanan</CardTitle>
            <p className="mt-0.5 text-[11px] text-muted">{recap.label}</p>
          </div>
        </div>
        {isLastDay ? (
          <Badge variant="accent" className="shrink-0">
            Auto rekap · hari terakhir bulan
          </Badge>
        ) : (
          <Badge variant="outline" className="shrink-0">
            Rekap berjalan
          </Badge>
        )}
      </CardHeader>

      <CardContent className="px-0 pb-0 pt-0">
        {justGenerated && (
          <div
            className="animate-fade-up mt-4 flex items-center gap-2 rounded-lg border border-accent/30 bg-accent/[0.07] px-3 py-2 text-[11px] text-accent"
            style={{ animationDelay: '100ms' }}
          >
            <Sparkles className="jl-live-dot h-3.5 w-3.5 shrink-0" />
            <span>Rekap otomatis dibuat dan tersimpan di perangkat ini.</span>
          </div>
        )}

        {!hasClosedTrades ? (
          <div
            className="animate-fade-up mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-secondary/20 px-4 py-8 text-center"
            style={{ animationDelay: '80ms' }}
          >
            <CalendarDays className="h-5 w-5 text-muted/60" />
            <p className="mt-2 text-[12px] font-semibold">Belum ada trade ditutup bulan ini</p>
            <p className="mt-1 max-w-sm text-[11px] leading-relaxed text-muted">
              Rekap akan menampilkan P&amp;L, win rate, profit factor, dan instrumen terbaik setelah kamu
              menutup trade di {recap.label}.
            </p>
          </div>
        ) : (
          <>
            <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="eyebrow">Net P&amp;L · {recap.label}</p>
                <p
                  className={cn(
                    'num mt-1.5 text-[32px] font-semibold leading-none tracking-tight',
                    pnlColorClass(recap.netPnl),
                  )}
                >
                  {formatSignedMoney(animatedNetPnl, accountCurrency)}
                </p>
                <p className="mt-2 text-[11px] text-muted">
                  {recap.closedTrades} trade ditutup · {formatMoney(Math.abs(recap.netPnl), accountCurrency)} absolut
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <RadialGauge value={recap.winRate} color={gaugeColor}>
                  <span className="num text-[13px] font-bold" style={{ color: gaugeColor }}>
                    {formatPercent(animatedWinRate, 0)}
                  </span>
                </RadialGauge>
                <div>
                  <p className="eyebrow">Win rate</p>
                  <p className="num mt-1 text-[12px] font-semibold">{recap.wins}W / {recap.losses}L</p>
                  <p className="text-[10px] text-muted">dari trade tertutup</p>
                </div>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-5">
              <StatTile
                label="Trade ditutup"
                value={formatNumber(recap.closedTrades, 0)}
                delay={80}
              />
              <StatTile
                label="Profit factor"
                value={formatProfitFactor(recap.profitFactor)}
                tone={recap.profitFactor > 1 ? 'profit' : 'loss'}
                delay={140}
              />
              <StatTile
                label="Win terbesar"
                value={formatSignedMoney(recap.largestWin, accountCurrency)}
                tone="profit"
                delay={200}
              />
              <StatTile
                label="Loss terbesar"
                value={formatSignedMoney(recap.largestLoss, accountCurrency)}
                tone="loss"
                delay={260}
              />
              <StatTile
                label="Win rate"
                value={formatPercent(recap.winRate)}
                tone={recap.winRate >= 50 ? 'accent' : 'warning'}
                delay={320}
              />
            </div>

            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {recap.bestInstrument && (
                <StatTile
                  label="Instrumen terbaik"
                  value={recap.bestInstrument.label}
                  sub={formatSignedMoney(recap.bestInstrument.pnl, accountCurrency)}
                  tone="profit"
                  delay={380}
                />
              )}
              {recap.worstInstrument && (
                <StatTile
                  label="Instrumen terburuk"
                  value={recap.worstInstrument.label}
                  sub={formatSignedMoney(recap.worstInstrument.pnl, accountCurrency)}
                  tone="loss"
                  delay={440}
                />
              )}
            </div>
          </>
        )}

        <p className="mt-4 border-t border-border/70 pt-3 text-[10px] leading-relaxed text-muted/75">
          {storedAt
            ? `Rekap tersimpan otomatis · ${storedAt.slice(0, 10)}`
            : 'Dihitung langsung dari catatan tradingmu.'}{' '}
          Semua angka berasal dari {recap.closedTrades} trade tertutup pada {recap.label} — tanpa data rekaan.
        </p>
      </CardContent>
    </Card>
  );
}
