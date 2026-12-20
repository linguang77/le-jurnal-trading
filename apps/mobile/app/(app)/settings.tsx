import { ScrollView, Text, View } from 'react-native';
import { Badge, Button, Card, SectionTitle } from '@/src/components/ui';
import { useApp } from '@/src/lib/app-context';

const INTEGRATIONS = ['MT4', 'MT5', 'TradingView'] as const;

export default function SettingsScreen() {
  const { user, account, rules, mode, resetDemo, signOut } = useApp();
  return (
    <ScrollView className="flex-1 bg-background px-4 py-5">
      <SectionTitle title="Settings" subtitle="Environment, account and platform preferences" />
      <Card className="mb-4">
        {[
          ['Data mode', mode.toUpperCase()],
          ['Email', user?.email ?? '—'],
          ['Account', account?.name ?? '—'],
          ['Broker', account?.broker || '—'],
          ['Base currency', account?.currency ?? '—'],
          ['Demo data', account?.isDemo ? 'Yes' : 'No'],
          ['Max risk per trade', `${rules.maxRiskPerTradePercent}%`],
          ['Daily loss limit', `${rules.maxDailyLossPercent}%`],
        ].map(([label, value]) => (
          <View key={label} className="flex-row justify-between border-b border-border py-2.5">
            <Text className="text-[11px] uppercase tracking-wide text-muted">{label}</Text>
            <Text className="max-w-[60%] text-right text-xs font-semibold text-foreground">{value}</Text>
          </View>
        ))}
      </Card>

      <SectionTitle title="Integrations" subtitle="Broker and charting connection status" />
      <Card className="mb-3">
        {INTEGRATIONS.map((name) => (
          <View key={name} className="flex-row items-center justify-between border-b border-border py-3">
            <Text className="text-xs font-bold uppercase tracking-wider text-foreground">{name}</Text>
            <Badge text="Not configured" tone="default" />
          </View>
        ))}
        <Text className="mt-3 text-[10px] leading-4 text-muted">
          Status is display-only. No live broker connection is opened by the mobile app.
        </Text>
      </Card>

      {mode === 'demo' && (
        <Button title="Reset demo data" variant="outline" className="mb-3" onPress={resetDemo} />
      )}
      <Button title="Sign out" variant="danger" onPress={signOut} />
      <View className="mt-8 items-center">
        <Text className="text-center text-[11px] font-bold uppercase tracking-[2px] text-accent">LE JURNAL TRADING</Text>
        <Text className="mt-1 text-center text-[10px] uppercase tracking-wide text-muted">Trade Smart. Track Everything. Improve Consistently.</Text>
        <Text className="mt-3 text-center text-[10px] text-muted/70">shared engine v1.0 · no secrets stored on device</Text>
      </View>
      <View className="h-6" />
    </ScrollView>
  );
}
