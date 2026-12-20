'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Copy, Download, Pencil, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Trade, TradeStatus } from '@tradelog/shared-types';
import { formatDateTime, formatMoney, formatR, formatSignedMoney, pnlColorClass } from '@tradelog/ui';
import { useData } from '@/lib/data/data-provider';
import { exportTradesCsv } from '@/lib/export/exporters';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, Select, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/primitives';

type SortKey = 'date' | 'instrument' | 'netPnl' | 'rMultiple' | 'winRate';

export default function TradesPage() {
  const { trades, account, deleteTrade, duplicateTrade, loading } = useData();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | TradeStatus>('all');
  const [instrument, setInstrument] = useState('all');
  const [sort, setSort] = useState<SortKey>('date');
  const [limit, setLimit] = useState(50);

  const instruments = useMemo(() => [...new Set(trades.map((t) => t.instrument))].sort(), [trades]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const result = trades.filter((t) => {
      if (status !== 'all' && t.status !== status) return false;
      if (instrument !== 'all' && t.instrument !== instrument) return false;
      if (!q) return true;
      return [t.instrument, t.strategy, t.setup, t.notes, t.mistakes.join(' '), t.side, t.id]
        .some((v) => (v ?? '').toLowerCase().includes(q));
    });
    return result.sort((a, b) => {
      switch (sort) {
        case 'instrument': return a.instrument.localeCompare(b.instrument);
        case 'netPnl': return (b.netPnl ?? 0) - (a.netPnl ?? 0);
        case 'rMultiple': return (b.rMultiple ?? 0) - (a.rMultiple ?? 0);
        default: return (b.exitAt ?? b.entryAt).localeCompare(a.exitAt ?? a.entryAt);
      }
    });
  }, [trades, query, status, instrument, sort]);

  async function handleDelete(t: Trade) {
    if (!window.confirm(`Delete ${t.instrument} trade from ${formatDateTime(t.entryAt)}? This cannot be undone.`)) return;
    try {
      await deleteTrade(t.id);
      toast.success('Trade deleted');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Delete failed');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">My Trades</h2>
          <p className="text-xs text-muted">{filtered.length} of {trades.length} records</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => exportTradesCsv(filtered)}>
            <Download className="h-3.5 w-3.5" /> CSV
          </Button>
          <Link href="/trades/new"><Button size="sm">+ New Trade</Button></Link>
        </div>
      </div>

      <Card>
        <CardHeader className="gap-3">
          <CardTitle>Filters &amp; search</CardTitle>
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
              <Input className="pl-9" placeholder="Search instrument, strategy, notes…" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="w-40">
              <option value="all">All statuses</option>
              <option value="closed">Closed</option>
              <option value="open">Open</option>
              <option value="cancelled">Cancelled</option>
            </Select>
            <Select value={instrument} onChange={(e) => setInstrument(e.target.value)} className="w-40">
              <option value="all">All instruments</option>
              {instruments.map((i) => <option key={i} value={i}>{i}</option>)}
            </Select>
            <Select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="w-44">
              <option value="date">Sort: Newest</option>
              <option value="netPnl">Sort: Net P&amp;L</option>
              <option value="rMultiple">Sort: R-Multiple</option>
              <option value="instrument">Sort: Instrument</option>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="py-12 text-center text-sm text-muted">Loading…</div>
          ) : filtered.length === 0 ? (
            <EmptyState title="No trades found" description="Adjust your filters or add a new trade." action={<Link href="/trades/new"><Button size="sm">Add Trade</Button></Link>} />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Entry</TableHead>
                    <TableHead>Instrument</TableHead>
                    <TableHead>Side</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Strategy</TableHead>
                    <TableHead className="text-right">Lot</TableHead>
                    <TableHead className="text-right">Gross</TableHead>
                    <TableHead className="text-right">Costs</TableHead>
                    <TableHead className="text-right">Net P&amp;L</TableHead>
                    <TableHead className="text-right">R</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.slice(0, limit).map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="whitespace-nowrap text-xs">{formatDateTime(t.entryAt)}</TableCell>
                      <TableCell>
                        <Link href={`/trades/${t.id}`} className="font-medium hover:text-accent">{t.instrument}</Link>
                        <p className="text-[10px] text-muted">{t.marketCategory}</p>
                      </TableCell>
                      <TableCell><Badge variant={t.side === 'buy' ? 'accent' : 'outline'}>{t.side.toUpperCase()}</Badge></TableCell>
                      <TableCell><Badge variant={t.status === 'closed' ? 'profit' : t.status === 'open' ? 'accent' : 'default'}>{t.status}</Badge></TableCell>
                      <TableCell className="max-w-[140px] truncate text-xs text-muted">{t.strategy ?? '—'}</TableCell>
                      <TableCell className="text-right text-xs tabular-nums">{t.lotSize}</TableCell>
                      <TableCell className={`text-right text-xs tabular-nums ${pnlColorClass(t.grossPnl)}`}>{formatSignedMoney(t.grossPnl, account?.currency)}</TableCell>
                      <TableCell className="text-right text-xs tabular-nums text-muted">{formatMoney(t.commission + t.swap + t.fundingFee, account?.currency)}</TableCell>
                      <TableCell className={`text-right font-medium tabular-nums ${pnlColorClass(t.netPnl)}`}>{formatSignedMoney(t.netPnl, account?.currency)}</TableCell>
                      <TableCell className={`text-right text-xs tabular-nums ${pnlColorClass(t.rMultiple)}`}>{formatR(t.rMultiple)}</TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Link href={`/trades/${t.id}`} aria-label="View"><Button variant="ghost" size="icon" className="h-7 w-7"><Pencil className="h-3.5 w-3.5" /></Button></Link>
                          <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Duplicate" onClick={async () => { await duplicateTrade(t.id); toast.success('Trade duplicated as open position'); }}><Copy className="h-3.5 w-3.5" /></Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-loss" aria-label="Delete" onClick={() => handleDelete(t)}><Trash2 className="h-3.5 w-3.5" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {filtered.length > limit && (
                <div className="mt-4 text-center">
                  <Button variant="outline" size="sm" onClick={() => setLimit((l) => l + 50)}>Load 50 more</Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
