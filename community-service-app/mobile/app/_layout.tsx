import '../global.css';
import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { useAuthStore } from '../stores/auth';
import { QueryClientProvider } from '@tanstack/react-query';
import { View, ActivityIndicator, SafeAreaView, Platform } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { cssInterop } from 'nativewind';
import { queryClient } from '../services/api/queryClient';

cssInterop(SafeAreaView, { className: 'style' });

function AppShell({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: '#c0dbf7',
        paddingTop: Platform.OS === 'android' ? insets.top : 0,
      }}
    >
      {children}
    </View>
  );
}

export default function RootLayout() {
  const isLoading = useAuthStore((s) => s.isLoading);
  const hydrateSession = useAuthStore((s) => s.hydrateSession);

  useEffect(() => {
    void hydrateSession();
  }, [hydrateSession]);

  if (isLoading) {
    return (
      <SafeAreaProvider>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#c0dbf7' }}>
          <ActivityIndicator size="large" color="#182B3A" />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AppShell>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#c0dbf7' } }}>
            <Stack.Screen name="(auth)" options={{ headerShown: false }} />
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="(resident)" options={{ headerShown: false }} />
            <Stack.Screen name="(vendor)" options={{ headerShown: false }} />
          </Stack>
        </AppShell>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
