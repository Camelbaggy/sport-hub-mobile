import '../global.css';

import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import * as Linking from 'expo-linking';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  AuthProvider,
  FavoritesProvider,
  NotificationsProvider,
  PreferencesProvider,
  queryClient,
  queryPersister,
  useAuth,
} from '@/store';
import { COLORS } from '@/ui';

function AuthGuardAndDeepLinkHandler() {
  const { user, isGuestMode, isLoading, handleAuthCallbackUrl } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    const processUrl = (url: string | null) => {
      if (!url) return;
      if (url.includes('auth/callback')) {
        void handleAuthCallbackUrl(url);
      }
    };

    void Linking.getInitialURL().then(processUrl);

    const subscription = Linking.addEventListener('url', (event) => {
      processUrl(event.url);
    });

    return () => {
      subscription.remove();
    };
  }, [handleAuthCallbackUrl]);

  useEffect(() => {
    if (isLoading) {
      return;
    }

    const inAuthGroup = segments[0] === '(auth)';
    const isAuthenticated = Boolean(user || isGuestMode);

    if (!isAuthenticated && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (isAuthenticated && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [isLoading, user, isGuestMode, segments, router]);

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-950">
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: '#0B1120' },
        }}
      />
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{ persister: queryPersister }}
      >
        <AuthProvider>
          <PreferencesProvider>
            <FavoritesProvider>
              <NotificationsProvider>
                <AuthGuardAndDeepLinkHandler />
              </NotificationsProvider>
            </FavoritesProvider>
          </PreferencesProvider>
        </AuthProvider>
      </PersistQueryClientProvider>
    </SafeAreaProvider>
  );
}
