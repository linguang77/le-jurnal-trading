'use client';

import type { DatePreset, DateRange, ISODate } from '@tradelog/shared-types';
import { resolvePreset, toISODate } from '@tradelog/analytics';
import { Input } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

const PRESETS: Array<{ key: DatePreset; label: string }> = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: '3months', label: '3M' },
  { key: '6months', label: '6M' },
  { key: 'year', label: 'Year' },
  { key: 'all', label: 'All' },
];

export function DateFilter({
  range,
  onChange,
}: {
  range: DateRange;
  onChange: (range: DateRange) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex flex-wrap items-center gap-1 rounded-md border border-border bg-secondary p-1">
        {PRESETS.map((p) => (
          <button
            key={p.key}
            onClick={() => onChange(resolvePreset(p.key))}
            className={cn(
              'rounded px-2.5 py-1 text-[11px] font-medium transition-colors',
              range.preset === p.key ? 'bg-card text-foreground' : 'text-muted hover:text-foreground',
            )}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1.5">
        <Input
          type="date"
          value={range.preset === 'custom' ? range.from : ''}
          max={range.to}
          onChange={(e) =>
            onChange({ from: e.target.value as ISODate, to: range.to, preset: 'custom' })
          }
          className="h-8 w-36 text-xs"
        />
        <span className="text-xs text-muted">to</span>
        <Input
          type="date"
          value={range.preset === 'custom' ? range.to : toISODate(new Date())}
          min={range.from}
          onChange={(e) =>
            onChange({ from: range.from, to: e.target.value as ISODate, preset: 'custom' })
          }
          className="h-8 w-36 text-xs"
        />
      </div>
    </div>
  );
}
