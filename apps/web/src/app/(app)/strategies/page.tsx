'use client';

import { useEffect, useMemo, useState } from 'react';
import { Award, Plus, TrendingDown } from 'lucide-react';
import { toast } from 'sonner';
import { DEFAULT_TRADING_RULES } from '@tradelog/shared-types';
import { DEFAULT_STRATEGIES, bestAndWorst, computeStrategyStats } from '@tradelog/analytics';
import { formatMoney, formatPercent, formatProfitFactor, formatR } from '@tradelog/ui';
import { useData } from '@/lib/data/data-provider';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/primitives';
import { StatCard } from '@/components/dashboard/stat-card';

const CUSTOM_KEY = 'tradelog_custom_strategies';

export default function StrategiesPage() {
  const { trades, account } = useData();
  const [custom, setCustom] = useState<string[]>([]);
  const [newStrategy, setNewStrategy] = useState('');

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_KEY);
      if (raw) setCustom(JSON.parse(raw) as string[]);
    } catch { /* ignore */ }
  }, []);

  const stats = useMemo(
    () => computeStrategyStats(trades, account?.initialBalance ?? 10000),
    [trades, account],
  );
  const all = useMemo(() => {
    const known = new Set(stats.map((s) => s.strategy));
    return [
      ...stats,
      ...custom.filter((c) => !known.has(c)).map((name) => ({
        strategy: name,
        isCustom: true,
        totalTrades: 0,
        closedTrades: 0,
        wins: 0,
        losses: 0,
        winRate: 0,
        netProfit: 0,
        profitFactor: 0,
        averageRMultiple: 0,
        averageRiskReward: 0,
        maxDrawdown: 0,
        sampleSize: 0,
        statisticallyReliable: false,
        reliabilityNote: 'Custom strategy — no trades recorded yet.',
      })),
    ];
  }, [stats, custom]);
  const { best, worst } = bestAndWorst(stats);

  function addStrategy() {
    const name = newStrategy.trim();
    if (!name) return;
    if ([...DEFAULT_STRATEGIES, ...custom].includes(name as (typeof DEFAULT_STRATEGIES)[number])) {
      toast.error('That strategy already exists');
      return;
    }
    const next = [...custom, name];
    setCustom(next);
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(next));
    setNewStrategy('');
    toast.success('Custom strategy added');
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Strategy Analytics</h2>
          <p className="text-xs text-muted">Statistics per strategy from actual records · rankings require at least 20 closed trades</p>
        </div>
        <div className="flex gap-2">
          <Input value={newStrategy} onChange={(e) => setNewStrategy(e.target.value)} placeholder="Custom strategy name" onKeyDown={(e) => e.key === 'Enter' && addStrategy()} className="w-56" />
          <Button variant="outline" size="sm" onClick={addStrategy}><Plus className="h-3.5 w-3.5" /> Add</Button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <StatCard label="Strategies with trades" value={String(stats.filter((s) => s.closedTrades > 0).length)} />
        <Card className="p-4">
          <div className="flex items-center gap-2 text-xs text-muted"><Award className="h-4 w-4 text-profit" /> Best net result</div>
          <p className="mt-2 text-lg font-semibold">{best?.strategy ?? '—'}</p>
          <p className="text-xs text-muted">{best ? `${formatMoney(best.netProfit, account?.currency)} · ${formatPercent(best.winRate)} win rate` : 'No data'}</p>
          {best && !best.statisticallyReliable && <Badge variant="outline" className="mt-2">Small sample</Badge>}
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2 text-xs text-muted"><TrendingDown className="h-4 w-4 text-loss" /> Worst net result</div>
          <p className="mt-2 text-lg font-semibold">{worst?.strategy ?? '—'}</p>
          <p className="text-xs text-muted">{worst ? `${formatMoney(worst.netProfit, account?.currency)} · ${formatPercent(worst.winRate)} win rate` : 'No data'}</p>
          {worst && !worst.statisticallyReliable && <Badge variant="outline" className="mt-2">Small sample</Badge>}
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Strategy comparison</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Strategy</TableHead><TableHead className="text-right">Trades</TableHead><TableHead className="text-right">Win rate</TableHead>
                <TableHead className="text-right">Net P&amp;L</TableHead><TableHead className="text-right">Profit factor</TableHead>
                <TableHead className="text-right">Avg R</TableHead><TableHead className="text-right">Avg R:R</TableHead><TableHead className="text-right">Max DD</TableHead><TableHead>Reliability</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {all.map((s) => (
                <TableRow key={s.strategy}>
                  <TableCell>
                    <span className="font-medium">{s.strategy}</span>
                    {s.isCustom && <Badge variant="outline" className="ml-2">custom</Badge>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{s.closedTrades}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatPercent(s.winRate)}</TableCell>
                  <TableCell className={`text-right tabular-nums font-medium ${s.netProfit >= 0 ? 'text-profit' : 'text-loss'}`}>{formatMoney(s.netProfit, account?.currency)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatProfitFactor(s.profitFactor)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatR(s.averageRMultiple)}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.averageRiskReward.toFixed(2)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(s.maxDrawdown, account?.currency)}</TableCell>
                  <TableCell className="max-w-[260px] text-[11px] text-muted">{s.reliabilityNote}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <p className="text-[11px] text-muted">
        Default maximum risk per trade from platform rules: {DEFAULT_TRADING_RULES.maxRiskPerTradePercent}%. Strategies with fewer than 20 closed trades are shown for information only and are not claimed to be statistically reliable.
      </p>
    </div>
  );
}
