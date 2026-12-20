'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Copy, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { TRADE_CONFIDENCE_OPTIONS } from '@tradelog/shared-types';
import { computeTradeMetrics, resolveSpec } from '@tradelog/trading-engine';
import {
  formatDateTime,
  formatMoney,
  formatPercent,
  formatR,
  formatSignedMoney,
  pnlColorClass,
} from '@tradelog/ui';
import { useData } from '@/lib/data/data-provider';
import { TradeForm } from '@/components/trades/trade-form';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState } from '@/components/ui/primitives';

export default function TradeDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { trades, account, deleteTrade, duplicateTrade } = useData();
  const [editing, setEditing] = useState(false);
  const trade = trades.find((t) => t.id === params.id);

  if (!trade) {
    return (
      <EmptyState
        title="Trade not found"
        description="It may have been deleted or belongs to a different account."
        action={<Link href="/trades"><Button size="sm">Back to trades</Button></Link>}
      />
    );
  }
  if (editing) return <TradeForm trade={trade} />;

  const spec = resolveSpec(trade.instrument);
  const metrics = computeTradeMetrics(
    {
      side: trade.side,
      entryPrice: trade.entryPrice,
      exitPrice: trade.exitPrice,
      lotSize: trade.lotSize,
      contractSize: trade.contractSize,
      quantity: trade.quantity,
      stopLoss: trade.stopLoss,
      takeProfit: trade.takeProfit,
      commission: trade.commission,
      swap: trade.swap,
      fundingFee: trade.fundingFee,
      status: trade.status,
      riskPercent: trade.riskPercent,
    },
    trade.contractSize ?? spec.contractSize,
  );
  const currency = account?.currency ?? 'USD';

  const rows: Array<[string, string]> = [
    ['Instrument', `${trade.instrument} (${trade.marketCategory})`],
    ['Side / Status', `${trade.side.toUpperCase()} · ${trade.status}`],
    ['Timeframe / Session', `${trade.timeframe ?? '—'} · ${trade.session ?? '—'}`],
    ['Entry', formatDateTime(trade.entryAt)],
    ['Exit', formatDateTime(trade.exitAt)],
    ['Entry / Exit price', `${trade.entryPrice} → ${trade.exitPrice ?? '—'}`],
    ['Stop loss / Take profit', `${trade.stopLoss ?? '—'} / ${trade.takeProfit ?? '—'}`],
    ['Lot size / Units', `${trade.lotSize} / ${metrics.units.toLocaleString()}`],
    ['Contract size', String(trade.contractSize ?? spec.contractSize)],
    ['Strategy / Setup', `${trade.strategy ?? '—'} / ${trade.setup ?? '—'}`],
    ['Market condition', trade.marketCondition ?? '—'],
    ['Emosi', trade.emotionalCondition?.replace(/_/g, ' ') ?? '—'],
    [
      'Keyakinan',
      (() => {
        const c = TRADE_CONFIDENCE_OPTIONS.find((o) => o.value === trade.confidence);
        return c ? `${c.emoji} ${c.label}` : '—';
      })(),
    ],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold">{trade.instrument} trade</h2>
            <Badge variant={trade.status === 'closed' ? 'profit' : trade.status === 'open' ? 'accent' : 'default'}>{trade.status}</Badge>
          </div>
          <p className="text-xs text-muted">Trade ID {trade.id}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
          <Button variant="outline" size="sm" onClick={async () => { await duplicateTrade(trade.id); toast.success('Duplicated as open position'); }}><Copy className="h-3.5 w-3.5" /> Duplicate</Button>
          <Button variant="destructive" size="sm" onClick={async () => {
            if (!window.confirm('Delete this trade permanently?')) return;
            await deleteTrade(trade.id);
            toast.success('Trade deleted');
            router.push('/trades');
          }}><Trash2 className="h-3.5 w-3.5" /> Delete</Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Trade details</CardTitle></CardHeader>
          <CardContent>
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {rows.map(([label, value]) => (
                <div key={label} className="flex items-start justify-between gap-3 border-b border-border/60 pb-2">
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="text-right text-xs font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Financial breakdown</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              {[
                ['Gross P&L', formatSignedMoney(metrics.grossPnl, currency), metrics.grossPnl],
                ['Commission', `− ${formatMoney(metrics.commission, currency)}`, null],
                ['Swap', `− ${formatMoney(metrics.swap, currency)}`, null],
                ['Funding fee', `− ${formatMoney(metrics.fundingFee, currency)}`, null],
                ['Total costs', `− ${formatMoney(metrics.totalCosts, currency)}`, null],
                ['Net P&L', formatSignedMoney(metrics.netPnl, currency), metrics.netPnl],
              ].map(([label, value, tone]) => (
                <div key={String(label)} className="flex justify-between gap-3 border-b border-border/50 pb-1.5">
                  <span className="text-xs text-muted">{label}</span>
                  <span className={`text-xs font-medium tabular-nums ${typeof tone === 'number' ? pnlColorClass(tone) : ''}`}>{value}</span>
                </div>
              ))}
              <div className="flex justify-between pt-1"><span className="text-xs text-muted">Initial risk</span><span className="text-xs">{formatMoney(metrics.initialRisk, currency)} ({formatPercent(metrics.riskPercent)})</span></div>
              <div className="flex justify-between"><span className="text-xs text-muted">R-multiple</span><span className={`text-xs font-medium ${pnlColorClass(metrics.rMultiple)}`}>{formatR(metrics.rMultiple)}</span></div>
              <div className="flex justify-between"><span className="text-xs text-muted">Planned R:R</span><span className="text-xs">{metrics.riskReward.toFixed(2)} : 1</span></div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Evaluation</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              <p><span className="text-muted">Entry reason: </span>{trade.entryReason || '—'}</p>
              <p><span className="text-muted">Exit reason: </span>{trade.exitReason || '—'}</p>
              <p><span className="text-muted">Mistakes: </span>{trade.mistakes.length ? trade.mistakes.join(', ') : 'None recorded'}</p>
              <p><span className="text-muted">Lessons: </span>{trade.lessonsLearned || '—'}</p>
              <div className="flex gap-2 pt-2">
                {trade.preTradeScreenshotUrl && <a href={trade.preTradeScreenshotUrl} target="_blank" rel="noreferrer" className="text-accent hover:underline">Pre-trade image</a>}
                {trade.postTradeScreenshotUrl && <a href={trade.postTradeScreenshotUrl} target="_blank" rel="noreferrer" className="text-accent hover:underline">Post-trade image</a>}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {(trade.source === 'tradingview' || trade.chartUrl || trade.linkedAlertId || trade.entryConfirmationScreenshotUrl || trade.duringTradeScreenshotUrl) && (
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>TradingView context</CardTitle>
            <div className="flex gap-2">
              {trade.source && <Badge variant="accent">Source: {trade.source}</Badge>}
              {trade.linkedAlertId && <Badge variant="warning">Alert: {trade.linkedAlertId}</Badge>}
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {trade.chartUrl && (
              <a href={trade.chartUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-accent hover:underline">
                Open TradingView chart ↗
              </a>
            )}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {([
                ['preTradeScreenshotUrl', 'Before Entry'],
                ['entryConfirmationScreenshotUrl', 'Entry Confirmation'],
                ['duringTradeScreenshotUrl', 'During Trade'],
                ['postTradeScreenshotUrl', 'After Exit'],
              ] as const).map(([key, label]) => {
                const url = trade[key];
                return (
                  <div key={key} className="rounded-lg border border-border bg-secondary/40 p-2">
                    <p className="eyebrow mb-1.5">{label}</p>
                    {url ? (
                      <a href={url} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt={label} className="h-24 w-full rounded object-cover" />
                      </a>
                    ) : (
                      <div className="grid h-24 place-items-center rounded border border-dashed border-border text-[10px] text-muted/60">Not attached</div>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
