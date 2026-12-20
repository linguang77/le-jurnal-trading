'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, Search, SlidersHorizontal } from 'lucide-react';
import { formatDateTime, formatR, formatSignedMoney, pnlColorClass } from '@tradelog/ui';
import { useData } from '@/lib/data/data-provider';
import { exportTradesCsv } from '@/lib/export/exporters';
import { Badge, Button, Card, CardContent, EmptyState, Input, Select, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

type Tab = 'all' | 'win' | 'loss' | 'short';

export default function HistoryPage() {
  const { trades, account, loading } = useData();
  const [tab, setTab] = useState<Tab>('all');
  const [query, setQuery] = useState('');
  const [instrument, setInstrument] = useState('all');
  const [limit, setLimit] = useState(60);

  const instruments = useMemo(() => [...new Set(trades.map((t) => t.instrument))].sort(), [trades]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return trades
      .filter((t) => t.status === 'closed')
      .filter((t) => {
        if (tab === 'win' && (t.netPnl ?? 0) <= 0) return false;
        if (tab === 'loss' && (t.netPnl ?? 0) >= 0) return false;
        if (tab === 'short' && t.side !== 'sell') return false;
        if (instrument !== 'all' && t.instrument !== instrument) return false;
        if (!q) return true;
        return [t.instrument, t.strategy, t.session, t.notes, t.mistakes.join(' ')].some((v) => (v ?? '').toLowerCase().includes(q));
      })
      .sort((a, b) => (b.exitAt ?? b.entryAt).localeCompare(a.exitAt ?? a.entryAt));
  }, [trades, tab, query, instrument]);

  const totals = useMemo(() => {
    const pnl = rows.reduce((s, t) => s + (t.netPnl ?? 0), 0);
    const wins = rows.filter((t) => (t.netPnl ?? 0) > 0).length;
    return { pnl, wins, rate: rows.length ? (wins / rows.length) * 100 : 0 };
  }, [rows]);

  const tabs: Array<{ key: Tab; label: string }> = [
    { key: 'all', label: 'All' },
    { key: 'win', label: 'Win' },
    { key: 'loss', label: 'Loss' },
    { key: 'short', label: 'Short' },
  ];

  return (
    <div className="jl-enter space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold tracking-tight">Trade History</h2>
          <p className="mt-0.5 text-[11px] text-muted">{rows.length} closed trades · {totals.rate.toFixed(1)}% win rate · <span className={pnlColorClass(totals.pnl)}>{formatSignedMoney(totals.pnl, account?.currency)}</span></p>
        </div>
        <Button variant="outline" size="sm" onClick={() => exportTradesCsv(rows)}>
          <Download className="h-3.5 w-3.5" /> Export CSV
        </Button>
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
          <div className="flex items-center gap-1 rounded-lg border border-border bg-secondary/60 p-1">
            {tabs.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={cn(
                  'rounded-md px-3 py-1 text-[11px] font-semibold transition-colors',
                  tab === t.key ? 'bg-surface text-foreground shadow-sm' : 'text-muted hover:text-foreground',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted" />
            <Input className="h-9 pl-9 text-[12px]" placeholder="Search symbol, strategy, notes…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-3.5 w-3.5 text-muted" />
            <Select value={instrument} onChange={(e) => setInstrument(e.target.value)} className="h-9 w-40 text-[12px]">
              <option value="all">All instruments</option>
              {instruments.map((i) => <option key={i} value={i}>{i}</option>)}
            </Select>
          </div>
        </div>
        <CardContent className="p-0">
          {loading ? (
            <div className="py-12 text-center text-xs text-muted">Loading…</div>
          ) : rows.length === 0 ? (
            <div className="p-5"><EmptyState title="No matching trades" description="Adjust the filters or add a new trade." /></div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Exit time</TableHead><TableHead>Symbol</TableHead><TableHead>Type</TableHead>
                    <TableHead>Timeframe</TableHead><TableHead>Session</TableHead><TableHead>Strategy</TableHead>
                    <TableHead className="text-right">Lot</TableHead><TableHead className="text-right">Entry</TableHead>
                    <TableHead className="text-right">Exit</TableHead><TableHead className="text-right">Net P&amp;L</TableHead>
                    <TableHead className="text-right">R</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.slice(0, limit).map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="whitespace-nowrap text-[11px] text-muted">{formatDateTime(t.exitAt)}</TableCell>
                      <TableCell><Link href={`/trades/${t.id}`} className="text-[12px] font-semibold hover:text-accent">{t.instrument}</Link></TableCell>
                      <TableCell><Badge variant={t.side === 'buy' ? 'profit' : 'loss'}>{t.side === 'buy' ? 'BUY' : 'SELL'}</Badge></TableCell>
                      <TableCell className="text-[11px] text-muted">{t.timeframe ?? '—'}</TableCell>
                      <TableCell className="text-[11px] capitalize text-muted">{t.session?.replace('_', ' ') ?? '—'}</TableCell>
                      <TableCell className="max-w-[130px] truncate text-[11px] text-muted">{t.strategy ?? '—'}</TableCell>
                      <TableCell className="text-right text-[11px] num">{t.lotSize}</TableCell>
                      <TableCell className="text-right text-[11px] num text-muted">{t.entryPrice}</TableCell>
                      <TableCell className="text-right text-[11px] num text-muted">{t.exitPrice ?? '—'}</TableCell>
                      <TableCell className={cn('text-right text-[12px] font-semibold num', pnlColorClass(t.netPnl))}>{formatSignedMoney(t.netPnl, account?.currency)}</TableCell>
                      <TableCell className={cn('text-right text-[11px] num', pnlColorClass(t.rMultiple))}>{formatR(t.rMultiple)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {rows.length > limit && (
                <div className="p-4 text-center"><Button variant="outline" size="sm" onClick={() => setLimit((l) => l + 60)}>Load more</Button></div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
