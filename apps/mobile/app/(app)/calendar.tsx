import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { buildCalendar } from '@tradelog/analytics';
import { formatMoney } from '@tradelog/ui';
import { Badge, Card, EmptyState, SectionTitle, palette } from '@/src/components/ui';
import { useApp } from '@/src/lib/app-context';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

export default function CalendarScreen() {
  const { trades } = useApp();
  const [cursor, setCursor] = useState(() => { const n = new Date(); return { year: n.getUTCFullYear(), month: n.getUTCMonth() + 1 }; });
  const days = useMemo(() => buildCalendar(trades, cursor.year, cursor.month), [trades, cursor]);
  const [selected, setSelected] = useState<string | null>(null);
  const selectedDay = days.find((d) => d.date === selected);
  const selectedTrades = trades.filter((t) => t.status === 'closed' && (t.exitAt ?? t.entryAt).slice(0, 10) === selected);
  const offset = (new Date(Date.UTC(cursor.year, cursor.month - 1, 1)).getUTCDay() + 6) % 7;

  function shift(delta: number) {
    const d = new Date(Date.UTC(cursor.year, cursor.month - 1 + delta, 1));
    setCursor({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 });
    setSelected(null);
  }

  return (
    <ScrollView className="flex-1 bg-background px-4 py-5">
      <SectionTitle title="Trading calendar" subtitle="Daily realized P&L — emerald profit, red loss, gray no activity" />
      <Card className="mb-4">
        <View className="mb-4 flex-row items-center justify-between">
          <Text className="text-xl font-bold text-accent" onPress={() => shift(-1)}>‹</Text>
          <Text className="text-xs font-bold uppercase tracking-wider text-foreground">
            {new Date(Date.UTC(cursor.year, cursor.month - 1, 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })}
          </Text>
          <Text className="text-xl font-bold text-accent" onPress={() => shift(1)}>›</Text>
        </View>
        <View className="mb-2 flex-row">
          {WEEKDAYS.map((d) => <View key={d} className="flex-1 items-center"><Text className="text-[10px] font-semibold uppercase tracking-wide text-muted">{d}</Text></View>)}
        </View>
        <View className="flex-row flex-wrap">
          {Array.from({ length: offset }).map((_, i) => <View key={`e${i}`} className="w-[14.28%]" />)}
          {days.map((d) => {
            const bg = d.netResult === 'profit' ? 'border-profit/40 bg-profit/10' : d.netResult === 'loss' ? 'border-loss/40 bg-loss/10' : d.netResult === 'flat' ? 'border-border bg-surface' : 'border-border/50 bg-secondary/40';
            const dot = d.netResult === 'profit' ? palette.profit : d.netResult === 'loss' ? palette.loss : d.netResult === 'flat' ? palette.muted : palette.border;
            return (
              <View key={d.date} className="w-[14.28%] p-0.5">
                <View className={`h-12 items-center justify-center rounded-lg border ${bg} ${selected === d.date ? 'border-accent' : ''}`}>
                  <Text className="text-xs font-medium text-foreground" onPress={() => setSelected(d.date)}>{Number(d.date.slice(-2))}</Text>
                  <View className="mt-1 h-1 w-1 rounded-full" style={{ backgroundColor: dot }} />
                </View>
              </View>
            );
          })}
        </View>
      </Card>

      <Card>
        <View className="mb-2 flex-row items-center justify-between">
          <Text className="text-xs font-bold uppercase tracking-wider text-foreground">{selected ?? 'Select a date'}</Text>
          {selectedDay && <Badge text={`${selectedDay.trades} trades`} tone="accent" />}
        </View>
        {selectedDay && <Text className={`mb-3 text-sm font-bold tabular-nums ${selectedDay.pnl >= 0 ? 'text-profit' : 'text-loss'}`}>{formatMoney(selectedDay.pnl)} net</Text>}
        {selectedTrades.length === 0 ? (
          <EmptyState title="No trades on this date" />
        ) : (
          selectedTrades.map((t) => (
            <View key={t.id} className="flex-row justify-between border-b border-border py-2">
              <Text className="text-xs text-foreground">{t.instrument} · {t.side.toUpperCase()}</Text>
              <Text className={`text-xs font-bold tabular-nums ${(t.netPnl ?? 0) >= 0 ? 'text-profit' : 'text-loss'}`}>{formatMoney(t.netPnl ?? 0)}</Text>
            </View>
          ))
        )}
      </Card>
      <View className="h-6" />
    </ScrollView>
  );
}
