import '../global.css';

import React, { useEffect } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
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
  useFavorites,
  usePreferences,
} from '@/store';
import { COLORS } from '@/ui';
import {
  fetchLiveFeed,
  refreshAllAndroidWidgets,
  registerAndroidWidgetHandler,
  saveWidgetDisplayPreferences,
  setupLiveNotificationBackgroundHandler,
  syncIosWidgetSnapshot,
} from '@/widgets';

if (Platform.OS === 'android') {
  try {
    registerAndroidWidgetHandler();
  } catch {
    // Ignore registration failures in environments without Android widget bridge.
  }
}

function resolveDeepLinkRoute(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.startsWith('sporthub://')) {
    const rawPath = trimmed.slice('sporthub://'.length).replace(/^\/+/, '');
    return rawPath ? `/${rawPath}` : '/(tabs)';
  }
  if (trimmed.startsWith('/')) {
    return trimmed;
  }
  return null;
}

function WidgetsSyncManager() {
  const router = useRouter();
  const { spoilerFree, spoilerFreeSports, enabledPortals } = usePreferences();
  const { favorites } = useFavorites();

  useEffect(() => {
    const unsubscribe = setupLiveNotificationBackgroundHandler((url) => {
      const route = resolveDeepLinkRoute(url);
      if (route) {
        try {
          router.push(route as never);
          return;
        } catch {
          // Fall back to Linking.openURL when router navigation fails.
        }
      }
      void Linking.openURL(url).catch(() => {});
    });

    return unsubscribe;
  }, [router]);

  useEffect(() => {
    let cancelled = false;
    const prefs = {
      spoilerFree,
      spoilerFreeSports,
      enabledPortals,
    };

    try {
      saveWidgetDisplayPreferences(prefs);
    } catch {
      // Fail-soft: never block UI on storage errors.
    }

    void (async () => {
      try {
        const payload = await fetchLiveFeed({ favorites, prefs });
        if (cancelled) {
          return;
        }
        await Promise.allSettled([
          refreshAllAndroidWidgets(payload),
          syncIosWidgetSnapshot(payload),
        ]);
      } catch {
        // Fail-soft background refresh: never block UI or throw.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [spoilerFree, spoilerFreeSports, enabledPortals, favorites]);

  return null;
}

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
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: COLORS.bg,
        }}
      >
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
          contentStyle: { backgroundColor: COLORS.bg },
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
                <WidgetsSyncManager />
                <AuthGuardAndDeepLinkHandler />
              </NotificationsProvider>
            </FavoritesProvider>
          </PreferencesProvider>
        </AuthProvider>
      </PersistQueryClientProvider>
    </SafeAreaProvider>
  );
}
