'use client';

import { useMemo, useState } from 'react';
import { FileBarChart, FileDown, FileSpreadsheet, FileText } from 'lucide-react';
import type { DateRange, PnlBucket } from '@tradelog/shared-types';
import { computePerformanceSummary } from '@tradelog/trading-engine';
import { filterByRange, groupBy, monthlyPnl, resolvePreset } from '@tradelog/analytics';
import { formatMoney, formatPercent, formatProfitFactor } from '@tradelog/ui';
import { useData } from '@/lib/data/data-provider';
import { exportReportPdf, exportTradesCsv, exportTradesExcel } from '@/lib/export/exporters';
import { Button, Card, CardContent, CardHeader, CardTitle, Select, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/primitives';
import { DateFilter } from '@/components/dashboard/date-filter';
import { StatCard } from '@/components/dashboard/stat-card';

type ReportType = 'daily' | 'weekly' | 'monthly' | 'annual' | 'strategy' | 'instrument' | 'risk';

const REPORTS: Array<{ value: ReportType; label: string }> = [
  { value: 'daily', label: 'Daily Report' },
  { value: 'weekly', label: 'Weekly Report' },
  { value: 'monthly', label: 'Monthly Report' },
  { value: 'annual', label: 'Annual Report' },
  { value: 'strategy', label: 'Strategy Report' },
  { value: 'instrument', label: 'Instrument Report' },
  { value: 'risk', label: 'Risk Report' },
];

export default function ReportsPage() {
  const { trades, account, rules, floatingPnl } = useData();
  const [type, setType] = useState<ReportType>('monthly');
  const [range, setRange] = useState<DateRange>(() => resolvePreset('month'));
  const filtered = useMemo(() => filterByRange(trades, range), [trades, range]);
  const summary = useMemo(() => computePerformanceSummary(filtered, account?.initialBalance ?? 0, { accountBalance: account?.balance ?? 0, floatingPnl }), [filtered, account, floatingPnl]);
  const currency = account?.currency ?? 'USD';

  const buckets: PnlBucket[] = useMemo(() => {
    switch (type) {
      case 'daily': return groupBy(filtered, (t) => (t.exitAt ?? t.entryAt).slice(0, 10));
      case 'weekly': return groupBy(filtered, (t) => {
        const d = new Date(t.exitAt ?? t.entryAt);
        const day = (d.getUTCDay() + 6) % 7;
        d.setUTCDate(d.getUTCDate() - day);
        return d.toISOString().slice(0, 10);
      });
      case 'monthly':
      case 'annual': return monthlyPnl(filtered);
      case 'strategy': return groupBy(filtered, (t) => t.strategy ?? 'Unspecified');
      case 'instrument': return groupBy(filtered, (t) => t.instrument);
      case 'risk': return groupBy(filtered, (t) => t.emotionalCondition ?? 'Unspecified');
    }
  }, [type, filtered]);

  function pdf() {
    exportReportPdf({
      title: REPORTS.find((r) => r.value === type)?.label ?? 'Report',
      periodLabel: `${range.from} to ${range.to}`,
      summary,
      trades: filtered,
      buckets,
      bucketTitle: 'P&L breakdown',
      filename: `le-jurnal-${type}-${range.to}.pdf`,
    });
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">Reports &amp; Export</h2>
        <p className="text-xs text-muted">Generate statistics and charts from actual records, then export to PDF, Excel or CSV.</p>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 p-4">
          <div className="space-y-1">
            <label className="text-xs text-muted">Report type</label>
            <Select value={type} onChange={(e) => setType(e.target.value as ReportType)} className="w-48">
              {REPORTS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </Select>
          </div>
          <div className="flex-1"><DateFilter range={range} onChange={setRange} /></div>
          <div className="flex gap-2">
            <Button size="sm" onClick={pdf}><FileDown className="h-3.5 w-3.5" /> PDF</Button>
            <Button size="sm" variant="outline" onClick={() => exportTradesExcel(filtered, summary, `le-jurnal-${type}-${range.to}.xlsx`)}><FileSpreadsheet className="h-3.5 w-3.5" /> Excel</Button>
            <Button size="sm" variant="outline" onClick={() => exportTradesCsv(filtered, `le-jurnal-${type}-${range.to}.csv`)}><FileText className="h-3.5 w-3.5" /> CSV</Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Closed trades" value={String(summary.closedTrades)} />
        <StatCard label="Net P&L" value={formatMoney(summary.netProfit, currency)} tone={summary.netProfit >= 0 ? 'profit' : 'loss'} />
        <StatCard label="Win rate" value={formatPercent(summary.winRate)} />
        <StatCard label="Profit factor" value={formatProfitFactor(summary.profitFactor)} />
      </div>

      <Card>
        <CardHeader><CardTitle>{REPORTS.find((r) => r.value === type)?.label} — {range.from} to {range.to}</CardTitle></CardHeader>
        <CardContent>
          {buckets.length === 0 ? (
            <p className="py-12 text-center text-xs text-muted">No data for the selected period.</p>
          ) : (
            <Table>
              <TableHeader><TableRow><TableHead>Group</TableHead><TableHead className="text-right">Trades</TableHead><TableHead className="text-right">Wins</TableHead><TableHead className="text-right">Losses</TableHead><TableHead className="text-right">Win rate</TableHead><TableHead className="text-right">Net P&amp;L</TableHead></TableRow></TableHeader>
              <TableBody>
                {buckets.map((b) => (
                  <TableRow key={b.key}>
                    <TableCell className="font-medium">{b.label}</TableCell>
                    <TableCell className="text-right tabular-nums">{b.trades}</TableCell>
                    <TableCell className="text-right tabular-nums">{b.wins}</TableCell>
                    <TableCell className="text-right tabular-nums">{b.losses}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatPercent(b.winRate)}</TableCell>
                    <TableCell className={`text-right tabular-nums font-medium ${b.pnl >= 0 ? 'text-profit' : 'text-loss'}`}>{formatMoney(b.pnl, currency)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {type === 'risk' && (
            <p className="mt-3 text-[11px] text-muted">
              Risk rules: max {rules.maxRiskPerTradePercent}% per trade · {rules.maxDailyLossPercent}% daily loss · {rules.maxDrawdownPercent}% max drawdown · {rules.maxConsecutiveLosses} consecutive losses.
            </p>
          )}
          <div className="mt-4 flex items-center gap-2 text-[11px] text-muted"><FileBarChart className="h-3.5 w-3.5" /> PDF exports include statistics, a breakdown table, a P&amp;L bar chart and the trade ledger.</div>
        </CardContent>
      </Card>
    </div>
  );
}
