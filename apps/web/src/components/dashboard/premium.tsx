'use client';

import type { ReactNode } from 'react';
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  type LucideIcon,
} from 'lucide-react';
import type { CalendarDay, PnlBucket } from '@tradelog/shared-types';
import { formatCompact } from '@tradelog/ui';
import { cn } from '@/lib/utils';

type Tone = 'default' | 'profit' | 'loss' | 'accent' | 'warning';

const toneText: Record<Tone, string> = {
  default: 'text-foreground',
  profit: 'text-profit',
  loss: 'text-loss',
  accent: 'text-accent',
  warning: 'text-warning',
};

const toneBg: Record<Tone, string> = {
  default: 'bg-surface text-muted',
  profit: 'bg-profit/10 text-profit border-profit/20',
  loss: 'bg-loss/10 text-loss border-loss/20',
  accent: 'bg-accent/10 text-accent border-accent/20',
  warning: 'bg-warning/10 text-warning border-warning/20',
};

/* ------------------------------- KPI card -------------------------------- */
export function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = 'default',
  className,
}: {
  label: string;
  value: string;
  sub?: string;
  icon?: LucideIcon;
  tone?: Tone;
  className?: string;
}) {
  return (
    <div className={cn('panel group relative overflow-hidden p-4 transition-colors hover:border-accent/25', className)}>
      <div className="flex items-start justify-between gap-2">
        <p className="eyebrow truncate">{label}</p>
        {Icon && <Icon className={cn('h-3.5 w-3.5 shrink-0 opacity-70', toneText[tone])} strokeWidth={2} />}
      </div>
      <p className={cn('num mt-2.5 text-[22px] font-semibold leading-none tracking-tight', toneText[tone])}>{value}</p>
      {sub && <p className="mt-1.5 truncate text-[10px] text-muted/75">{sub}</p>}
      <div className={cn('pointer-events-none absolute -bottom-8 -right-8 h-20 w-20 rounded-full border opacity-[0.07]', tone === 'loss' ? 'border-loss' : 'border-accent')} />
    </div>
  );
}

/* ----------------------------- Radial gauge ------------------------------ */
export function RadialGauge({
  value,
  size = 68,
  stroke = 6,
  color = '#87CEEB',
  track = 'rgba(148,163,184,.14)',
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: ReactNode;
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped / 100)}
          style={{ transition: 'stroke-dashoffset .6s ease' }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        {children ?? <span className="num text-[13px] font-bold">{Math.round(clamped)}%</span>}
      </div>
    </div>
  );
}

/* -------------------------- Gauge KPI (WoW %) ---------------------------- */
export function GaugeCard({
  label,
  value,
  caption,
  detail,
  tone = 'accent',
}: {
  label: string;
  value: number;
  caption: string;
  detail?: string;
  tone?: Tone;
}) {
  const color = tone === 'loss' ? '#EF4444' : tone === 'warning' ? '#F59E0B' : '#87CEEB';
  return (
    <div className="panel flex items-center gap-3 p-4">
      <RadialGauge value={value} color={color}>
        <span className="num text-[15px] font-bold" style={{ color }}>{Math.round(value)}%</span>
      </RadialGauge>
      <div className="min-w-0 flex-1">
        <p className="eyebrow truncate">{label}</p>
        <p className="mt-1 truncate text-[12px] font-semibold text-foreground">{caption}</p>
        {detail && <p className="mt-0.5 truncate text-[10px] text-muted/75">{detail}</p>}
      </div>
    </div>
  );
}

/* --------------------------- Session radar ------------------------------- */
const SESSION_LABELS: Record<string, string> = {
  asian: 'Asian',
  london: 'London',
  new_york: 'New York',
  london_new_york: 'NY Open',
  off_hours: 'Off Hours',
};

export function SessionRadar({ data }: { data: PnlBucket[] }) {
  const keys = ['asian', 'london', 'new_york', 'london_new_york', 'off_hours'];
  const chart = keys.map((key) => {
    const bucket = data.find((d) => d.key.toLowerCase() === key || d.key === SESSION_LABELS[key]);
    return {
      session: SESSION_LABELS[key],
      pnl: bucket?.pnl ?? 0,
      trades: bucket?.trades ?? 0,
    };
  });
  const hasData = chart.some((d) => d.trades > 0);

  if (!hasData) {
    return <div className="flex h-[220px] items-center justify-center text-center text-[11px] text-muted">No session data in this range.</div>;
  }

  const max = Math.max(...chart.map((d) => Math.abs(d.pnl)), 1);
  return (
    <ResponsiveContainer width="100%" height={230}>
      <RadarChart data={chart} outerRadius="72%">
        <PolarGrid stroke="rgba(148,163,184,.14)" />
        <PolarAngleAxis dataKey="session" tick={{ fill: 'rgb(var(--muted))', fontSize: 10 }} />
        <PolarRadiusAxis domain={[-max, max]} tick={false} axisLine={false} />
        <Tooltip
          contentStyle={{ background: 'rgb(var(--card))', border: '1px solid rgb(var(--border))', borderRadius: 10, fontSize: 11 }}
          formatter={(value, _name, item) => [
            `${formatCompact(Number(value))} · ${(item?.payload as { trades?: number })?.trades ?? 0} trades`,
            'Net P&L',
          ]}
        />
        <Radar dataKey="pnl" stroke="#38BDF8" fill="#38BDF8" fillOpacity={0.28} strokeWidth={2} />
      </RadarChart>
    </ResponsiveContainer>
  );
}

