import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Bot } from 'lucide-react-native';
import type { AiReportPayload } from '@tradelog/shared-types';
import { formatMoney } from '@tradelog/ui';
import { Button, Card, SectionTitle, palette } from '@/src/components/ui';
import { getMobileSupabase, useApp } from '@/src/lib/app-context';

export default function AiScreen() {
  const { mode } = useApp();
  const [period, setPeriod] = useState<AiReportPayload['period']>('monthly');
  const [report, setReport] = useState<AiReportPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function analyze() {
    setLoading(true);
    setError('');
    try {
      const supabase = getMobileSupabase();
      const token = mode === 'supabase' ? (await supabase?.auth.getSession())?.data.session?.access_token : undefined;
      const base = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:3000';
      const response = await fetch(`${base}/api/ai/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ period }),
      });
      const data = (await response.json()) as AiReportPayload & { error?: string };
      if (!response.ok) throw new Error(data.error ?? 'Analysis failed');
      setReport(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Network error — is the web server running?');
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView className="flex-1 bg-background px-4 py-4">
      <SectionTitle title="AI trading analyst" subtitle="Evidence-based review of your real recorded trades" />
      <Card className="mb-4">
        <View className="mb-4 flex-row flex-wrap">
          {(['weekly', 'monthly', 'quarterly', 'yearly'] as const).map((p) => (
            <View key={p} className={`mb-1 mr-1 rounded-lg border px-3 py-1.5 ${period === p ? 'border-accent bg-accent/10' : 'border-border bg-surface'}`}>
              <Text className={`text-[10px] font-bold uppercase tracking-wider ${period === p ? 'text-accent' : 'text-muted'}`} onPress={() => setPeriod(p)}>{p}</Text>
            </View>
          ))}
        </View>
        <Button title={loading ? 'Analyzing…' : 'Generate report'} onPress={analyze} loading={loading} />
        {error ? <Text className="mt-2 text-xs text-loss">{error}</Text> : null}
      </Card>

      {!report ? (
        <Card className="items-center py-10">
          <Bot size={30} color={palette.emerald} />
          <Text className="mt-3 text-xs font-bold uppercase tracking-wider text-foreground">No report yet</Text>
          <Text className="mt-1 text-center text-xs text-muted">The server analyses only your own records and sends no trade content to external AI unless configured.</Text>
        </Card>
      ) : (
        <>
          <Card className="mb-4"><Text className="text-xs font-bold uppercase tracking-wider text-foreground">Summary</Text><Text className="mt-3 text-xs leading-5 text-muted">{report.summary}</Text></Card>
          <Card className="mb-4">
            <Text className="mb-3 text-xs font-bold uppercase tracking-wider text-foreground">Detected mistakes</Text>
            {report.mistakes.length === 0 ? <Text className="text-xs text-muted">None detected.</Text> : report.mistakes.map((m, i) => (
              <View key={i} className="mb-2 rounded-lg border border-loss/30 bg-loss/5 p-2">
                <Text className="text-xs font-bold uppercase tracking-wide text-loss">{m.type}</Text>
                <Text className="mt-1 text-[11px] text-muted">Evidence: {m.evidence}</Text>
              </View>
            ))}
          </Card>
          <Card>
            <Text className="mb-3 text-xs font-bold uppercase tracking-wider text-foreground">Confidence notes</Text>
            {report.confidence_notes.map((c, i) => <Text key={i} className="mb-1 text-[11px] text-muted">• {c}</Text>)}
            <Text className="mt-2 text-[10px] text-muted/70">Sample: {report.sample_size} closed trades · Net: {formatMoney(Number(report.performance.net_profit ?? 0))}</Text>
          </Card>
        </>
      )}
      <View className="h-6" />
    </ScrollView>
  );
}
