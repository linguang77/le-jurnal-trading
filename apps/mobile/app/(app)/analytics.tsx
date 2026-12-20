import { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { computePerformanceSummary } from '@tradelog/trading-engine';
import { filterByRange, groupBy, resolvePreset } from '@tradelog/analytics';
import { formatMoney, formatPercent, formatProfitFactor } from '@tradelog/ui';
import { Card, EmptyState, MiniBar, SectionTitle, StatCard } from '@/src/components/ui';
import { useApp } from '@/src/lib/app-context';

export default function AnalyticsScreen() {
  const { trades, account, floatingPnl } = useApp();
  const filtered = useMemo(() => filterByRange(trades, resolvePreset('6months')), [trades]);
  const summary = useMemo(() => computePerformanceSummary(filtered, account?.initialBalance ?? 0, { accountBalance: account?.balance ?? 0, floatingPnl }), [filtered, account, floatingPnl]);
  const instruments = useMemo(() => groupBy(filtered, (t) => t.instrument), [filtered]);
  const strategies = useMemo(() => groupBy(filtered, (t) => t.strategy ?? 'Unspecified'), [filtered]);
  const sessions = useMemo(() => groupBy(filtered, (t) => t.session ?? 'Unspecified'), [filtered]);
  const max = Math.max(...instruments.map((b) => Math.abs(b.pnl)), 1);
  const maxStrategy = Math.max(...strategies.map((b) => Math.abs(b.pnl)), 1);
  const maxSession = Math.max(...sessions.map((b) => Math.abs(b.pnl)), 1);

  return (
    <ScrollView className="flex-1 bg-background px-4 py-5">
      <SectionTitle title="Analytics" subtitle="Realized performance breakdowns from your recorded trades" />
      <View className="mb-5 flex-row flex-wrap justify-between gap-2">
        <StatCard label="Closed trades" value={String(summary.closedTrades)} />
        <StatCard label="Win rate" value={formatPercent(summary.winRate)} tone={summary.winRate >= 50 ? 'profit' : 'loss'} />
        <StatCard label="Profit factor" value={formatProfitFactor(summary.profitFactor)} />
        <StatCard label="Average R" value={`${summary.averageRMultiple.toFixed(2)}R`} />
      </View>
      {filtered.length === 0 ? (
        <EmptyState title="No data yet" description="Record closed trades to unlock analytics." />
      ) : (
        <>
          <Card className="mb-4">
            <Text className="mb-4 text-xs font-bold uppercase tracking-wider text-foreground">By instrument</Text>
            {instruments.map((b) => (
              <View key={b.key} className="mb-3">
                <View className="flex-row justify-between"><Text className="text-xs font-semibold uppercase tracking-wide text-foreground">{b.label}</Text><Text className={`text-xs font-bold tabular-nums ${b.pnl >= 0 ? 'text-profit' : 'text-loss'}`}>{formatMoney(b.pnl, account?.currency)}</Text></View>
                <View className="mt-1.5"><MiniBar value={b.pnl} max={max} /></View>
                <Text className="mt-1 text-[10px] uppercase tracking-wide text-muted">{b.trades} trades · {formatPercent(b.winRate)} win rate</Text>
              </View>
            ))}
          </Card>
          <Card className="mb-4">
            <Text className="mb-4 text-xs font-bold uppercase tracking-wider text-foreground">By strategy</Text>
            {strategies.map((b) => (
              <View key={b.key} className="mb-3">
                <View className="flex-row justify-between">
                  <Text className="flex-1 text-xs text-foreground">{b.label}</Text>
                  <Text className={`text-xs font-bold tabular-nums ${b.pnl >= 0 ? 'text-profit' : 'text-loss'}`}>{formatMoney(b.pnl, account?.currency)}</Text>
                </View>
                <View className="mt-1.5"><MiniBar value={b.pnl} max={maxStrategy} /></View>
              </View>
            ))}
          </Card>
          <Card>
            <Text className="mb-4 text-xs font-bold uppercase tracking-wider text-foreground">By trading session</Text>
            {sessions.map((b) => (
              <View key={b.key} className="mb-3">
                <View className="flex-row justify-between">
                  <Text className="flex-1 text-xs uppercase tracking-wide text-foreground">{b.label}</Text>
                  <Text className={`text-xs font-bold tabular-nums ${b.pnl >= 0 ? 'text-profit' : 'text-loss'}`}>{formatMoney(b.pnl, account?.currency)}</Text>
                </View>
                <View className="mt-1.5"><MiniBar value={b.pnl} max={maxSession} /></View>
              </View>
            ))}
          </Card>
        </>
      )}
      <View className="h-6" />
    </ScrollView>
  );
}
