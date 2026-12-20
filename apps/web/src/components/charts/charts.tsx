'use client';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { EquityPoint, PnlBucket } from '@tradelog/shared-types';

const GREEN = '#5ED6AA'; // profit teal
const RED = '#FF7A7A';   // loss
const MUTED = '#7C8A81';
const axis = { stroke: 'rgba(148,163,184,.14)' };
const tooltipStyle = {
  background: 'rgb(17 20 18)',
  border: '1px solid rgb(32 40 35)',
  borderRadius: 10,
  fontSize: 11,
  color: 'rgb(240 244 241)',
  boxShadow: '0 16px 40px rgba(0,0,0,.45)',
};

function money(v: unknown): string {
  const n = Number(v ?? 0);
  return `${n > 0 ? '+' : ''}$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

export function EquityChart({ data }: { data: EquityPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={250}>
      <AreaChart data={data} margin={{ top: 8, right: 6, bottom: 0, left: -12 }}>
        <defs>
          <linearGradient id="equityFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={GREEN} stopOpacity={0.28} />
            <stop offset="100%" stopColor={GREEN} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" {...axis} vertical={false} />
        <XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} minTickGap={34} />
        <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10 }} width={64} domain={['auto', 'auto']} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v, name) => [money(v), String(name)]} />
        <Area type="monotone" dataKey="equity" stroke={GREEN} strokeWidth={2} fill="url(#equityFill)" name="Equity" dot={false} />
        <Line type="monotone" dataKey="balance" stroke="rgba(240,245,241,.45)" strokeWidth={1.3} dot={false} name="Balance" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/** Running cumulative realized profit from the equity curve. */
export function CumulativeChart({ data }: { data: EquityPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={data} margin={{ top: 8, right: 6, bottom: 0, left: -12 }}>
        <defs>
          <linearGradient id="cumFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={GREEN} stopOpacity={0.22} />
            <stop offset="100%" stopColor={GREEN} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" {...axis} vertical={false} />
        <XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} minTickGap={34} />
        <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10 }} width={64} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v) => [money(v), 'Cumulative P&L']} />
        <Area type="monotone" dataKey="cumulativePnl" stroke={GREEN} strokeWidth={2} fill="url(#cumFill)" dot={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function PnlBarChart({ data, height = 240 }: { data: PnlBucket[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 6, bottom: 0, left: -12 }}>
        <CartesianGrid strokeDasharray="3 3" {...axis} vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} minTickGap={18} />
        <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10 }} width={64} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v) => [money(v), 'Net P&L']} />
        <Bar dataKey="pnl" name="Net P&L" radius={[4, 4, 0, 0]} maxBarSize={26}>
          {data.map((entry) => (
            <Cell key={entry.key} fill={entry.pnl >= 0 ? GREEN : RED} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function DrawdownChart({ data }: { data: EquityPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={180}>
      <AreaChart data={data} margin={{ top: 8, right: 6, bottom: 0, left: -12 }}>
        <CartesianGrid strokeDasharray="3 3" {...axis} vertical={false} />
        <XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} minTickGap={30} />
        <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10 }} width={64} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`$${Number(v).toLocaleString()}`, 'Drawdown']} />
        <Area type="monotone" dataKey="drawdown" stroke={RED} strokeWidth={1.5} fill={RED} fillOpacity={0.12} dot={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function WinLossPie({ wins, losses, breakEven }: { wins: number; losses: number; breakEven: number }) {
  const data = [
    { name: 'Wins', value: wins, color: GREEN },
    { name: 'Losses', value: losses, color: RED },
    { name: 'Break-even', value: breakEven, color: MUTED },
  ].filter((d) => d.value > 0);
  if (!data.length) return <div className="flex h-[220px] items-center justify-center text-xs text-muted">No closed trades</div>;
  return (
    <ResponsiveContainer width="100%" height={220}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={56} outerRadius={82} paddingAngle={3} stroke="none">
          {data.map((d) => <Cell key={d.name} fill={d.color} />)}
        </Pie>
        <Tooltip contentStyle={tooltipStyle} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function ActivityChart({ data }: { data: PnlBucket[] }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ top: 8, right: 6, bottom: 0, left: -22 }}>
        <CartesianGrid strokeDasharray="3 3" {...axis} vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} minTickGap={18} />
        <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10 }} width={48} allowDecimals={false} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v) => [v, 'Trades']} />
        <Bar dataKey="trades" name="Trades" fill={GREEN} fillOpacity={0.75} radius={[4, 4, 0, 0]} maxBarSize={22} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Horizontal P&L breakdown for strategies / sessions / instruments. */
export function BreakdownBars({ data, limit = 6 }: { data: PnlBucket[]; limit?: number }) {
  const rows = data.slice(0, limit);
  if (!rows.length) return <div className="flex h-[180px] items-center justify-center text-xs text-muted">No data in this range.</div>;
  const max = Math.max(...rows.map((r) => Math.abs(r.pnl)), 1);
  return (
    <div className="space-y-3 py-1">
      {rows.map((row) => (
        <div key={row.key}>
          <div className="mb-1 flex items-center justify-between gap-2 text-[10px]">
            <span className="truncate font-medium text-foreground/80">{row.label}</span>
            <span className={`num shrink-0 font-semibold ${row.pnl >= 0 ? 'text-profit' : 'text-loss'}`}>{money(row.pnl)}</span>
          </div>
          <div className="relative h-1.5 overflow-hidden rounded-full bg-surface">
            <div
              className="absolute inset-y-0 left-1/2 rounded-full"
              style={{
                width: `${(Math.abs(row.pnl) / max) * 50}%`,
                background: row.pnl >= 0 ? GREEN : RED,
                transform: row.pnl >= 0 ? 'translateX(0)' : `translateX(-100%)`,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Legends() {
  return (
    <div className="flex flex-wrap items-center gap-3 text-[10px] text-muted">
      <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-profit" /> Equity</span>
      <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-loss" /> Loss</span>
      <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-muted" /> Balance</span>
    </div>
  );
}
