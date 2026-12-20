import { Alert, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AlertTriangle } from 'lucide-react-native';
import { computeTradeMetrics, resolveSpec } from '@tradelog/trading-engine';
import { formatDateTime, formatMoney, formatPercent, formatR, formatSignedMoney } from '@tradelog/ui';
import { Badge, Button, Card, EmptyState, PnlText, SectionTitle } from '@/src/components/ui';
import { useApp } from '@/src/lib/app-context';

export default function TradeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { trades, account, deleteTrade, duplicateTrade } = useApp();
  const trade = trades.find((t) => t.id === id);

  if (!trade) return <View className="flex-1 bg-background p-4"><EmptyState title="Trade not found" description="It may have been deleted." /></View>;

  const spec = resolveSpec(trade.instrument);
  const metrics = computeTradeMetrics(
    {
      side: trade.side, entryPrice: trade.entryPrice, exitPrice: trade.exitPrice,
      lotSize: trade.lotSize, contractSize: trade.contractSize, quantity: trade.quantity,
      stopLoss: trade.stopLoss, takeProfit: trade.takeProfit, commission: trade.commission,
      swap: trade.swap, fundingFee: trade.fundingFee, status: trade.status, riskPercent: trade.riskPercent,
    },
    trade.contractSize ?? spec.contractSize,
  );
  const currency = account?.currency ?? 'USD';
  const rows: Array<[string, string]> = [
    ['Entry', formatDateTime(trade.entryAt)],
    ['Exit', formatDateTime(trade.exitAt)],
    ['Prices', `${trade.entryPrice} → ${trade.exitPrice ?? '—'}`],
    ['Stop / Target', `${trade.stopLoss ?? '—'} / ${trade.takeProfit ?? '—'}`],
    ['Lot / Units', `${trade.lotSize} / ${metrics.units.toFixed(0)}`],
    ['Strategy', trade.strategy ?? '—'],
    ['Emotion', trade.emotionalCondition ?? '—'],
    ['Mistakes', trade.mistakes.join(', ') || 'None recorded'],
    ['Lessons', trade.lessonsLearned ?? '—'],
  ];

  return (
    <ScrollView className="flex-1 bg-background px-4 py-5">
      <SectionTitle title={`${trade.instrument} trade`} subtitle={trade.id} />
      <View className="mb-3 flex-row gap-2">
        <Badge text={trade.status} tone={trade.status === 'closed' ? 'profit' : 'accent'} />
        <Badge text={trade.side} tone="accent" />
      </View>
      <Card className="mb-3">
        {rows.map(([label, value]) => (
          <View key={label} className="flex-row justify-between border-b border-border py-2.5">
            <Text className="text-[10px] uppercase tracking-wide text-muted">{label}</Text>
            <Text className="max-w-[65%] text-right text-xs text-foreground">{value}</Text>
          </View>
        ))}
      </Card>
      <Card className="mb-3">
        <Text className="mb-3 text-xs font-bold uppercase tracking-wider text-foreground">Financial breakdown</Text>
        <View className="flex-row justify-between py-1"><Text className="text-[10px] uppercase tracking-wide text-muted">Gross P&amp;L</Text><PnlText value={metrics.grossPnl} currency={currency} /></View>
        <View className="flex-row justify-between py-1"><Text className="text-[10px] uppercase tracking-wide text-muted">Total costs</Text><Text className="text-xs text-foreground">− {formatMoney(metrics.totalCosts, currency)}</Text></View>
        <View className="flex-row justify-between py-1"><Text className="text-[10px] uppercase tracking-wide text-muted">Net P&amp;L</Text><PnlText value={metrics.netPnl} currency={currency} /></View>
        <View className="flex-row justify-between py-1"><Text className="text-[10px] uppercase tracking-wide text-muted">Initial risk</Text><Text className="text-xs text-foreground">{formatMoney(metrics.initialRisk, currency)} ({formatPercent(metrics.riskPercent)})</Text></View>
        <View className="flex-row justify-between py-1"><Text className="text-[10px] uppercase tracking-wide text-muted">R-multiple</Text><Text className={`text-xs font-medium ${metrics.rMultiple >= 0 ? 'text-profit' : 'text-loss'}`}>{formatR(metrics.rMultiple)}</Text></View>
      </Card>
      <View className="mb-3 flex-row gap-2">
        <Button title="Edit" variant="outline" className="flex-1" onPress={() => router.push(`/trades/new?edit=${trade.id}`)} />
        <Button title="Duplicate" variant="outline" className="flex-1" onPress={async () => { await duplicateTrade(trade.id); router.back(); }} />
      </View>
      <Button
        title="Delete trade"
        variant="danger"
        onPress={() => Alert.alert('Delete trade', 'This cannot be undone.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Delete', style: 'destructive', onPress: async () => { await deleteTrade(trade.id); router.back(); } },
        ])}
      />
      <View className="h-6" />
    </ScrollView>
  );
}
