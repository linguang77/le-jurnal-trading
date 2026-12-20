import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { palette } from '@/src/components/ui';
import { useApp } from '@/src/lib/app-context';
import {
  BarChart3,
  CalendarDays,
  CircleUserRound,
  LayoutDashboard,
  ListOrdered,
} from 'lucide-react-native';

const icon = (Icon: typeof LayoutDashboard, color: string) => <Icon size={20} color={color} strokeWidth={1.8} />;

export default function TabsLayout() {
  const { user, loading } = useApp();
  const router = useRouter();
  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);

  if (loading || !user) {
    return <View className="flex-1 items-center justify-center bg-background"><ActivityIndicator color={palette.emerald} /></View>;
  }

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: palette.surface },
        headerTintColor: palette.foreground,
        headerTitleStyle: { fontSize: 13, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
        headerShadowVisible: false,
        tabBarStyle: { backgroundColor: palette.surface, borderTopColor: palette.border },
        tabBarActiveTintColor: palette.emerald,
        tabBarInactiveTintColor: palette.muted,
        tabBarLabelStyle: { fontSize: 10, fontWeight: '600', letterSpacing: 0.5 },
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{ title: 'Dashboard', tabBarIcon: ({ color }) => icon(LayoutDashboard, color) }}
      />
      <Tabs.Screen
        name="trades"
        options={{ title: 'Trades', tabBarIcon: ({ color }) => icon(ListOrdered, color) }}
      />
      <Tabs.Screen
        name="calendar"
        options={{ title: 'Calendar', tabBarIcon: ({ color }) => icon(CalendarDays, color) }}
      />
      <Tabs.Screen
        name="analytics"
        options={{ title: 'Analytics', tabBarIcon: ({ color }) => icon(BarChart3, color) }}
      />
      <Tabs.Screen
        name="more"
        options={{ title: 'More', tabBarIcon: ({ color }) => icon(CircleUserRound, color) }}
      />
      {/* Detail and tool screens are hidden from the tab bar but remain navigable. */}
      <Tabs.Screen name="trades/[id]" options={{ href: null }} />
      <Tabs.Screen name="trades/new" options={{ href: null }} />
      <Tabs.Screen name="risk" options={{ href: null }} />
      <Tabs.Screen name="ai" options={{ href: null }} />
      <Tabs.Screen name="reports" options={{ href: null }} />
      <Tabs.Screen name="settings" options={{ href: null }} />
    </Tabs>
  );
}
