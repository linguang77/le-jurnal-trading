'use client';

import { useMemo, useState } from 'react';
import type { DateRange } from '@tradelog/shared-types';
import { computePerformanceSummary } from '@tradelog/trading-engine';
import { filterByRange, groupBy, resolvePreset } from '@tradelog/analytics';
import { formatMoney, formatPercent, formatProfitFactor, formatSignedMoney } from '@tradelog/ui';
import { useData } from '@/lib/data/data-provider';
import { Card, CardContent, CardHeader, CardTitle, EmptyState, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/primitives';
import { DateFilter } from '@/components/dashboard/date-filter';
import { PnlBarChart } from '@/components/charts/charts';
import { StatCard } from '@/components/dashboard/stat-card';
import { cn } from '@/lib/utils';

function BreakdownTable({
  title,
  rows,
  currency,
}: {
  title: string;
  rows: Array<{ label: string; trades: number; winRate: number; pnl: number }>;
  currency: string;
}) {
  if (!rows.length) return null;
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow><TableHead>Group</TableHead><TableHead className="text-right">Trades</TableHead><TableHead className="text-right">Win rate</TableHead><TableHead className="text-right">Net P&amp;L</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.label}>
                <TableCell className="font-medium">{r.label}</TableCell>
                <TableCell className="text-right tabular-nums">{r.trades}</TableCell>
                <TableCell className="text-right tabular-nums">{formatPercent(r.winRate)}</TableCell>
                <TableCell className={cn('text-right tabular-nums font-medium', r.pnl >= 0 ? 'text-profit' : 'text-loss')}>{formatSignedMoney(r.pnl, currency)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

export default function AnalyticsPage() {
  const { trades, account, floatingPnl } = useData();
  const [range, setRange] = useState<DateRange>(() => resolvePreset('6months'));
  const filtered = useMemo(() => filterByRange(trades, range), [trades, range]);
  const summary = useMemo(() => computePerformanceSummary(filtered, account?.initialBalance ?? 0, { accountBalance: account?.balance ?? 0, floatingPnl }), [filtered, account, floatingPnl]);

  const instruments = useMemo(() => groupBy(filtered, (t) => t.instrument), [filtered]);
  const timeframes = useMemo(() => groupBy(filtered, (t) => t.timeframe ?? 'Unspecified'), [filtered]);
  const sessions = useMemo(() => groupBy(filtered, (t) => (t.session ?? 'Unspecified').replace(/_/g, ' ')), [filtered]);
  const emotions = useMemo(() => groupBy(filtered, (t) => t.emotionalCondition ?? 'Unspecified'), [filtered]);
  const strategies = useMemo(() => groupBy(filtered, (t) => t.strategy ?? 'Unspecified'), [filtered]);
  const currency = account?.currency ?? 'USD';
  const toRows = (buckets: typeof instruments) => buckets.map((b) => ({ label: b.label, trades: b.trades, winRate: b.winRate, pnl: b.pnl }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Analytics</h2>
          <p className="text-xs text-muted">Breakdowns of realized performance across your recorded trades</p>
        </div>
        <DateFilter range={range} onChange={setRange} />
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Closed Trades" value={String(summary.closedTrades)} />
        <StatCard label="Win Rate" value={formatPercent(summary.winRate)} tone={summary.winRate >= 50 ? 'profit' : 'loss'} />
        <StatCard label="Profit Factor" value={formatProfitFactor(summary.profitFactor)} />
        <StatCard label="Expectancy / trade" value={formatSignedMoney(summary.expectancy, currency)} tone={summary.expectancy >= 0 ? 'profit' : 'loss'} />
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No data in range" description="Choose a wider date range or record more trades." />
      ) : (
        <>
          <div className="grid gap-3 xl:grid-cols-2">
            <Card><CardHeader><CardTitle>Instrument Performance</CardTitle></CardHeader><CardContent><PnlBarChart data={instruments} /></CardContent></Card>
            <Card><CardHeader><CardTitle>Strategy Performance</CardTitle></CardHeader><CardContent><PnlBarChart data={strategies.slice(0, 10)} /></CardContent></Card>
            <Card><CardHeader><CardTitle>Timeframe Performance</CardTitle></CardHeader><CardContent><PnlBarChart data={timeframes} height={220} /></CardContent></Card>
            <Card><CardHeader><CardTitle>Session Performance</CardTitle></CardHeader><CardContent><PnlBarChart data={sessions} height={220} /></CardContent></Card>
          </div>
          <div className="grid gap-3 xl:grid-cols-2">
            <BreakdownTable title="By instrument" rows={toRows(instruments)} currency={currency} />
            <BreakdownTable title="By trading session" rows={toRows(sessions)} currency={currency} />
            <BreakdownTable title="By timeframe" rows={toRows(timeframes)} currency={currency} />
            <BreakdownTable title="By emotional condition (recorded only)" rows={toRows(emotions)} currency={currency} />
          </div>
          <p className="text-[11px] text-muted">
            Emotional analysis uses only states you recorded on a trade. No emotions are inferred or assumed.
          </p>
        </>
      )}
    </div>
  );
}
