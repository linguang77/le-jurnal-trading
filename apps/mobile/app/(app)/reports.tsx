import { useMemo, useState } from 'react';
import { ScrollView, Text, View, Linking } from 'react-native';
import { computePerformanceSummary } from '@tradelog/trading-engine';
import { filterByRange, groupBy, resolvePreset } from '@tradelog/analytics';
import { formatMoney, formatPercent, formatProfitFactor } from '@tradelog/ui';
import { Button, Card, EmptyState, SectionTitle, StatCard } from '@/src/components/ui';
import { useApp } from '@/src/lib/app-context';

const TYPES = [
  { key: 'daily', label: 'Daily' }, { key: 'weekly', label: 'Weekly' },
  { key: 'monthly', label: 'Monthly' }, { key: 'annual', label: 'Annual' },
  { key: 'strategy', label: 'Strategy' }, { key: 'instrument', label: 'Instrument' },
  { key: 'risk', label: 'Risk' },
] as const;

export default function ReportsScreen() {
  const { trades, account, floatingPnl } = useApp();
  const [type, setType] = useState<(typeof TYPES)[number]['key']>('monthly');
  const filtered = useMemo(() => filterByRange(trades, resolvePreset(type === 'daily' ? 'today' : type === 'weekly' ? 'week' : type === 'annual' ? 'year' : '6months')), [trades, type]);
  const summary = useMemo(() => computePerformanceSummary(filtered, account?.initialBalance ?? 0, { accountBalance: account?.balance ?? 0, floatingPnl }), [filtered, account, floatingPnl]);
  const buckets = useMemo(() => {
    if (type === 'strategy') return groupBy(filtered, (t) => t.strategy ?? 'Unspecified');
    if (type === 'instrument') return groupBy(filtered, (t) => t.instrument);
    if (type === 'risk') return groupBy(filtered, (t) => t.emotionalCondition ?? 'Unspecified');
    return groupBy(filtered, (t) => (t.exitAt ?? t.entryAt).slice(0, 7));
  }, [filtered, type]);

  return (
    <ScrollView className="flex-1 bg-background px-4 py-5">
      <SectionTitle title="Reports" subtitle="Statistics preview — full PDF / Excel / CSV export is available in the web application" />
      <View className="mb-4 flex-row flex-wrap">
        {TYPES.map((t) => (
          <View key={t.key} className={`mb-1 mr-1 rounded-lg border px-3 py-1.5 ${type === t.key ? 'border-accent bg-accent/10' : 'border-border bg-surface'}`}>
            <Text className={`text-[10px] font-bold uppercase tracking-wider ${type === t.key ? 'text-accent' : 'text-muted'}`} onPress={() => setType(t.key)}>{t.label}</Text>
          </View>
        ))}
      </View>
      <View className="mb-4 flex-row flex-wrap justify-between gap-2">
        <StatCard label="Closed trades" value={String(summary.closedTrades)} />
        <StatCard label="Net P&L" value={formatMoney(summary.netProfit, account?.currency)} tone={summary.netProfit >= 0 ? 'profit' : 'loss'} />
        <StatCard label="Win rate" value={formatPercent(summary.winRate)} />
        <StatCard label="Profit factor" value={formatProfitFactor(summary.profitFactor)} />
      </View>
      <Card className="mb-4">
        <Text className="mb-3 text-xs font-bold uppercase tracking-wider text-foreground">{TYPES.find((t) => t.key === type)?.label} breakdown</Text>
        {buckets.length === 0 ? <EmptyState title="No data for this period" /> : buckets.map((b) => (
          <View key={b.key} className="flex-row justify-between border-b border-border py-2">
            <Text className="flex-1 text-xs text-foreground">{b.label}</Text>
            <Text className={`text-xs font-bold tabular-nums ${b.pnl >= 0 ? 'text-profit' : 'text-loss'}`}>{formatMoney(b.pnl, account?.currency)}</Text>
          </View>
        ))}
      </Card>
      <Button title="Open web app for exports" variant="outline" onPress={() => Linking.openURL(`${process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:3000'}/reports`)} />
      <View className="h-6" />
    </ScrollView>
  );
}
