'use client';

import { useMemo, useState } from 'react';
import { computePerformanceSummary } from '@tradelog/trading-engine';
import { buildEquityCurve, groupBy, monthlyPnl, filterByRange, resolvePreset } from '@tradelog/analytics';
import { formatMoney, formatPercent, formatProfitFactor, formatR, formatSignedMoney, pnlColorClass } from '@tradelog/ui';
import type { DateRange } from '@tradelog/shared-types';
import { useData } from '@/lib/data/data-provider';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives';
import { DateFilter } from '@/components/dashboard/date-filter';
import { BreakdownBars, DrawdownChart, EquityChart, PnlBarChart } from '@/components/charts/charts';
import { KpiCard } from '@/components/dashboard/premium';
import { cn } from '@/lib/utils';

export default function PerformancePage() {
  const { trades, account, floatingPnl, loading } = useData();
  const [range, setRange] = useState<DateRange>(() => resolvePreset('year'));

  const filtered = useMemo(() => filterByRange(trades, range), [trades, range]);
  const summary = useMemo(
    () => computePerformanceSummary(filtered, account?.initialBalance ?? 0, { accountBalance: account?.balance ?? 0, floatingPnl }),
    [filtered, account, floatingPnl],
  );
  const curve = useMemo(() => buildEquityCurve(filtered, account?.initialBalance ?? 0, floatingPnl), [filtered, account, floatingPnl]);
  const strategies = useMemo(() => groupBy(filtered, (t) => t.strategy ?? 'Unspecified'), [filtered]);
  const sessions = useMemo(() => groupBy(filtered, (t) => t.session ?? 'unspecified'), [filtered]);
  const instruments = useMemo(() => groupBy(filtered, (t) => t.instrument), [filtered]);
  const timeframes = useMemo(() => groupBy(filtered, (t) => t.timeframe ?? 'Unspecified'), [filtered]);
  const monthly = useMemo(() => monthlyPnl(filtered), [filtered]);
  const currency = account?.currency ?? 'USD';

  if (loading) return <div className="py-16 text-center text-xs text-muted">Loading…</div>;

  return (
    <div className="jl-enter space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold tracking-tight">Performance</h2>
          <p className="mt-0.5 text-[11px] text-muted">Every figure computed from {summary.closedTrades} closed trades in range</p>
        </div>
        <DateFilter range={range} onChange={setRange} />
      </div>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 xl:grid-cols-7">
        <KpiCard label="Net Profit" value={formatSignedMoney(summary.netProfit, currency)} tone={summary.netProfit >= 0 ? 'profit' : 'loss'} />
        <KpiCard label="Profit Factor" value={formatProfitFactor(summary.profitFactor)} tone={summary.profitFactor > 1 ? 'profit' : 'loss'} />
        <KpiCard label="Win Rate" value={formatPercent(summary.winRate)} />
        <KpiCard label="Expectancy" value={formatSignedMoney(summary.expectancy, currency)} tone={summary.expectancy >= 0 ? 'profit' : 'loss'} />
        <KpiCard label="Average R" value={formatR(summary.averageRMultiple)} tone={summary.averageRMultiple >= 0 ? 'profit' : 'loss'} />
        <KpiCard label="Max Drawdown" value={formatMoney(summary.maxDrawdown, currency)} tone="loss" />
        <KpiCard label="Largest Win" value={formatMoney(summary.largestWin, currency)} tone="profit" />
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <Card><CardHeader><CardTitle>Equity Curve</CardTitle></CardHeader><CardContent><EquityChart data={curve} /></CardContent></Card>
        <Card><CardHeader><CardTitle>Drawdown Profile</CardTitle></CardHeader><CardContent><DrawdownChart data={curve} /></CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Monthly Results</CardTitle><p className="text-[10px] text-muted">Realized net P&L per month</p></CardHeader>
        <CardContent><PnlBarChart data={monthly} height={250} /></CardContent>
      </Card>

      <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-4">
        <Card><CardHeader><CardTitle>By Strategy</CardTitle></CardHeader><CardContent><BreakdownBars data={strategies} /></CardContent></Card>
        <Card><CardHeader><CardTitle>By Session</CardTitle></CardHeader><CardContent><BreakdownBars data={sessions} /></CardContent></Card>
        <Card><CardHeader><CardTitle>By Instrument</CardTitle></CardHeader><CardContent><BreakdownBars data={instruments} /></CardContent></Card>
        <Card><CardHeader><CardTitle>By Timeframe</CardTitle></CardHeader><CardContent><BreakdownBars data={timeframes} /></CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Statistical Detail</CardTitle><p className="text-[10px] text-muted">Sample size and reliability matter — small samples are flagged</p></CardHeader>
        <CardContent>
          <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
            {([
              ['Closed trades', String(summary.closedTrades)],
              ['Wins / Losses', `${summary.wins} / ${summary.losses}`],
              ['Break-even', String(summary.breakEven)],
              ['Gross profit', formatMoney(summary.grossProfit, currency)],
              ['Gross loss', formatMoney(summary.grossLoss, currency)],
              ['Total costs', formatMoney(summary.totalCosts, currency)],
              ['Average win', formatMoney(summary.averageWin, currency)],
              ['Average loss', formatMoney(summary.averageLoss, currency)],
              ['Largest loss', formatMoney(summary.largestLoss, currency)],
              ['Average R:R', `${summary.averageRiskReward.toFixed(2)} : 1`],
              ['Consecutive wins', String(summary.consecutiveWins)],
              ['Consecutive losses', String(summary.consecutiveLosses)],
              ['Avg duration', `${Math.round(summary.averageTradeDurationMinutes)} min`],
              ['Max drawdown %', formatPercent(summary.maxDrawdownPercent)],
            ] as const).map(([label, value]) => (
              <div key={label} className="flex items-center justify-between border-b border-border/60 pb-2 text-[11px]">
                <span className="text-muted">{label}</span>
                <span className={cn('num font-semibold', label.includes('loss') || label.includes('drawdown') ? 'text-loss' : 'text-foreground')}>{value}</span>
              </div>
            ))}
          </div>
          {summary.closedTrades < 20 && (
            <p className="mt-4 rounded-lg border border-warning/25 bg-warning/[0.06] p-3 text-[11px] text-warning">
              Sample size is {summary.closedTrades} closed trades. Results below 20 trades are not statistically reliable — treat them as observations, not conclusions.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
