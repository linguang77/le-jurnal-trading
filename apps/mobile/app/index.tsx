import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useRouter } from 'expo-router';
import { palette } from '@/src/components/ui';
import { useApp } from '@/src/lib/app-context';

export default function Index() {
  const { user, loading } = useApp();
  const router = useRouter();
  useEffect(() => {
    if (loading) return;
    router.replace(user ? '/dashboard' : '/login');
  }, [loading, user, router]);
  return <View className="flex-1 items-center justify-center bg-background"><ActivityIndicator color={palette.emerald} /></View>;
}
