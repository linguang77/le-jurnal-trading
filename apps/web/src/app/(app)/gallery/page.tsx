'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Camera, ExternalLink } from 'lucide-react';
import { formatDateTime, formatSignedMoney, pnlColorClass } from '@tradelog/ui';
import { useData } from '@/lib/data/data-provider';
import { Badge, Card, EmptyState, Input } from '@/components/ui/primitives';

type Category = 'all' | 'before' | 'after';

export default function GalleryPage() {
  const { trades, loading, account } = useData();
  const [category, setCategory] = useState<Category>('all');
  const [query, setQuery] = useState('');

  const shots = useMemo(() => {
    const q = query.trim().toLowerCase();
    return trades
      .filter((t) => {
        if (q && ![t.instrument, t.strategy, t.notes].some((v) => (v ?? '').toLowerCase().includes(q))) return false;
        return true;
      })
      .flatMap((t) => {
        const items: Array<{ id: string; url: string; label: string; category: 'before' | 'after'; trade: typeof t }> = [];
        if (t.preTradeScreenshotUrl) items.push({ id: `${t.id}-before`, url: t.preTradeScreenshotUrl, label: 'Before Entry', category: 'before', trade: t });
        if (t.postTradeScreenshotUrl) items.push({ id: `${t.id}-after`, url: t.postTradeScreenshotUrl, label: 'After Exit', category: 'after', trade: t });
        return items;
      })
      .filter((s) => category === 'all' || s.category === category)
      .sort((a, b) => (b.trade.exitAt ?? b.trade.entryAt).localeCompare(a.trade.exitAt ?? a.trade.entryAt));
  }, [trades, category, query]);

  return (
    <div className="jl-enter space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold tracking-tight">Screenshot Gallery</h2>
          <p className="mt-0.5 text-[11px] text-muted">{shots.length} chart screenshots attached to your trades</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Input className="h-9 w-52 text-[12px]" placeholder="Filter by symbol…" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="flex items-center gap-1 rounded-lg border border-border bg-secondary/60 p-1">
            {(['all', 'before', 'after'] as const).map((c) => (
              <button
                key={c}
                onClick={() => setCategory(c)}
                className={`rounded-md px-3 py-1 text-[11px] font-semibold capitalize transition-colors ${category === c ? 'bg-surface text-foreground' : 'text-muted hover:text-foreground'}`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center text-xs text-muted">Loading…</div>
      ) : shots.length === 0 ? (
        <EmptyState
          title="No screenshots yet"
          description="Attach before-entry and after-exit charts when creating or editing a trade. They will appear here automatically."
          action={<Link href="/trades/new"><Badge variant="accent" className="cursor-pointer">Add a trade →</Badge></Link>}
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shots.map((shot) => (
            <Card key={shot.id} className="group overflow-hidden">
              <div className="relative aspect-[16/10] overflow-hidden bg-secondary">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={shot.url} alt={`${shot.trade.instrument} ${shot.label}`} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                <span className="absolute left-2 top-2"><Badge variant={shot.category === 'before' ? 'accent' : 'profit'}>{shot.label}</Badge></span>
              </div>
              <div className="p-3">
                <div className="flex items-center justify-between">
                  <Link href={`/trades/${shot.trade.id}`} className="flex items-center gap-1 text-[12px] font-semibold hover:text-accent">
                    {shot.trade.instrument} <ExternalLink className="h-3 w-3" />
                  </Link>
                  <span className={`text-[12px] font-semibold num ${pnlColorClass(shot.trade.netPnl)}`}>{formatSignedMoney(shot.trade.netPnl, account?.currency)}</span>
                </div>
                <p className="mt-1 text-[10px] text-muted">{formatDateTime(shot.trade.entryAt)} · {shot.trade.strategy ?? 'No strategy'}</p>
              </div>
            </Card>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 rounded-lg border border-border bg-secondary/30 p-3 text-[11px] text-muted">
        <Camera className="h-4 w-4 shrink-0 text-accent" />
        Screenshots are stored in Supabase Storage in live mode and locally in demo mode. Never include broker passwords in a screenshot.
      </div>
    </div>
  );
}
