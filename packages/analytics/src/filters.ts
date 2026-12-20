import type { DatePreset, DateRange, ISODate, Trade } from '@tradelog/shared-types';

export function toISODate(date: Date): ISODate {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function shiftDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

function startOfWeek(date: Date): Date {
  const d = new Date(date);
  const day = d.getUTCDay(); // 0 = Sunday
  d.setUTCDate(d.getUTCDate() - ((day + 6) % 7)); // Monday
  return d;
}

/** Resolve a preset to an explicit inclusive date range. */
export function resolvePreset(preset: DatePreset, now = new Date()): DateRange {
  const to = toISODate(now);
  switch (preset) {
    case 'today':
      return { from: to, to, preset };
    case 'week':
      return { from: toISODate(startOfWeek(now)), to, preset };
    case 'month':
      return {
        from: toISODate(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))),
        to,
        preset,
      };
    case '3months':
      return { from: toISODate(shiftDays(now, -90)), to, preset };
    case '6months':
      return { from: toISODate(shiftDays(now, -180)), to, preset };
    case 'year':
      return {
        from: toISODate(new Date(Date.UTC(now.getUTCFullYear(), 0, 1))),
        to,
        preset,
      };
    case 'all':
      return { from: '1970-01-01', to: '2999-12-31', preset };
    default:
      return { from: to, to, preset: 'custom' };
  }
}

/** Filter trades by the exit date (or entry date for open trades). */
export function filterByRange(trades: readonly Trade[], range: DateRange): Trade[] {
  return trades.filter((t) => {
    const day = toISODate(new Date(t.exitAt ?? t.entryAt));
    return day >= range.from && day <= range.to;
  });
}

export function filterByInstrument(trades: readonly Trade[], instrument: string): Trade[] {
  return instrument === 'all' ? [...trades] : trades.filter((t) => t.instrument === instrument);
}
