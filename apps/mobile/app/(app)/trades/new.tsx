import { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import type { TradeInput } from '@tradelog/shared-types';
import { calculatePositionSize, resolveQuoteToAccountRate, resolveSpec } from '@tradelog/trading-engine';
import { tradeFormSchema, type TradeFormValues } from '@tradelog/validation';
import { formatMoney } from '@tradelog/ui';
import { Button, Card, LabeledInput, SectionTitle } from '@/src/components/ui';
import { getMobileSupabase, useApp } from '@/src/lib/app-context';

const today = new Date().toISOString().slice(0, 10);

function defaultValues(): TradeFormValues {
  return {
    instrument: 'EURUSD', marketCategory: 'forex', side: 'buy', status: 'closed',
    timeframe: 'H1', session: 'london', entryDate: today, entryTime: '09:00',
    exitDate: today, exitTime: '10:00', entryPrice: 1.085, stopLoss: 1.08,
    takeProfit: 1.095, exitPrice: 1.09, lotSize: 0.1, quantity: null, contractSize: null,
    initialRisk: null, riskPercent: null, commission: 0, swap: 0, fundingFee: 0,
    strategy: 'Price Action', setup: '', entryReason: '', exitReason: '',
    marketCondition: 'trending_up', emotionalCondition: 'calm', mistakes: [],
    lessonsLearned: '', notes: '', tags: [], preTradeScreenshotUrl: '',
    postTradeScreenshotUrl: '',
  };
}

function iso(date: string, time: string): string {
  return new Date(`${date}T${time || '00:00'}:00`).toISOString();
}

export default function NewTradeScreen() {
  const params = useLocalSearchParams<{ edit?: string }>();
  const router = useRouter();
  const { trades, account, saveTrade, saveDraft, loadDraft, user, mode } = useApp();
  const existing = params.edit ? trades.find((t) => t.id === params.edit) : undefined;
  const [form, setForm] = useState<TradeFormValues>(defaultValues());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preShot, setPreShot] = useState<string | null>(null);
  const [postShot, setPostShot] = useState<string | null>(null);
  const hydrated = useRef(false);

  useEffect(() => {
    if (!hydrated.current || existing) return;
    const timer = setTimeout(() => { void saveDraft(form); }, 600);
    return () => clearTimeout(timer);
  }, [form, existing, saveDraft]);

  useEffect(() => {
    (async () => {
      if (existing) {
        setForm({
          ...defaultValues(),
          id: existing.id,
          instrument: existing.instrument,
          marketCategory: existing.marketCategory,
          side: existing.side,
          status: existing.status,
          timeframe: existing.timeframe ?? '',
          session: existing.session ?? '',
          entryDate: existing.entryAt.slice(0, 10),
          entryTime: existing.entryAt.slice(11, 16),
          exitDate: existing.exitAt?.slice(0, 10) ?? '',
          exitTime: existing.exitAt?.slice(11, 16) ?? '',
          entryPrice: existing.entryPrice,
          stopLoss: existing.stopLoss,
          takeProfit: existing.takeProfit,
          exitPrice: existing.exitPrice,
          lotSize: existing.lotSize,
          quantity: existing.quantity,
          contractSize: existing.contractSize,
          initialRisk: existing.initialRisk,
          riskPercent: existing.riskPercent,
          commission: existing.commission,
          swap: existing.swap,
          fundingFee: existing.fundingFee,
          strategy: existing.strategy ?? '',
          setup: existing.setup ?? '',
          entryReason: existing.entryReason ?? '',
          exitReason: existing.exitReason ?? '',
          marketCondition: existing.marketCondition,
          emotionalCondition: existing.emotionalCondition,
          mistakes: existing.mistakes,
          lessonsLearned: existing.lessonsLearned ?? '',
          notes: existing.notes ?? '',
          tags: existing.tags,
          preTradeScreenshotUrl: existing.preTradeScreenshotUrl,
          postTradeScreenshotUrl: existing.postTradeScreenshotUrl,
        });
        setPreShot(existing.preTradeScreenshotUrl ?? null);
        setPostShot(existing.postTradeScreenshotUrl ?? null);
        return;
      }
      const draft = (await loadDraft()) as TradeFormValues | null;
      if (draft?.instrument) setForm(draft);
      hydrated.current = true;
    })();
  }, [existing]);

  const set = <K extends keyof TradeFormValues>(key: K, value: TradeFormValues[K]) => setForm((f) => ({ ...f, [key]: value }));

  const spec = resolveSpec(form.instrument || 'EURUSD');
  const preview = calculatePositionSize({
    accountBalance: account?.balance ?? 10000,
    riskAmount: Math.abs(Number(form.entryPrice) - Number(form.stopLoss)) * Number(form.lotSize) * spec.contractSize,
    entryPrice: Number(form.entryPrice),
    stopLoss: Number(form.stopLoss),
    contractSize: spec.contractSize,
    conversionRate: resolveQuoteToAccountRate(spec, account?.currency ?? 'USD', null, Number(form.entryPrice)).rate,
  });

  async function pick(kind: 'pre' | 'post') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { Alert.alert('Permission required', 'Allow photo library access to attach screenshots.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.7 });
    if (!result.canceled && result.assets?.[0]) {
      if (kind === 'pre') setPreShot(result.assets[0].uri);
      else setPostShot(result.assets[0].uri);
    }
  }

  async function upload(uri: string | null, kind: 'pre' | 'post', tradeId: string): Promise<string | null> {
    if (!uri) return null;
    const supabase = getMobileSupabase();
    if (!supabase || mode === 'demo' || !user) return uri; // local file URI in demo mode
    const path = `${user.id}/${tradeId}/${kind}.jpg`;
    const blob = await (await fetch(uri)).blob();
    const { error: uploadError } = await supabase.storage.from('trade-screenshots').upload(path, blob, { contentType: 'image/jpeg', upsert: true });
    if (uploadError) throw uploadError;
    const { data, error: urlError } = await supabase.storage.from('trade-screenshots').createSignedUrl(path, 60 * 60 * 24 * 365);
    if (urlError) throw urlError;
    return data.signedUrl;
  }

  async function submit() {
    setBusy(true);
    setError('');
    try {
      // Demo record IDs are not UUIDs, so validate form fields without `id`.
      const { id: formId, ...fields } = form;
      const parsed = tradeFormSchema.safeParse(fields);
      if (!parsed.success) {
        const first = parsed.error.issues[0];
        throw new Error(first ? `${first.path.join('.')}: ${first.message}` : 'Invalid form values');
      }
      const v = parsed.data;
      const input: TradeInput = {
        ...(formId ? { id: formId } : {}),
        accountId: account?.id ?? 'demo-account',
        instrument: v.instrument.toUpperCase(), marketCategory: v.marketCategory, side: v.side,
        timeframe: v.timeframe ?? null, session: v.session ?? null,
        entryAt: iso(v.entryDate, v.entryTime),
        exitAt: v.exitDate ? iso(v.exitDate, v.exitTime ?? '00:00') : null,
        entryPrice: Number(v.entryPrice),
        stopLoss: v.stopLoss == null ? null : Number(v.stopLoss),
        takeProfit: v.takeProfit == null ? null : Number(v.takeProfit),
        exitPrice: v.exitPrice == null ? null : Number(v.exitPrice),
        lotSize: Number(v.lotSize),
        quantity: v.quantity == null ? null : Number(v.quantity),
        contractSize: v.contractSize == null ? null : Number(v.contractSize),
        initialRisk: null, riskPercent: v.riskPercent == null ? null : Number(v.riskPercent),
        commission: Number(v.commission) || 0, swap: Number(v.swap) || 0, fundingFee: Number(v.fundingFee) || 0,
        strategy: v.strategy ?? null, setup: v.setup ?? null,
        entryReason: v.entryReason ?? null, exitReason: v.exitReason ?? null,
        marketCondition: v.marketCondition ?? null, emotionalCondition: v.emotionalCondition ?? null,
        mistakes: v.mistakes ?? [], lessonsLearned: v.lessonsLearned ?? null, notes: v.notes ?? null,
        tags: v.tags ?? [], preTradeScreenshotUrl: preShot, postTradeScreenshotUrl: postShot,
        status: v.status,
      };
      const saved = await saveTrade(input);
      if (preShot || postShot) {
        const preUrl = await upload(preShot, 'pre', saved.id);
        const postUrl = await upload(postShot, 'post', saved.id);
        await saveTrade({ ...input, id: saved.id, preTradeScreenshotUrl: preUrl, postTradeScreenshotUrl: postUrl });
      }
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save trade');
      Alert.alert('Could not save trade', error || 'Please check your inputs.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView className="flex-1 bg-background px-4 py-5">
      <SectionTitle title={existing ? 'Edit trade' : 'Add trade'} subtitle="Financial results are recalculated by the shared engine." />
      <Card className="mb-3">
        <LabeledInput label="Instrument" value={form.instrument} onChangeText={(v) => set('instrument', v.toUpperCase())} placeholder="EURUSD" />
        <View className="mb-3 flex-row gap-2">
          {(['buy', 'sell'] as const).map((side) => (
            <View key={side} className={`flex-1 rounded-lg border py-2.5 items-center ${form.side === side ? 'border-accent bg-accent/10' : 'border-border bg-surface'}`}>
              <Text className={`text-[10px] font-bold uppercase tracking-wider ${form.side === side ? 'text-accent' : 'text-muted'}`} onPress={() => set('side', side)}>{side}</Text>
            </View>
          ))}
          {(['closed', 'open'] as const).map((status) => (
            <View key={status} className={`flex-1 rounded-lg border py-2.5 items-center ${form.status === status ? 'border-accent bg-accent/10' : 'border-border bg-surface'}`}>
              <Text className={`text-[10px] font-bold uppercase tracking-wider ${form.status === status ? 'text-accent' : 'text-muted'}`} onPress={() => set('status', status)}>{status}</Text>
            </View>
          ))}
        </View>
        <LabeledInput label="Entry date (YYYY-MM-DD)" value={form.entryDate} onChangeText={(v) => set('entryDate', v)} />
        <LabeledInput label="Entry time (HH:mm)" value={form.entryTime} onChangeText={(v) => set('entryTime', v)} />
        {form.status === 'closed' && (
          <>
            <LabeledInput label="Exit date" value={form.exitDate ?? ''} onChangeText={(v) => set('exitDate', v)} />
            <LabeledInput label="Exit time" value={form.exitTime ?? ''} onChangeText={(v) => set('exitTime', v)} />
          </>
        )}
      </Card>

      <Card className="mb-3">
        <LabeledInput label="Entry price" value={String(form.entryPrice)} onChangeText={(v) => set('entryPrice', v as never)} keyboardType="decimal-pad" />
        <LabeledInput label="Stop loss" value={form.stopLoss == null ? '' : String(form.stopLoss)} onChangeText={(v) => set('stopLoss', v as never)} keyboardType="decimal-pad" />
        <LabeledInput label="Take profit" value={form.takeProfit == null ? '' : String(form.takeProfit)} onChangeText={(v) => set('takeProfit', v as never)} keyboardType="decimal-pad" />
        <LabeledInput label="Exit price" value={form.exitPrice == null ? '' : String(form.exitPrice)} onChangeText={(v) => set('exitPrice', v as never)} keyboardType="decimal-pad" />
        <LabeledInput label="Lot size" value={String(form.lotSize)} onChangeText={(v) => set('lotSize', v as never)} keyboardType="decimal-pad" />
        <LabeledInput label="Commission" value={String(form.commission)} onChangeText={(v) => set('commission', v as never)} keyboardType="decimal-pad" />
        <LabeledInput label="Swap" value={String(form.swap)} onChangeText={(v) => set('swap', v as never)} keyboardType="decimal-pad" />
        <LabeledInput label="Funding fee" value={String(form.fundingFee)} onChangeText={(v) => set('fundingFee', v as never)} keyboardType="decimal-pad" />
        <Text className="mb-3 text-[10px] uppercase tracking-wide text-muted">
          Estimated risk at this size: <Text className="font-bold text-foreground">{formatMoney(preview.actualRisk, account?.currency)}</Text> · contract {spec.contractSize}
        </Text>
      </Card>

      <Card className="mb-3">
        <LabeledInput label="Strategy" value={form.strategy ?? ''} onChangeText={(v) => set('strategy', v)} placeholder="Breakout" />
        <LabeledInput label="Setup" value={form.setup ?? ''} onChangeText={(v) => set('setup', v)} />
        <LabeledInput label="Emotional condition" value={form.emotionalCondition ?? ''} onChangeText={(v) => set('emotionalCondition', v as never)} placeholder="calm, focused, frustrated…" />
        <LabeledInput label="Mistakes (comma separated)" value={(form.mistakes ?? []).join(', ')} onChangeText={(v) => set('mistakes', v.split(',').map((s) => s.trim()).filter(Boolean))} />
        <LabeledInput label="Entry reason" value={form.entryReason ?? ''} onChangeText={(v) => set('entryReason', v)} />
        <LabeledInput label="Exit reason" value={form.exitReason ?? ''} onChangeText={(v) => set('exitReason', v)} />
        <LabeledInput label="Lessons learned" value={form.lessonsLearned ?? ''} onChangeText={(v) => set('lessonsLearned', v)} />
        <LabeledInput label="Notes" value={form.notes ?? ''} onChangeText={(v) => set('notes', v)} />
      </Card>

      <Card className="mb-3">
        <Text className="mb-3 text-xs font-bold uppercase tracking-wider text-foreground">Screenshots</Text>
        <View className="flex-row gap-2">
          <Button title={preShot ? 'Pre: change' : 'Pre-trade image'} variant="outline" onPress={() => pick('pre')} className="flex-1" />
          <Button title={postShot ? 'Post: change' : 'Post-trade image'} variant="outline" onPress={() => pick('post')} className="flex-1" />
        </View>
      </Card>

      {error ? <Text className="mb-2 text-xs text-loss">{error}</Text> : null}
      <Button title={busy ? 'Saving…' : existing ? 'Save changes' : 'Create trade'} onPress={submit} loading={busy} />
      <Text className="mt-4 text-center text-[10px] uppercase tracking-wide text-muted">Form drafts are saved locally on this device.</Text>
      <View className="h-8" />
    </ScrollView>
  );
}
