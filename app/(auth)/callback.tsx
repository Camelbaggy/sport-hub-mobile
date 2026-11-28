import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { AlertCircle } from 'lucide-react-native';

import { useAuth } from '@/store';
import { Card, COLORS, RADIUS } from '@/ui';

export default function AuthCallbackScreen() {
  const { user, handleAuthCallbackUrl } = useAuth();
  const router = useRouter();
  const url = Linking.useURL();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      router.replace('/(tabs)');
    }
  }, [user, router]);

  useEffect(() => {
    let isActive = true;
    let fallbackTimer: ReturnType<typeof setTimeout> | undefined;

    const processCallback = async () => {
      const targetUrl = url ?? (await Linking.getInitialURL());
      if (!targetUrl || !targetUrl.includes('auth/callback')) {
        fallbackTimer = setTimeout(() => {
          if (isActive) {
            setErrorMsg('Aucun lien de connexion valide détecté.');
          }
        }, 4000);
        return;
      }

      const { error } = await handleAuthCallbackUrl(targetUrl);
      if (!isActive) return;

      if (error) {
        setErrorMsg(error);
      } else {
        router.replace('/(tabs)');
      }
    };

    void processCallback();

    return () => {
      isActive = false;
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
      }
    };
  }, [url, handleAuthCallbackUrl, router]);

  return (
    <SafeAreaView
      style={{
        flex: 1,
        backgroundColor: COLORS.bg,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 24,
      }}
    >
      {errorMsg ? (
        <Card style={{ width: '100%', maxWidth: 360, alignItems: 'center', padding: 20 }}>
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              backgroundColor: COLORS.lossSoft,
              borderWidth: 1,
              borderColor: COLORS.liveBorder,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 14,
            }}
          >
            <AlertCircle size={22} color={COLORS.lossText} />
          </View>
          <Text
            style={{
              fontSize: 16,
              fontWeight: '700',
              color: COLORS.text,
              textAlign: 'center',
              marginBottom: 6,
            }}
          >
            Connexion impossible
          </Text>
          <Text
            style={{
              fontSize: 12.5,
              color: COLORS.textMuted,
              textAlign: 'center',
              marginBottom: 18,
              lineHeight: 18,
            }}
          >
            {errorMsg}
          </Text>
          <Pressable
            onPress={() => router.replace('/(auth)/login')}
            style={({ pressed }) => ({
              backgroundColor: COLORS.primary,
              paddingHorizontal: 18,
              paddingVertical: 10,
              borderRadius: RADIUS.md,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Text
              style={{
                fontSize: 13.5,
                fontWeight: '700',
                color: COLORS.onBright,
              }}
            >
              Retour à la connexion
            </Text>
          </Pressable>
        </Card>
      ) : (
        <View style={{ alignItems: 'center' }}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text
            style={{
              fontSize: 13.5,
              fontWeight: '500',
              color: COLORS.textSecondary,
              marginTop: 14,
            }}
          >
            Vérification du lien de connexion...
          </Text>
        </View>
      )}
    </SafeAreaView>
  );
}
