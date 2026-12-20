'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CalendarDay, Trade } from '@tradelog/shared-types';
import { buildCalendar, closedTrades } from '@tradelog/analytics';
import { formatMoney, formatSignedMoney, pnlColorClass } from '@tradelog/ui';
import { useData } from '@/lib/data/data-provider';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Dialog, DialogContent, DialogDescription, DialogTitle, EmptyState, Tabs, TabsContent, TabsList, TabsTrigger, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

function dateKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

/** Same net P&L convention used by buildCalendar() in @tradelog/analytics. */
function tradeNetPnl(t: Trade): number {
  return t.netPnl ?? (t.grossPnl ?? 0) - (t.commission ?? 0) - (t.swap ?? 0) - (t.fundingFee ?? 0);
}

function formatDayLabel(value: string): string {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: string }) {
  return (
    <div className="rounded-lg border border-border bg-secondary/40 p-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className={cn('num mt-1 text-[15px] font-semibold', tone ?? 'text-foreground')}>{value}</p>
      {hint && <p className="mt-0.5 text-[10px] text-muted">{hint}</p>}
    </div>
  );
}

function DayCell({
  day,
  selected,
  onClick,
}: {
  day: CalendarDay;
  selected: boolean;
  onClick: () => void;
}) {
  const tone =
    day.netResult === 'profit'
      ? 'border-profit/40 bg-profit/10 text-profit'
      : day.netResult === 'loss'
        ? 'border-loss/40 bg-loss/10 text-loss'
        : day.netResult === 'flat'
          ? 'border-border bg-secondary text-muted'
          : 'border-border/50 bg-secondary/30 text-muted/50';
  const label = day.trades > 0
    ? `${formatDayLabel(day.date)}: ${day.trades} trades, ${formatSignedMoney(day.pnl)} net P&L. Open details.`
    : `${formatDayLabel(day.date)}: no trades. Open details.`;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-haspopup="dialog"
      aria-pressed={selected}
      className={cn(
        'flex h-20 cursor-pointer flex-col items-start justify-between rounded-md border p-2 text-left transition-all focus-ring hover:-translate-y-0.5 hover:border-accent hover:shadow-glow',
        tone,
        selected && 'ring-2 ring-accent',
      )}
    >
      <span className="text-xs font-medium">{Number(day.date.slice(-2))}</span>
      {day.trades > 0 && (
        <>
          <span className="text-[11px] font-semibold tabular-nums">{formatSignedMoney(day.pnl)}</span>
          <span className="text-[10px] opacity-80">{day.wins}W / {day.losses}L · {day.trades} trades</span>
        </>
      )}
    </button>
  );
}

