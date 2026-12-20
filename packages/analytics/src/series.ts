import type { CalendarDay, EquityPoint, PnlBucket, Trade } from '@tradelog/shared-types';
import { D, money } from '@tradelog/trading-engine';
import { toISODate } from './filters';

function netOf(t: Trade): number {
  return t.netPnl ?? (t.grossPnl ?? 0) - (t.commission ?? 0) - (t.swap ?? 0) - (t.fundingFee ?? 0);
}

export function closedTrades(trades: readonly Trade[]): Trade[] {
  return trades.filter((t) => t.status === 'closed');
}

interface BucketAccumulator {
  pnl: number;
  trades: number;
  wins: number;
  losses: number;
  breakEven: number;
}

function newBucket(): BucketAccumulator {
  return { pnl: 0, trades: 0, wins: 0, losses: 0, breakEven: 0 };
}

function addTrade(acc: BucketAccumulator, pnl: number): void {
  acc.pnl += pnl;
  acc.trades += 1;
  if (pnl > 0) acc.wins += 1;
  else if (pnl < 0) acc.losses += 1;
  else acc.breakEven += 1;
}

function finish(acc: BucketAccumulator, key: string, label: string): PnlBucket {
  return {
    key,
    label,
    pnl: money(acc.pnl),
    trades: acc.trades,
    wins: acc.wins,
    losses: acc.losses,
    breakEven: acc.breakEven,
    winRate: acc.trades ? money((acc.wins / acc.trades) * 100) : 0,
  };
}

/** Daily realized P&L buckets, ascending by date. */
export function dailyPnl(trades: readonly Trade[]): PnlBucket[] {
  const map = new Map<string, BucketAccumulator>();
  closedTrades(trades).forEach((t) => {
    const key = toISODate(new Date(t.exitAt ?? t.entryAt));
    const acc = map.get(key) ?? newBucket();
    addTrade(acc, netOf(t));
    map.set(key, acc);
  });
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, acc]) => finish(acc, key, key));
}

/** Monthly realized P&L buckets, ascending by month. */
export function monthlyPnl(trades: readonly Trade[]): PnlBucket[] {
  const map = new Map<string, BucketAccumulator>();
  closedTrades(trades).forEach((t) => {
    const key = toISODate(new Date(t.exitAt ?? t.entryAt)).slice(0, 7);
    const acc = map.get(key) ?? newBucket();
    addTrade(acc, netOf(t));
    map.set(key, acc);
  });
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, acc]) => {
      const [y, m] = key.split('-');
      const label = new Date(Date.UTC(Number(y), Number(m) - 1, 1)).toLocaleString('en-US', {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      });
      return finish(acc, key, label);
    });
}

/** Equity curve with running peak and drawdown, daily granularity. */
export function buildEquityCurve(
  trades: readonly Trade[],
  initialBalance: number,
  floatingPnl = 0,
): EquityPoint[] {
  const days = dailyPnl(trades);
  let balance = D(initialBalance);
  let peak = balance;
  const points: EquityPoint[] = [];

  days.forEach((day) => {
    balance = balance.plus(D(day.pnl));
    if (balance.gt(peak)) peak = balance;
    const dd = peak.minus(balance);
    points.push({
      date: day.key,
      balance: money(balance),
      equity: money(balance.plus(D(floatingPnl))),
      dailyPnl: day.pnl,
      cumulativePnl: money(balance.minus(D(initialBalance))),
      drawdown: money(dd),
      drawdownPercent: peak.gt(0) ? money(dd.div(peak).mul(100)) : 0,
      peak: money(peak),
    });
  });
  return points;
}

/** Generic grouping helper used for instrument/timeframe/session/emotion charts. */
export function groupBy(
  trades: readonly Trade[],
  keyFn: (t: Trade) => string,
  labelFn: (key: string) => string = (k) => k,
): PnlBucket[] {
  const map = new Map<string, BucketAccumulator>();
  closedTrades(trades).forEach((t) => {
    const key = keyFn(t) || 'Unspecified';
    const acc = map.get(key) ?? newBucket();
    addTrade(acc, netOf(t));
    map.set(key, acc);
  });
  return [...map.entries()]
    .map(([key, acc]) => finish(acc, key, labelFn(key)))
    .sort((a, b) => b.pnl - a.pnl);
}

/** Calendar days for a given year/month (or a custom span). */
export function buildCalendar(
  trades: readonly Trade[],
  year: number,
  month: number, // 1-12
): CalendarDay[] {
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const byDate = new Map<string, BucketAccumulator>();
  closedTrades(trades).forEach((t) => {
    const key = toISODate(new Date(t.exitAt ?? t.entryAt));
    const acc = byDate.get(key) ?? newBucket();
    addTrade(acc, netOf(t));
    byDate.set(key, acc);
  });

  const pad = (n: number) => String(n).padStart(2, '0');
  const result: CalendarDay[] = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = `${year}-${pad(month)}-${pad(day)}`;
    const acc = byDate.get(key);
    result.push({
      date: key,
      pnl: acc ? money(acc.pnl) : 0,
      trades: acc?.trades ?? 0,
      wins: acc?.wins ?? 0,
      losses: acc?.losses ?? 0,
      breakEven: acc?.breakEven ?? 0,
      netResult: !acc || acc.trades === 0 ? 'none' : acc.pnl > 0 ? 'profit' : acc.pnl < 0 ? 'loss' : 'flat',
    });
  }
  return result;
}
