import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { AlertTriangle } from 'lucide-react-native';
import { DEFAULT_INSTRUMENTS, calculatePositionSize, computeRiskReward, resolveQuoteToAccountRate, resolveSpec } from '@tradelog/trading-engine';
import { computeRiskSnapshot } from '@tradelog/analytics';
import { formatMoney, formatPercent } from '@tradelog/ui';
import { Card, LabeledInput, SectionTitle, StatCard, palette } from '@/src/components/ui';
import { useApp } from '@/src/lib/app-context';

export default function RiskScreen() {
  const { trades, account, rules } = useApp();
  const [symbol, setSymbol] = useState('EURUSD');
  const [balance, setBalance] = useState(String(account?.balance ?? 10000));
  const [riskPct, setRiskPct] = useState('1');
  const [entry, setEntry] = useState('1.085');
  const [stop, setStop] = useState('1.080');
  const [target, setTarget] = useState('1.095');
  const spec = useMemo(() => resolveSpec(symbol), [symbol]);
  const size = calculatePositionSize({
    accountBalance: Number(balance) || 0, riskPercent: Number(riskPct) || 0,
    entryPrice: Number(entry) || 0, stopLoss: Number(stop) || 0, takeProfit: Number(target) || null,
    contractSize: spec.contractSize, lotStep: spec.category === 'crypto' ? 0.001 : 0.01,
    lotPrecision: spec.category === 'crypto' ? 3 : 2,
    conversionRate: resolveQuoteToAccountRate(spec, account?.currency ?? 'USD', null, Number(entry)).rate,
  });
  const rr = computeRiskReward({ entryPrice: Number(entry), stopLoss: Number(stop), takeProfit: Number(target) });
  const snapshot = account ? computeRiskSnapshot({ trades, account, rules }) : null;

  return (
    <ScrollView className="flex-1 bg-background px-4 py-5">
      <SectionTitle title="Risk management" subtitle="Calculators and monitors only — no trades are executed" />
      {snapshot?.warnings.length ? (
        <Card className="mb-4 border-warning/40 bg-warning/5">
          <View className="flex-row items-start gap-2">
            <AlertTriangle size={16} color={palette.amber} />
            <View className="flex-1">
              {snapshot.warnings.map((w) => <Text key={w} className="mb-1 text-xs leading-5 text-warning">• {w}</Text>)}
            </View>
          </View>
        </Card>
      ) : null}
      <View className="mb-5 flex-row flex-wrap justify-between gap-2">
        <StatCard label="Open exposure" value={formatMoney(snapshot?.openRiskExposure ?? 0, account?.currency)} tone={(snapshot?.openRiskPercent ?? 0) > rules.maxTotalOpenRiskPercent ? 'loss' : 'default'} />
        <StatCard label="Open risk %" value={formatPercent(snapshot?.openRiskPercent ?? 0)} />
        <StatCard label="Daily P&L" value={formatMoney(snapshot?.dailyPnl ?? 0, account?.currency)} tone={(snapshot?.dailyPnl ?? 0) >= 0 ? 'profit' : 'loss'} />
        <StatCard label="Current DD" value={formatMoney(snapshot?.currentDrawdown ?? 0, account?.currency)} tone="loss" />
      </View>

      <Card className="mb-4">
        <Text className="mb-4 text-xs font-bold uppercase tracking-wider text-foreground">Position size calculator</Text>
        <LabeledInput label={`Account balance (${account?.currency ?? 'USD'})`} value={balance} onChangeText={setBalance} keyboardType="decimal-pad" />
        <LabeledInput label="Risk per trade %" value={riskPct} onChangeText={setRiskPct} keyboardType="decimal-pad" />
        <View className="mb-4 flex-row flex-wrap">
          {DEFAULT_INSTRUMENTS.slice(0, 6).map((i) => (
            <View key={i.symbol} className={`mb-1 mr-1 rounded-lg border px-2 py-1 ${symbol === i.symbol ? 'border-accent bg-accent/10' : 'border-border bg-surface'}`}>
              <Text className={`text-[10px] font-bold uppercase tracking-wide ${symbol === i.symbol ? 'text-accent' : 'text-muted'}`} onPress={() => setSymbol(i.symbol)}>{i.symbol}</Text>
            </View>
          ))}
        </View>
        <LabeledInput label="Entry price" value={entry} onChangeText={setEntry} keyboardType="decimal-pad" />
        <LabeledInput label="Stop loss" value={stop} onChangeText={setStop} keyboardType="decimal-pad" />
        <LabeledInput label="Take profit" value={target} onChangeText={setTarget} keyboardType="decimal-pad" />
        <View className="rounded-lg border border-border bg-surface p-3">
          <Text className="mb-1.5 text-xs text-muted">Risk amount <Text className="font-bold text-foreground">{formatMoney(size.riskAmount, account?.currency)}</Text></Text>
          <Text className="mb-1.5 text-xs text-muted">Position size <Text className="font-bold text-foreground">{size.lotSize} lots ({size.units.toFixed(0)} units)</Text></Text>
          <Text className="mb-1.5 text-xs text-muted">Actual risk <Text className="font-bold text-foreground">{formatMoney(size.actualRisk, account?.currency)}</Text></Text>
          <Text className="mb-1.5 text-xs text-muted">Pip value / lot <Text className="font-bold text-foreground">{formatMoney(size.pipValue, account?.currency)}</Text></Text>
          <Text className="text-xs text-muted">Planned R:R <Text className="font-bold text-accent">{rr.toFixed(2)} : 1</Text></Text>
        </View>
        <Text className="mt-3 text-[10px] uppercase tracking-wide text-muted">Template contract size {spec.contractSize} · Verify with your broker.</Text>
      </Card>
      <View className="h-6" />
    </ScrollView>
  );
}
