'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  CircleDollarSign,
  Info,
  Percent,
  Repeat2,
  ShieldAlert,
  Target,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  formatMoney,
  formatNumber,
  formatPercent,
  formatProfitFactor,
  formatR,
  formatSignedMoney,
  pnlColorClass,
} from '@tradelog/ui';
import { computePerformanceSummary } from '@tradelog/trading-engine';
import {
  buildCalendar,
  buildEquityCurve,
  computeRiskSnapshot,
  dailyPnl,
  filterByRange,
  groupBy,
  monthlyPnl,
  resolvePreset,
} from '@tradelog/analytics';
import type { DateRange } from '@tradelog/shared-types';
import { useData } from '@/lib/data/data-provider';
import { useI18n } from '@/lib/i18n';
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Select,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/primitives';
import { DateFilter } from '@/components/dashboard/date-filter';
import {
  BreakdownBars,
  CumulativeChart,
  DrawdownChart,
  EquityChart,
  Legends,
  PnlBarChart,
  WinLossPie,
} from '@/components/charts/charts';
import {
  DisciplineScore,
  GaugeCard,
  KpiCard,
  MiniCalendar,
  SessionRadar,
} from '@/components/dashboard/premium';
import { MonthlyRecap } from '@/components/dashboard/monthly-recap';
import { LeanBacktestPanel } from '@/components/lean/lean-backtest-panel';
import { SignalPanel } from '@/components/signals/signal-panel';
import { cn } from '@/lib/utils';

/** Transparent, deterministic discipline score — no subjective inputs. */
function disciplineScore(winRate: number, drawdownPercent: number, maxDrawdownPercent: number, warnings: number, streak: number): number {
  let score = 100;
  score -= Math.max(0, 50 - winRate) * 0.5; // weak win rate
  score -= Math.min(25, (drawdownPercent / Math.max(1, maxDrawdownPercent)) * 15);
  score -= Math.min(20, warnings * 8);
  score -= Math.min(15, streak * 4);
  return Math.max(0, Math.min(100, score));
}

