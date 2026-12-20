import { useMemo, useState } from 'react';
import { FlatList, RefreshControl, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Search } from 'lucide-react-native';
import type { TradeStatus } from '@tradelog/shared-types';
import { formatDateTime, formatSignedMoney } from '@tradelog/ui';
import { Badge, Button, EmptyState, SectionTitle, palette } from '@/src/components/ui';
import { useApp } from '@/src/lib/app-context';

const FILTERS: Array<'all' | TradeStatus> = ['all', 'closed', 'open', 'cancelled'];

export default function TradesScreen() {
  const { trades, account, refresh } = useApp();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | TradeStatus>('all');
  const [refreshing, setRefreshing] = useState(false);

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return trades
      .filter((t) => (status === 'all' || t.status === status) && (!q || t.instrument.toLowerCase().includes(q) || (t.strategy ?? '').toLowerCase().includes(q)))
      .sort((a, b) => (b.exitAt ?? b.entryAt).localeCompare(a.exitAt ?? a.entryAt));
  }, [trades, query, status]);

  return (
    <View className="flex-1 bg-background px-4 pt-4">
      <SectionTitle title="Trade log" subtitle={`${trades.length} records in your journal`} />
      <View className="mb-3 flex-row gap-2">
        <View className="h-11 flex-1 flex-row items-center rounded-lg border border-border bg-surface px-3">
          <Search size={16} color={palette.muted} />
          <TextInput value={query} onChangeText={setQuery} placeholder="Search instruments or strategies" placeholderTextColor={palette.muted} className="ml-2 flex-1 text-sm text-foreground" />
        </View>
        <Button title="+ Add" onPress={() => router.push('/trades/new')} className="w-20" />
      </View>
      <View className="mb-4 flex-row gap-2">
        {FILTERS.map((f) => (
          <View key={f} className={`rounded-full border px-3 py-1.5 ${status === f ? 'border-accent bg-accent/10' : 'border-border bg-surface'}`}>
            <Text
              className={`text-[10px] font-bold uppercase tracking-wider ${status === f ? 'text-accent' : 'text-muted'}`}
              onPress={() => setStatus(f)}
            >
              {f}
            </Text>
          </View>
        ))}
      </View>
      <FlatList
        data={filtered}
        keyExtractor={(t) => t.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await refresh(); setRefreshing(false); }} tintColor={palette.emerald} />}
        ListEmptyComponent={<EmptyState title="No trades found" description="Adjust the filters or add a new trade." />}
        renderItem={({ item }) => {
          const net = item.netPnl ?? 0;
          return (
            <View className="mb-2 rounded-xl border border-border bg-card p-3">
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-bold uppercase tracking-wide text-foreground" onPress={() => router.push(`/trades/${item.id}`)}>{item.instrument}</Text>
                <Badge text={item.status} tone={item.status === 'closed' ? 'profit' : item.status === 'open' ? 'accent' : 'default'} />
              </View>
              <View className="mt-2 flex-row items-center justify-between">
                <View>
                  <Text className="text-[11px] text-muted">{formatDateTime(item.entryAt)}</Text>
                  <Text className="mt-0.5 text-[10px] uppercase tracking-wide text-muted">{item.side} · {item.lotSize} lots · {item.strategy ?? '—'}</Text>
                </View>
                <Text className={`text-sm font-bold tabular-nums ${net > 0 ? 'text-profit' : net < 0 ? 'text-loss' : 'text-muted'}`}>
                  {formatSignedMoney(net, account?.currency)}
                </Text>
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}
