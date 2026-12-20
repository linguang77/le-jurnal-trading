import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Activity, AlertCircle } from 'lucide-react-native';
import { Button, Card, LabeledInput, palette } from '@/src/components/ui';
import { useApp } from '@/src/lib/app-context';

export default function LoginScreen() {
  const { signIn, mode } = useApp();
  const router = useRouter();
  const [email, setEmail] = useState('demo@lejurnal.trading');
  const [password, setPassword] = useState('changeme');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError('');
    try {
      await signIn(email, password);
      router.replace('/dashboard');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView className="flex-1 bg-background px-5 pt-16">
      <View className="mb-9 items-center">
        <View className="h-14 w-14 items-center justify-center rounded-2xl border border-accent/30 bg-accent/10">
          <Activity size={30} color={palette.emerald} strokeWidth={2} />
        </View>
        <Text className="mt-5 text-center text-2xl font-bold uppercase tracking-[2px] text-foreground">
          LE JURNAL <Text className="text-accent">TRADING</Text>
        </Text>
        <View className="mt-4 h-px w-16 bg-accent/50" />
        <Text className="mt-4 text-center text-[11px] uppercase tracking-[2px] text-muted">
          Trade Smart. Track Everything. Improve Consistently.
        </Text>
      </View>
      <Card>
        {mode === 'demo' && (
          <View className="mb-5 rounded-lg border border-warning/30 bg-warning/10 p-3">
            <Text className="text-xs leading-5 text-warning">
              Demo mode — any valid email and a 4+ character password will sign you in locally.
            </Text>
          </View>
        )}
        <LabeledInput label="Email" value={email} onChangeText={setEmail} keyboardType="default" placeholder="you@example.com" />
        <LabeledInput label="Password" value={password} onChangeText={setPassword} placeholder="Password" />
        {error ? (
          <View className="mb-3 flex-row items-center gap-2"><AlertCircle size={14} color={palette.loss} /><Text className="flex-1 text-xs text-loss">{error}</Text></View>
        ) : null}
        <Button title="Sign in" onPress={submit} loading={busy} />
      </Card>
      <Text className="mt-8 text-center text-[10px] uppercase tracking-[2px] text-muted/70">Your trading journal, in your pocket</Text>
    </ScrollView>
  );
}
