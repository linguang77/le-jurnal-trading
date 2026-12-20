import { ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Bot, FileBarChart, Settings, ShieldAlert } from 'lucide-react-native';
import { Card, SectionTitle, palette } from '@/src/components/ui';

const LINKS = [
  { label: 'Risk management', description: 'Position sizing, limits and exposure', route: '/risk', Icon: ShieldAlert },
  { label: 'AI analyst', description: 'Evidence-based performance review', route: '/ai', Icon: Bot },
  { label: 'Reports', description: 'Statistics and web exports', route: '/reports', Icon: FileBarChart },
  { label: 'Settings', description: 'Environment, account and integrations', route: '/settings', Icon: Settings },
] as const;

export default function MoreScreen() {
  const router = useRouter();
  return (
    <ScrollView className="flex-1 bg-background px-4 py-5">
      <SectionTitle title="More tools" subtitle="Everything else in one place" />
      {LINKS.map(({ label, description, route, Icon }) => (
        <Card key={route} className="mb-3">
          <View className="flex-row items-center gap-3">
            <Icon size={22} color={palette.emerald} strokeWidth={1.8} />
            <View className="flex-1">
              <Text className="text-xs font-bold uppercase tracking-wider text-foreground" onPress={() => router.push(route)}>{label}</Text>
              <Text className="mt-1 text-[11px] text-muted">{description}</Text>
            </View>
            <Text className="text-lg text-accent" onPress={() => router.push(route)}>›</Text>
          </View>
        </Card>
      ))}
      <View className="mt-6 items-center">
        <Text className="text-[10px] font-bold uppercase tracking-[2px] text-accent">LE JURNAL TRADING</Text>
        <Text className="mt-1 text-center text-[10px] uppercase tracking-wide text-muted">Trade Smart. Track Everything. Improve Consistently.</Text>
      </View>
      <View className="h-6" />
    </ScrollView>
  );
}