export default function DashboardPage() {
  const { trades, account, rules, floatingPnl, mode, loading } = useData();
  const { t } = useI18n();
  const [range, setRange] = useState<DateRange>(() => resolvePreset('6months'));
  const [accountFilter, setAccountFilter] = useState('all');

  const filtered = useMemo(
    () => filterByRange(trades, range).filter((t) => accountFilter === 'all' || t.accountId === accountFilter),
    [trades, range, accountFilter],
  );

  const summary = useMemo(
    () =>
      computePerformanceSummary(filtered, account?.initialBalance ?? 0, {
        accountBalance: account?.balance ?? 0,
        floatingPnl,
      }),
    [filtered, account, floatingPnl],
  );

  const risk = useMemo(
    () =>
      account
        ? computeRiskSnapshot({ trades: filtered, account, rules, floatingPnl })
        : null,
    [filtered, account, rules, floatingPnl],
  );

  const curve = useMemo(() => buildEquityCurve(filtered, account?.initialBalance ?? 0, floatingPnl), [filtered, account, floatingPnl]);
  const daily = useMemo(() => dailyPnl(filtered), [filtered]);
  const monthly = useMemo(() => monthlyPnl(filtered), [filtered]);
  const sessions = useMemo(() => groupBy(filtered, (t) => t.session ?? 'unspecified'), [filtered]);
  const strategies = useMemo(() => groupBy(filtered, (t) => t.strategy ?? 'Unspecified'), [filtered]);
  const instruments = useMemo(() => groupBy(filtered, (t) => t.instrument), [filtered]);
  const calendar = useMemo(() => {
    const now = new Date();
    return buildCalendar(filtered, now.getUTCFullYear(), now.getUTCMonth() + 1);
  }, [filtered]);
  const recent = useMemo(
    () => [...filtered].sort((a, b) => (b.exitAt ?? b.entryAt).localeCompare(a.exitAt ?? a.entryAt)).slice(0, 6),
    [filtered],
  );
  const wow = useMemo(() => {
    const closed = [...filtered]
      .filter((t) => t.status === 'closed')
      .sort((a, b) => (b.exitAt ?? b.entryAt).localeCompare(a.exitAt ?? a.entryAt));
    const now = Date.now();
    const week = 7 * 24 * 60 * 60 * 1000;
    const inWindow = (from: number, to: number) =>
      closed.filter((t) => {
        const ts = new Date(t.exitAt ?? t.entryAt).getTime();
        return ts >= from && ts < to;
      });
    const thisWeek = inWindow(now - week, now + 1);
    const lastWeek = inWindow(now - 2 * week, now - week);
    const rate = (rows: typeof closed) => (rows.length ? (rows.filter((t) => (t.netPnl ?? 0) > 0).length / rows.length) * 100 : 0);
    return {
      current: rate(thisWeek),
      previous: rate(lastWeek),
      tradesThisWeek: thisWeek.length,
      tradesLastWeek: lastWeek.length,
    };
  }, [filtered]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
        <div className="jl-live-dot h-2 w-2 rounded-full bg-accent" />
        <p className="text-xs text-muted">Loading your trading data…</p>
      </div>
    );
  }

  const currency = account?.currency ?? 'USD';
  const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date());
  const score = disciplineScore(summary.winRate, summary.maxDrawdownPercent, rules.maxDrawdownPercent, risk?.warnings.length ?? 0, risk?.consecutiveLosses ?? 0);

  return (
    <div className="jl-enter space-y-4">
      {mode === 'demo' && (
        <div className="flex items-start gap-3 rounded-xl border border-warning/25 bg-warning/[0.06] p-3">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <div className="flex-1">
            <p className="text-[12px] font-semibold text-warning">Demo environment — synthetic data only</p>
            <p className="mt-0.5 text-[11px] text-muted">
              Figures come from a deterministic sample dataset in your browser. Connect Supabase in Settings to record real trades.
            </p>
          </div>
          <Badge variant="warning">DEMO DATA</Badge>
        </div>
      )}

      {risk && risk.warnings.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning/[0.07] p-3">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <div className="flex-1">
            <p className="text-[12px] font-semibold text-warning">Risk monitor alert</p>
            <ul className="mt-1 list-inside list-disc space-y-0.5 text-[11px] text-muted">
              {risk.warnings.slice(0, 3).map((w) => <li key={w}>{w}</li>)}
            </ul>
          </div>
          <Link href="/risk" className="shrink-0 text-[11px] font-semibold text-warning hover:underline">Review risk →</Link>
        </div>
      )}

      {/* Header + filters */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold tracking-tight">{t('page.dashboard')}</h2>
          <p className="mt-0.5 text-[11px] text-muted">
            {summary.closedTrades} closed · {summary.openTrades} open · {calendar.filter((d) => d.trades > 0).length} active days in range
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-lg border border-border bg-secondary/60 px-2.5 py-1.5">
            <span className="eyebrow">Account</span>
            <Select
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              className="h-7 w-auto min-w-[110px] border-0 bg-transparent px-1 text-[11px]"
              aria-label="Filter by account"
            >
              <option value="all">All accounts</option>
              {account && <option value={account.id}>{account.name}</option>}
            </Select>
          </div>
          <DateFilter range={range} onChange={setRange} />
        </div>
      </div>

      {/* LEAN engine artifacts — displayed as produced by the engine, before the KPI rows */}
      <LeanBacktestPanel />
      <SignalPanel />

      {/* KPI row 1 — account */}
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-5">
        <KpiCard label="Account Balance" value={formatMoney(summary.balance, currency)} sub={`Initial ${formatMoney(summary.initialBalance, currency)}`} icon={CircleDollarSign} />
        <KpiCard label="Account Equity" value={formatMoney(summary.equity, currency)} sub="Balance + unrealized P&L" icon={Wallet} tone="accent" />
        <KpiCard label="Net Profit" value={formatSignedMoney(summary.netProfit, currency)} sub={`${summary.closedTrades} closed trades`} icon={summary.netProfit >= 0 ? TrendingUp : TrendingDown} tone={summary.netProfit >= 0 ? 'profit' : 'loss'} />
        <KpiCard label="Gross Profit" value={formatMoney(summary.grossProfit, currency)} sub="Sum of winning trades" icon={ArrowUpRight} tone="profit" />
        <KpiCard label="Gross Loss" value={formatMoney(summary.grossLoss, currency)} sub="Sum of losing trades" icon={ArrowDownRight} tone="loss" />
      </div>

      {/* KPI row 2 — performance */}
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-4">
        <GaugeCard label="Win Rate" value={summary.winRate} caption={`${summary.wins}W / ${summary.losses}L`} detail={`${wow.tradesThisWeek} trades this week`} tone={summary.winRate >= 50 ? 'accent' : 'warning'} />
        <KpiCard label="Total Trades" value={formatNumber(summary.totalTrades, 0)} sub={`${summary.openTrades} open · ${summary.breakEven} break-even`} icon={Repeat2} />
        <KpiCard label="Profit Factor" value={formatProfitFactor(summary.profitFactor)} sub="Gross profit ÷ gross loss" icon={Award} tone={summary.profitFactor > 1 ? 'profit' : 'loss'} />
        <KpiCard label="Average R:R" value={`${summary.averageRiskReward.toFixed(2)} : 1`} sub={`Avg R ${formatR(summary.averageRMultiple)}`} icon={Target} />
      </div>

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <KpiCard label="Max Drawdown" value={formatMoney(summary.maxDrawdown, currency)} sub={formatPercent(summary.maxDrawdownPercent)} icon={TrendingDown} tone="loss" />
        <KpiCard label="Average Win" value={formatMoney(summary.averageWin, currency)} sub="Per winning trade" icon={ArrowUpRight} tone="profit" />
        <KpiCard label="Average Loss" value={formatMoney(summary.averageLoss, currency)} sub="Per losing trade" icon={ArrowDownRight} tone="loss" />
        <KpiCard label="Expectancy" value={formatSignedMoney(summary.expectancy, currency)} sub="Per closed trade" icon={Percent} tone={summary.expectancy >= 0 ? 'profit' : 'loss'} />
      </div>

      {/* Animated end-of-month recap (computed from all trades, not the date filter) */}
      <MonthlyRecap trades={trades} accountCurrency={currency} />

      {/* Equity + distribution */}
      <div className="grid gap-3 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Equity Curve</CardTitle>
              <p className="mt-0.5 text-[10px] text-muted">Balance and mark-to-market equity over the selected range</p>
            </div>
            <Legends />
          </CardHeader>
          <CardContent><EquityChart data={curve} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Win / Loss Ratio</CardTitle><p className="mt-0.5 text-[10px] text-muted">Closed trades only</p></CardHeader>
          <CardContent>
            <WinLossPie wins={summary.wins} losses={summary.losses} breakEven={summary.breakEven} />
            <div className="mt-1 grid grid-cols-3 gap-2 text-center">
              <div><p className="num text-sm font-semibold text-profit">{summary.wins}</p><p className="eyebrow">Wins</p></div>
              <div><p className="num text-sm font-semibold text-loss">{summary.losses}</p><p className="eyebrow">Losses</p></div>
              <div><p className="num text-sm font-semibold text-muted">{summary.breakEven}</p><p className="eyebrow">Breakeven</p></div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Calendar + session + discipline */}
      <div className="grid gap-3 xl:grid-cols-3">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Trading Calendar</CardTitle>
            <Link href="/calendar" className="text-[10px] font-semibold text-accent hover:underline">Open →</Link>
          </CardHeader>
          <CardContent><MiniCalendar days={calendar} monthLabel={monthLabel} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Session Performance</CardTitle><p className="mt-0.5 text-[10px] text-muted">Net P&L by trading session</p></CardHeader>
          <CardContent><SessionRadar data={sessions} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Trading Discipline</CardTitle><p className="mt-0.5 text-[10px] text-muted">How closely you follow your recorded rules</p></CardHeader>
          <CardContent><DisciplineScore score={score} warnings={risk?.warnings ?? []} /></CardContent>
        </Card>
      </div>

      {/* P&L breakdowns */}
      <div className="grid gap-3 xl:grid-cols-3">
        <Card><CardHeader><CardTitle>Daily P&amp;L</CardTitle></CardHeader><CardContent><PnlBarChart data={daily.slice(-30)} height={220} /></CardContent></Card>
        <Card><CardHeader><CardTitle>Monthly P&amp;L</CardTitle></CardHeader><CardContent><PnlBarChart data={monthly} height={220} /></CardContent></Card>
        <Card><CardHeader><CardTitle>Cumulative Profit</CardTitle></CardHeader><CardContent><CumulativeChart data={curve} /></CardContent></Card>
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <Card><CardHeader><CardTitle>By Strategy</CardTitle></CardHeader><CardContent><BreakdownBars data={strategies} /></CardContent></Card>
        <Card><CardHeader><CardTitle>By Instrument</CardTitle></CardHeader><CardContent><BreakdownBars data={instruments} /></CardContent></Card>
        <Card><CardHeader><CardTitle>Drawdown</CardTitle></CardHeader><CardContent><DrawdownChart data={curve} /></CardContent></Card>
      </div>

      {/* Recent trades */}
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div><CardTitle>Recent Trades</CardTitle><p className="mt-0.5 text-[10px] text-muted">Most recent records in the selected range</p></div>
          <Link href="/history" className="text-[10px] font-semibold text-accent hover:underline">View all →</Link>
        </CardHeader>
        <CardContent>
          {recent.length === 0 ? (
            <EmptyState title="No trades in this range" description="Try a wider date filter or add your first trade." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead><TableHead>Instrument</TableHead><TableHead>Side</TableHead>
                  <TableHead>Strategy</TableHead><TableHead className="text-right">Net P&amp;L</TableHead><TableHead className="text-right">R</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recent.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="whitespace-nowrap text-[11px] text-muted">{new Date(t.exitAt ?? t.entryAt).toLocaleDateString()}</TableCell>
                    <TableCell className="text-[12px] font-semibold">{t.instrument}</TableCell>
                    <TableCell><Badge variant={t.side === 'buy' ? 'profit' : 'loss'}>{t.side.toUpperCase()}</Badge></TableCell>
                    <TableCell className="text-[11px] text-muted">{t.strategy ?? '—'}</TableCell>
                    <TableCell className={cn('text-right text-[12px] font-semibold num', pnlColorClass(t.netPnl))}>{formatSignedMoney(t.netPnl, currency)}</TableCell>
                    <TableCell className={cn('text-right text-[11px] num', pnlColorClass(t.rMultiple))}>{formatR(t.rMultiple)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