export default function CalendarPage() {
  const { trades, account, loading } = useData();
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [view, setView] = useState<'month' | 'week'>('month');
  const [weekOffset, setWeekOffset] = useState(0);

  const year = cursor.getUTCFullYear();
  const month = cursor.getUTCMonth() + 1;
  const monthDays = useMemo(() => buildCalendar(trades, year, month), [trades, year, month]);
  const monthLabel = cursor.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  const weekDays = useMemo(() => {
    const anchor = new Date(Date.UTC(year, month - 1, 1 + weekOffset * 7));
    const monday = new Date(anchor);
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    const days: CalendarDay[] = [];
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(monday);
      d.setUTCDate(d.getUTCDate() + i);
      const found = monthDays.find((x) => x.date === dateKey(d));
      days.push(
        found ?? {
          date: dateKey(d),
          pnl: 0,
          trades: 0,
          wins: 0,
          losses: 0,
          breakEven: 0,
          netResult: 'none',
        },
      );
    }
    return days;
  }, [year, month, weekOffset, monthDays]);

  const selectedTrades: Trade[] = useMemo(
    () =>
      closedTrades(trades)
        .filter((t) => (t.exitAt ?? t.entryAt).slice(0, 10) === selected)
        .sort((a, b) => (a.entryAt).localeCompare(b.entryAt)),
    [trades, selected],
  );
  const selectedDay = monthDays.find((d) => d.date === selected);

  // Use the calendar day figures when available; fall back to the filtered
  // trades for week-view dates that belong to an adjacent month.
  const daySummary = useMemo(() => {
    const priced = selectedTrades.map((trade) => ({ trade, pnl: tradeNetPnl(trade) }));
    const count = selectedDay?.trades ?? priced.length;
    const wins = selectedDay?.wins ?? priced.filter((x) => x.pnl > 0).length;
    const pnl = selectedDay?.pnl ?? priced.reduce((sum, x) => sum + x.pnl, 0);
    const best = priced.length > 0 ? priced.reduce((a, b) => (b.pnl > a.pnl ? b : a)) : null;
    const worst = priced.length > 0 ? priced.reduce((a, b) => (b.pnl < a.pnl ? b : a)) : null;
    return {
      count,
      wins,
      pnl,
      winRate: count > 0 ? (wins / count) * 100 : 0,
      best,
      worst,
    };
  }, [selectedTrades, selectedDay]);

  function openDay(date: string) {
    setSelected(date);
    setDialogOpen(true);
  }

  function shiftMonth(delta: number) {
    setCursor(new Date(Date.UTC(year, month - 1 + delta, 1)));
    setSelected(null);
    setDialogOpen(false);
  }

  const weekDaysNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const firstWeekday = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;

  return (
    <div className="jl-enter space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Trading Calendar</h2>
          <p className="text-xs text-muted">Daily realized P&amp;L from closed trades · green profit, red loss, gray no activity · click a day for details</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => (view === 'month' ? shiftMonth(-1) : setWeekOffset((w) => w - 1))}><ChevronLeft className="h-4 w-4" /></Button>
          <span className="min-w-[150px] text-center text-sm font-medium">{view === 'month' ? monthLabel : `Week ${weekOffset >= 0 ? '+' : ''}${weekOffset + 1}`}</span>
          <Button variant="outline" size="icon" onClick={() => (view === 'month' ? shiftMonth(1) : setWeekOffset((w) => w + 1))}><ChevronRight className="h-4 w-4" /></Button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader>
            <Tabs value={view} onValueChange={(v) => setView(v as typeof view)}>
              <TabsList>
                <TabsTrigger value="month">Monthly</TabsTrigger>
                <TabsTrigger value="week">Weekly</TabsTrigger>
              </TabsList>
            </Tabs>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="py-16 text-center text-sm text-muted">Loading calendar…</div>
            ) : (
              <Tabs value={view}>
                <TabsContent value="month">
                  <div className="mb-2 grid grid-cols-7 gap-1 text-center text-[10px] uppercase text-muted">
                    {weekDaysNames.map((d) => <span key={d}>{d}</span>)}
                  </div>
                  <div className="grid grid-cols-7 gap-1.5">
                    {Array.from({ length: firstWeekday }).map((_, i) => <div key={`empty-${i}`} />)}
                    {monthDays.map((day) => (
                      <DayCell key={day.date} day={day} selected={selected === day.date} onClick={() => openDay(day.date)} />
                    ))}
                  </div>
                </TabsContent>
                <TabsContent value="week">
                  <div className="grid grid-cols-7 gap-1.5">
                    {weekDays.map((day) => (
                      <div key={day.date}>
                        <p className="mb-1 text-center text-[10px] text-muted">{weekDaysNames[(new Date(`${day.date}T00:00:00Z`).getUTCDay() + 6) % 7]} {Number(day.date.slice(-2))}</p>
                        <DayCell day={day} selected={selected === day.date} onClick={() => openDay(day.date)} />
                      </div>
                    ))}
                  </div>
                </TabsContent>
              </Tabs>
            )}
            <div className="mt-4 flex flex-wrap gap-4 text-[11px] text-muted">
              <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded bg-profit/40" /> Profit day</span>
              <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded bg-loss/40" /> Loss day</span>
              <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded bg-secondary" /> No activity</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{selected ? new Date(`${selected}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'Select a date'}</CardTitle>
            {selectedDay && <p className={cn('text-sm font-semibold', pnlColorClass(selectedDay.pnl))}>{formatMoney(selectedDay.pnl, account?.currency)} · {selectedDay.trades} trades</p>}
          </CardHeader>
          <CardContent>
            {!selected ? (
              <EmptyState title="No date selected" description="Click any day to see its transactions." />
            ) : selectedTrades.length === 0 ? (
              <EmptyState title="No closed trades" description="There are no realized transactions on this date." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow><TableHead>Time</TableHead><TableHead>Instrument</TableHead><TableHead>Side</TableHead><TableHead className="text-right">Net</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {selectedTrades.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="text-xs">{t.entryAt.slice(11, 16)}</TableCell>
                      <TableCell className="text-xs font-medium">{t.instrument}</TableCell>
                      <TableCell><Badge variant={t.side === 'buy' ? 'accent' : 'outline'}>{t.side.toUpperCase()}</Badge></TableCell>
                      <TableCell className={cn('text-right text-xs', pnlColorClass(t.netPnl))}>{formatSignedMoney(t.netPnl, account?.currency)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        {selected && (
          <DialogContent className="max-w-xl">
            {/* Animation is on an inner wrapper: DialogContent's transform is
                used for centering and would be overridden by the keyframes. */}
            <div className="jl-enter animate-fade-up space-y-4">
              <div className="flex flex-wrap items-center gap-2 pr-8">
                <Badge variant={daySummary.count === 0 ? 'outline' : daySummary.pnl > 0 ? 'profit' : daySummary.pnl < 0 ? 'loss' : 'warning'}>
                  {daySummary.count === 0 ? 'No activity' : daySummary.pnl > 0 ? 'Profit day' : daySummary.pnl < 0 ? 'Loss day' : 'Flat day'}
                </Badge>
                <Badge variant="outline">{selected}</Badge>
              </div>
              <div>
                <DialogTitle className="text-[17px]">{formatDayLabel(selected)}</DialogTitle>
                <DialogDescription className="mt-1">Realized trading activity for this date.</DialogDescription>
              </div>

              {daySummary.count === 0 ? (
                <div className="rounded-lg border border-dashed border-border bg-secondary/20 p-5 text-center">
                  <p className="text-sm font-medium text-foreground">No trades on this date</p>
                  <p className="mt-1 text-xs text-muted">There are no realized transactions here, so no P&amp;L, win rate, or best/worst trade is shown.</p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <Stat label="Total trades" value={String(daySummary.count)} />
                    <Stat label="Net P&L" value={formatMoney(daySummary.pnl, account?.currency)} tone={pnlColorClass(daySummary.pnl)} />
                    <Stat label="Win rate" value={`${daySummary.winRate.toFixed(1)}%`} hint={`${daySummary.wins} wins / ${daySummary.count} trades`} />
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    {daySummary.best && (
                      <div className="rounded-lg border border-profit/30 bg-profit/5 p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Best trade</p>
                        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-1">
                          <span className="text-[13px] font-semibold text-foreground">{daySummary.best.trade.instrument}</span>
                          <span className={cn('num text-[13px] font-semibold', pnlColorClass(daySummary.best.pnl))}>{formatSignedMoney(daySummary.best.pnl, account?.currency)}</span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-muted">{daySummary.best.trade.entryAt.slice(11, 16)} · {daySummary.best.trade.side.toUpperCase()}</p>
                      </div>
                    )}
                    {daySummary.worst && (
                      <div className="rounded-lg border border-loss/30 bg-loss/5 p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Worst trade</p>
                        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-1">
                          <span className="text-[13px] font-semibold text-foreground">{daySummary.worst.trade.instrument}</span>
                          <span className={cn('num text-[13px] font-semibold', pnlColorClass(daySummary.worst.pnl))}>{formatSignedMoney(daySummary.worst.pnl, account?.currency)}</span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-muted">{daySummary.worst.trade.entryAt.slice(11, 16)} · {daySummary.worst.trade.side.toUpperCase()}</p>
                      </div>
                    )}
                  </div>

                  <div>
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted">Trades on this day</p>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Time</TableHead>
                          <TableHead>Instrument</TableHead>
                          <TableHead>Side</TableHead>
                          <TableHead className="text-right">Net</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {selectedTrades.map((t) => (
                          <TableRow key={t.id}>
                            <TableCell className="text-xs">{t.entryAt.slice(11, 16)}</TableCell>
                            <TableCell className="text-xs">
                              <Link href={`/trades/${t.id}`} onClick={() => setDialogOpen(false)} className="font-medium text-accent hover:underline focus-ring">
                                {t.instrument}
                              </Link>
                            </TableCell>
                            <TableCell><Badge variant={t.side === 'buy' ? 'accent' : 'outline'}>{t.side.toUpperCase()}</Badge></TableCell>
                            <TableCell className={cn('text-right text-xs', pnlColorClass(t.netPnl))}>{formatSignedMoney(t.netPnl, account?.currency)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </>
              )}

              <div className="flex justify-end pt-1">
                <Button variant="outline" size="sm" onClick={() => setDialogOpen(false)}>Close</Button>
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
