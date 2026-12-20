import type { TradeStatus } from '@tradelog/shared-types';

export function formatMoney(value: number | null | undefined, currency = 'USD'): string {
  const n = Number.isFinite(value ?? 0) ? (value as number) : 0;
  // Non-ISO account currencies (e.g. USC = US cents) must not throw.
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(n);
  } catch {
    const amount = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(n);
    return `${amount} ${currency}`;
  }
}

export function formatSignedMoney(value: number | null | undefined, currency = 'USD'): string {
  const n = Number.isFinite(value ?? 0) ? (value as number) : 0;
  return `${n > 0 ? '+' : ''}${formatMoney(n, currency)}`;
}

export function formatCompact(value: number | null | undefined): string {
  const n = Number.isFinite(value ?? 0) ? (value as number) : 0;
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

export function formatPercent(value: number | null | undefined, digits = 1): string {
  const n = Number.isFinite(value ?? 0) ? (value as number) : 0;
  return `${n.toFixed(digits)}%`;
}

export function formatNumber(value: number | null | undefined, digits = 2): string {
  const n = Number.isFinite(value ?? 0) ? (value as number) : 0;
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function formatPips(value: number | null | undefined): string {
  return formatNumber(value, 1);
}

export function formatR(value: number | null | undefined): string {
  const n = Number.isFinite(value ?? 0) ? (value as number) : 0;
  return `${n > 0 ? '+' : ''}${n.toFixed(2)}R`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(d);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function pnlColorClass(value: number | null | undefined): string {
  const n = value ?? 0;
  return n > 0 ? 'text-profit' : n < 0 ? 'text-loss' : 'text-muted';
}

export function statusColorClass(status: TradeStatus): string {
  switch (status) {
    case 'closed':
      return 'text-profit border-profit/30 bg-profit/10';
    case 'open':
      return 'text-accent border-accent/30 bg-accent/10';
    default:
      return 'text-muted border-border bg-muted/10';
  }
}

/** Format Infinity profit factors without producing invalid JSON/UI text. */
export function formatProfitFactor(value: number): string {
  return Number.isFinite(value) ? value.toFixed(2) : '∞';
}
