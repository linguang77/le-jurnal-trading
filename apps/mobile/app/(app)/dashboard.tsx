import { useMemo, useState } from 'react';
import { ScrollView, RefreshControl, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { computePerformanceSummary } from '@tradelog/trading-engine';
import { dailyPnl, filterByRange, resolvePreset } from '@tradelog/analytics';
import { formatMoney, formatPercent, formatProfitFactor, formatSignedMoney } from '@tradelog/ui';
import { Badge, Button, Card, EmptyState, MiniBar, PnlText, SectionTitle, StatCard, palette } from '@/src/components/ui';
import { useApp } from '@/src/lib/app-context';

export default function DashboardScreen() {
  const { trades, account, floatingPnl, mode, refresh, user } = useApp();
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const filtered = useMemo(() => filterByRange(trades, resolvePreset('6months')), [trades]);
  const summary = useMemo(
    () => computePerformanceSummary(filtered, account?.initialBalance ?? 0, { accountBalance: account?.balance ?? 0, floatingPnl }),
    [filtered, account, floatingPnl],
  );
  const days = useMemo(() => dailyPnl(filtered).slice(-7), [filtered]);
  const maxDay = Math.max(...days.map((d) => Math.abs(d.pnl)), 1);
  const recent = filtered.slice(0, 4);
  const currency = account?.currency ?? 'USD';
  const header = useMemo(() => {
    const now = new Date();
    const hour = now.getHours();
    return {
      greeting: hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening',
      name: user?.fullName?.split(' ')[0] ?? 'Trader',
      date: now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }),
    };
  }, [user?.fullName]);

  return (
    <ScrollView
      className="flex-1 bg-background px-4 py-5"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await refresh(); setRefreshing(false); }} tintColor={palette.emerald} />}
    >
      <View className="mb-6">
        <Text className="text-[10px] font-semibold uppercase tracking-[2px] text-muted">{header.date}</Text>
        <Text className="mt-1 text-2xl font-bold text-foreground">
          {header.greeting}, <Text className="text-accent">{header.name}</Text>
        </Text>
      </View>

      {mode === 'demo' && (
        <View className="mb-5 flex-row items-center justify-between rounded-lg border border-warning/30 bg-warning/10 p-3">
          <Text className="flex-1 text-xs text-warning">Demo environment — synthetic sample data</Text>
          <Badge text="demo" tone="warning" />
        </View>
      )}

      <SectionTitle title="Performance overview" subtitle={`${summary.closedTrades} closed · ${summary.openTrades} open · 6 month range`} />

      <View className="mb-5 flex-row flex-wrap justify-between gap-2">
        <StatCard label="Net P&L" value={formatSignedMoney(summary.netProfit, currency)} tone={summary.netProfit >= 0 ? 'profit' : 'loss'} />
        <StatCard label="Win rate" value={formatPercent(summary.winRate)} tone={summary.winRate >= 50 ? 'profit' : 'default'} />
        <StatCard label="Total trades" value={String(summary.totalTrades)} />
        <StatCard label="Profit factor" value={formatProfitFactor(summary.profitFactor)} />
      </View>

      <Card className="mb-4">
        <View className="mb-1 flex-row items-center justify-between">
          <Text className="text-xs font-bold uppercase tracking-wider text-foreground">Daily P&amp;L · last 7 sessions</Text>
        </View>
        <View className="mb-4 flex-row flex-wrap gap-x-4 gap-y-1 border-b border-border pb-3">
          <Text className="text-[10px] uppercase tracking-wide text-muted">Balance <Text className="font-bold text-foreground">{formatMoney(summary.balance, currency)}</Text></Text>
          <Text className="text-[10px] uppercase tracking-wide text-muted">Equity <Text className="font-bold text-accent">{formatMoney(summary.equity, currency)}</Text></Text>
          <Text className="text-[10px] uppercase tracking-wide text-muted">Max DD <Text className="font-bold text-loss">{formatMoney(summary.maxDrawdown, currency)}</Text></Text>
        </View>
        {days.length === 0 ? (
          <EmptyState title="No daily results" description="Closed trades will appear here." />
        ) : (
          days.map((d) => (
            <View key={d.key} className="mb-2">
              <View className="mb-1 flex-row justify-between">
                <Text className="text-[11px] uppercase tracking-wide text-muted">{d.key.slice(5)}</Text>
                <PnlText value={d.pnl} currency={currency} />
              </View>
              <MiniBar value={d.pnl} max={maxDay} />
            </View>
          ))
        )}
      </Card>

      <Card className="mb-4">
        <View className="mb-3 flex-row items-center justify-between">
          <Text className="text-xs font-bold uppercase tracking-wider text-foreground">Recent trades</Text>
          <Button title="New" variant="outline" className="h-8 px-3" onPress={() => router.push('/trades/new')} />
        </View>
        {recent.length === 0 ? (
          <EmptyState title="No trades yet" description="Record your first trade to see analytics." />
        ) : (
          recent.map((t) => (
            <View key={t.id} className="flex-row items-center justify-between border-b border-border py-3">
              <View>
                <Text className="text-sm font-bold text-foreground">{t.instrument}</Text>
                <Text className="mt-0.5 text-[10px] uppercase tracking-wide text-muted">{t.side} · {t.strategy ?? 'no strategy'}</Text>
              </View>
              <PnlText value={t.netPnl} currency={currency} />
            </View>
          ))
        )}
      </Card>
    </ScrollView>
  );
}
