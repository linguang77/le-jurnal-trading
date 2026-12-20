'use client';

import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

const pad = (n: number) => String(n).padStart(2, '0');

function parse(value: string): { h: number; m: number } {
  const [rawH, rawM] = String(value || '').split(':').map(Number);
  return {
    h: Number.isFinite(rawH) ? Math.min(23, Math.max(0, rawH)) : 9,
    m: Number.isFinite(rawM) ? Math.min(59, Math.max(0, rawM)) : 0,
  };
}

const presets = ['00:00', '06:00', '09:00', '12:00', '15:00', '18:00', '21:00'];

/**
 * One analog dial. Only even values carry a number, but every value has a
 * tick: long ticks on the labelled (even) values, short ticks in the gaps.
 * Clicking or pressing Enter/Space on any tick selects that value.
 */
function Dial({
  unit,
  selected,
  onSelect,
}: {
  unit: 'hour' | 'minute';
  selected: number;
  onSelect: (n: number) => void;
}) {
  const count = unit === 'hour' ? 24 : 60;
  const unitLabel = unit === 'hour' ? 'Jam' : 'Menit';

  const ticks = Array.from({ length: count }, (_, n) => {
    const angle = (n / count) * Math.PI * 2 - Math.PI / 2;
    return {
      n,
      cos: Math.cos(angle),
      sin: Math.sin(angle),
      labeled: n % 2 === 0,
      active: n === selected,
    };
  });

  return (
    <svg
      viewBox="0 0 200 200"
      className="h-[150px] w-[150px] max-w-full"
      role="group"
      aria-label={`Pilih ${unitLabel.toLowerCase()}`}
    >
      <circle cx="100" cy="100" r="96" className="fill-background stroke-border" strokeWidth="1" />
      <circle cx="100" cy="100" r="74" className="fill-none stroke-border" strokeWidth="0.7" strokeDasharray="2 5" />

      {ticks.map(({ n, cos, sin, labeled, active }) => {
        const inner = labeled ? 78 : 85;
        const outer = 93;
        return (
          <g
            key={n}
            role="button"
            tabIndex={0}
            aria-label={`${unitLabel} ${pad(n)}`}
            aria-pressed={active}
            className="cursor-pointer focus:outline-none focus-visible:opacity-70"
            onClick={() => onSelect(n)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onSelect(n);
              }
            }}
          >
            {/* Generous invisible hit area over the tick and its number. */}
            <line
              x1={100 + 60 * cos}
              y1={100 + 60 * sin}
              x2={100 + 96 * cos}
              y2={100 + 96 * sin}
              stroke="transparent"
              strokeWidth="10"
              strokeLinecap="round"
            />
            <line
              x1={100 + inner * cos}
              y1={100 + inner * sin}
              x2={100 + outer * cos}
              y2={100 + outer * sin}
              className={active ? 'stroke-accent' : labeled ? 'stroke-muted' : 'stroke-border'}
              strokeWidth={active ? 2.4 : labeled ? 1.5 : 1}
              strokeLinecap="round"
              style={{ pointerEvents: 'none' }}
            />
            {labeled && (
              <text
                x={100 + 66 * cos}
                y={100 + 66 * sin + 3}
                textAnchor="middle"
                fontSize={unit === 'hour' ? 10 : 8}
                fontWeight={active ? 700 : 500}
                className={active ? 'fill-accent' : 'fill-muted'}
                style={{ pointerEvents: 'none' }}
              >
                {pad(n)}
              </text>
            )}
          </g>
        );
      })}

      <circle cx="100" cy="100" r="32" className="fill-card stroke-accent/50" strokeWidth="1" />
      <text
        x="100"
        y="100"
        textAnchor="middle"
        fontSize="20"
        fontWeight="700"
        className="fill-foreground num"
        style={{ pointerEvents: 'none' }}
      >
        {pad(selected)}
      </text>
      <text
        x="100"
        y="114"
        textAnchor="middle"
        fontSize="7"
        fontWeight="700"
        letterSpacing="1.4"
        className="fill-muted"
        style={{ pointerEvents: 'none' }}
      >
        {unitLabel.toUpperCase()}
      </text>
    </svg>
  );
}

/**
 * Circular time picker with two always-visible dials (jam + menit). Works with
 * react-hook-form via the controlled value/onChange pair.
 */
export function TimeDial({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (next: string) => void;
  label?: string;
}) {
  const [focus, setFocus] = useState<'hour' | 'minute'>('hour');
  const { h, m } = parse(value);

  const commit = (nextH: number, nextM: number) => onChange(`${pad(nextH)}:${pad(nextM)}`);

  const nudge = (delta: number) => {
    if (focus === 'hour') commit((h + delta + 24) % 24, m);
    else commit(h, (m + delta + 60) % 60);
  };

  return (
    <div className="rounded-xl border border-border bg-secondary/40 p-2.5">
      {label && <p className="eyebrow mb-2 px-1">{label}</p>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-0.5" role="group" aria-label="Satuan yang disesuaikan tombol + dan -">
          <button
            type="button"
            onClick={() => setFocus('hour')}
            aria-pressed={focus === 'hour'}
            className={cn(
              'rounded-md px-3 py-1 text-[10px] font-bold uppercase tracking-wide transition-colors',
              focus === 'hour' ? 'bg-accent/15 text-accent' : 'text-muted hover:text-foreground',
            )}
          >
            Jam
          </button>
          <button
            type="button"
            onClick={() => setFocus('minute')}
            aria-pressed={focus === 'minute'}
            className={cn(
              'rounded-md px-3 py-1 text-[10px] font-bold uppercase tracking-wide transition-colors',
              focus === 'minute' ? 'bg-accent/15 text-accent' : 'text-muted hover:text-foreground',
            )}
          >
            Menit
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button type="button" onClick={() => nudge(-1)} className="grid h-7 w-7 place-items-center rounded-md border border-border bg-background text-muted hover:text-accent" aria-label={`Kurangi ${focus === 'hour' ? 'jam' : 'menit'}`}><Minus className="h-3 w-3" /></button>
          <span className="num w-[52px] text-center text-[15px] font-semibold text-accent">{pad(h)}:{pad(m)}</span>
          <button type="button" onClick={() => nudge(1)} className="grid h-7 w-7 place-items-center rounded-md border border-border bg-background text-muted hover:text-accent" aria-label={`Tambah ${focus === 'hour' ? 'jam' : 'menit'}`}><Plus className="h-3 w-3" /></button>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-start justify-center gap-x-3 gap-y-2">
        <div className="flex w-[150px] flex-col items-center gap-1">
          <p className="eyebrow">Jam</p>
          <Dial unit="hour" selected={h} onSelect={(n) => { commit(n, m); setFocus('hour'); }} />
        </div>
        <div className="flex w-[150px] flex-col items-center gap-1">
          <p className="eyebrow">Menit</p>
          <Dial unit="minute" selected={m} onSelect={(n) => { commit(h, n); setFocus('minute'); }} />
        </div>
      </div>

      <div className="mt-2 flex flex-wrap justify-center gap-1">
        {presets.map((p) => {
          const [ph, pm] = p.split(':').map(Number);
          return (
            <button
              key={p}
              type="button"
              onClick={() => commit(ph, pm)}
              className={cn(
                'rounded-md border px-2 py-1 text-[10px] font-semibold transition-colors',
                value === p ? 'border-accent/40 bg-accent/10 text-accent' : 'border-border bg-background text-muted hover:text-foreground',
              )}
            >
              {p}
            </button>
          );
        })}
      </div>
    </div>
  );
}
