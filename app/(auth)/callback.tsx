import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { AlertCircle } from 'lucide-react-native';

import { useAuth } from '@/store';
import { COLORS, Card } from '@/ui';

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
    <SafeAreaView className="flex-1 bg-slate-950 items-center justify-center px-6">
      {errorMsg ? (
        <Card className="w-full max-w-sm items-center">
          <View className="w-12 h-12 rounded-full bg-red-500/10 border border-red-500/30 items-center justify-center mb-4">
            <AlertCircle size={24} color="#F87171" />
          </View>
          <Text className="text-base font-semibold text-slate-100 text-center mb-2">
            Connexion impossible
          </Text>
          <Text className="text-xs text-slate-400 text-center mb-5 leading-relaxed">
            {errorMsg}
          </Text>
          <Pressable
            onPress={() => router.replace('/(auth)/login')}
            style={({ pressed }) => [pressed ? { opacity: 0.85 } : undefined]}
            className="bg-blue-600 px-5 py-2.5 rounded-xl"
          >
            <Text className="text-sm font-semibold text-white">
              Retour à la connexion
            </Text>
          </Pressable>
        </Card>
      ) : (
        <View className="items-center">
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text className="text-sm font-medium text-slate-300 mt-4">
            Vérification du lien de connexion...
          </Text>
        </View>
      )}
    </SafeAreaView>
  );
}