/* ----------------------------- Mini calendar ----------------------------- */
export function MiniCalendar({
  days,
  monthLabel,
  onDayClick,
}: {
  days: CalendarDay[];
  monthLabel: string;
  onDayClick?: (day: CalendarDay) => void;
}) {
  const first = days[0]?.date;
  const offset = first ? new Date(`${first}T00:00:00Z`).getUTCDay() : 0;
  const cells: Array<{ key: string; pad: boolean; day?: CalendarDay }> = [
    ...Array.from({ length: offset }, (_, i) => ({ key: `pad-${i}`, pad: true })),
    ...days.map((d) => ({ key: d.date, pad: false, day: d })),
  ];

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-[12px] font-semibold">{monthLabel}</p>
        <div className="flex items-center gap-3 text-[9px] text-muted">
          <span className="flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-profit" />Profit</span>
          <span className="flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-loss" />Loss</span>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <span key={i} className="pb-1 text-center text-[9px] font-semibold text-muted/60">{d}</span>
        ))}
        {cells.map((cell) => {
          if (cell.pad || !cell.day) return <div key={cell.key} />;
          const day = cell.day;
          const profit = day.netResult === 'profit';
          const loss = day.netResult === 'loss';
          const flat = day.netResult === 'flat';
          return (
            <button
              key={cell.key}
              onClick={() => onDayClick?.(day)}
              title={`${day.date}: ${day.trades} trades, ${formatCompact(day.pnl)}`}
              className={cn(
                'flex h-9 flex-col items-center justify-center rounded-md border text-[10px] transition-colors',
                profit && 'border-profit/25 bg-profit/10 text-profit hover:bg-profit/20',
                loss && 'border-loss/25 bg-loss/10 text-loss hover:bg-loss/20',
                flat && 'border-border bg-surface/60 text-muted',
                day.netResult === 'none' && 'border-transparent bg-surface/30 text-muted/45 hover:bg-surface',
              )}
            >
              <span className="num font-semibold leading-none">{Number(day.date.slice(-2))}</span>
              {day.trades > 0 && <span className="num mt-0.5 text-[8px] leading-none opacity-80">{formatCompact(day.pnl)}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------- Discipline / tilt ---------------------------- */
export function DisciplineScore({
  score,
  warnings,
}: {
  score: number;
  warnings: string[];
}) {
  const clamped = Math.max(0, Math.min(100, score));
  const color = clamped >= 75 ? '#87CEEB' : clamped >= 50 ? '#F59E0B' : '#EF4444';
  return (
    <div>
      <div className="flex items-end justify-between">
        <div>
          <p className="eyebrow">Discipline Score</p>
          <p className="num mt-1 text-2xl font-semibold" style={{ color }}>{clamped.toFixed(1)}</p>
        </div>
        <span className="rounded-md border border-border px-2 py-1 text-[9px] font-semibold uppercase tracking-wide text-muted">
          {warnings.length === 0 ? 'No alerts' : `${warnings.length} alert${warnings.length > 1 ? 's' : ''}`}
        </span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface">
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${clamped}%`, background: `linear-gradient(90deg, ${color}88, ${color})` }} />
      </div>
      <div className="mt-2 flex justify-between text-[9px] text-muted/60">
        <span>0 · At risk</span>
        <span>100 · Disciplined</span>
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-muted/75">
        Derived from your recorded win rate, drawdown versus your limit, consecutive losses and active risk warnings. No subjective inputs.
      </p>
    </div>
  );
}

/* --------------------------- Delta indicators ---------------------------- */
export function DeltaPill({ value, suffix = '' }: { value: number; suffix?: string }) {
  const up = value >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn('inline-flex items-center gap-0.5 text-[10px] font-semibold', up ? 'text-profit' : 'text-loss')}>
      <Icon className="h-3 w-3" /> {Math.abs(value).toFixed(1)}{suffix}
    </span>
  );
}

export const kpiTone = toneBg;
