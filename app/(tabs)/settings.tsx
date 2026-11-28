import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  Database,
  EyeOff,
  LogIn,
  LogOut,
  Moon,
  Trash2,
  User,
} from 'lucide-react-native';

import { getAllPortals } from '@/portals';
import {
  queryClient,
  useAuth,
  useFavorites,
  usePreferences,
} from '@/store';
import { Badge, Card, PortalIcon } from '@/ui';

export default function SettingsScreen() {
  const router = useRouter();
  const { user, profile, isGuestMode, signOut } = useAuth();
  const {
    spoilerFree,
    spoilerFreeSports,
    dndEnabled,
    dndStart,
    dndEnd,
    dndAllowLiveExceptions,
    enabledPortals,
    toggleSpoilerFree,
    toggleSportSpoilerFree,
    togglePortalEnabled,
    updateDnd,
  } = usePreferences();
  const { favorites } = useFavorites();

  const [cacheClearedNotice, setCacheClearedNotice] = useState(false);

  const allPortals = getAllPortals();

  const handleClearCache = () => {
    queryClient.clear();
    setCacheClearedNotice(true);
    setTimeout(() => setCacheClearedNotice(false), 3000);
  };

  const handleAuthAction = async () => {
    await signOut();
    router.replace('/(auth)/login');
  };

  const handleConfirmSignOut = () => {
    Alert.alert(
      'Se déconnecter',
      'Voulez-vous vraiment vous déconnecter de votre compte Sport Hub ?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Se déconnecter',
          style: 'destructive',
          onPress: () => {
            void handleAuthAction();
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-950" edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
        <Text className="text-2xl font-bold text-slate-50 tracking-tight mb-5">
          Réglages
        </Text>

        {/* Account Card */}
        <Card className="mb-6">
          <View className="flex-row items-center justify-between mb-4">
            <View className="flex-row items-center flex-1 mr-3">
              <View className="w-11 h-11 rounded-xl bg-blue-600/20 border border-blue-500/30 items-center justify-center mr-3">
                <User size={20} color="#60A5FA" />
              </View>
              <View className="flex-1">
                <Text className="text-base font-semibold text-slate-50" numberOfLines={1}>
                  {user
                    ? profile?.display_name?.trim() || 'Compte Sport Hub'
                    : 'Mode Aperçu local'}
                </Text>
                <Text className="text-xs text-slate-400 mt-0.5" numberOfLines={1}>
                  {user?.email ??
                    (isGuestMode
                      ? 'Données enregistrées uniquement sur cet appareil'
                      : 'Non connecté')}
                </Text>
              </View>
            </View>
            <Badge
              variant={user ? 'upcoming' : 'neutral'}
              label={user ? 'Connecté' : 'Aperçu'}
            />
          </View>

          {user ? (
            <Pressable
              onPress={handleConfirmSignOut}
              style={({ pressed }) => [pressed ? { opacity: 0.85 } : undefined]}
              className="flex-row items-center justify-center bg-red-500/10 border border-red-500/30 rounded-xl py-2.5"
            >
              <LogOut size={16} color="#F87171" style={{ marginRight: 8 }} />
              <Text className="text-sm font-semibold text-red-300">
                Se déconnecter
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => {
                void handleAuthAction();
              }}
              style={({ pressed }) => [pressed ? { opacity: 0.85 } : undefined]}
              className="flex-row items-center justify-center bg-blue-600 rounded-xl py-2.5"
            >
              <LogIn size={16} color="#FFFFFF" style={{ marginRight: 8 }} />
              <Text className="text-sm font-semibold text-white">
                Se connecter avec un compte
              </Text>
            </Pressable>
          )}
        </Card>

        {/* Mode Sans Spoiler */}
        <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
          Mode Sans Spoiler
        </Text>
        <Card className="mb-6">
          <View className="flex-row items-center justify-between pb-3 border-b border-slate-800">
            <View className="flex-row items-center flex-1 mr-3">
              <EyeOff size={18} color="#FBBF24" style={{ marginRight: 10 }} />
              <View className="flex-1">
                <Text className="text-sm font-semibold text-slate-100">
                  Masquer tous les résultats
                </Text>
                <Text className="text-xs text-slate-400">
                  Active le mode Sans Spoiler sur tous les sports
                </Text>
              </View>
            </View>
            <Switch
              value={spoilerFree}
              onValueChange={() => {
                void toggleSpoilerFree();
              }}
              trackColor={{ false: '#334155', true: '#F59E0B' }}
              thumbColor="#F8FAFC"
            />
          </View>

          {allPortals.map((portal, index) => {
            const isLast = index === allPortals.length - 1;
            const sportHidden = spoilerFreeSports.includes(portal.id);
            return (
              <View
                key={portal.id}
                className={`flex-row items-center justify-between py-3 ${
                  !isLast ? 'border-b border-slate-800/70' : ''
                }`}
              >
                <View className="flex-row items-center flex-1 mr-3">
                  <PortalIcon
                    icon={portal.icon}
                    color={portal.accentColor}
                    size={17}
                  />
                  <Text className="text-sm text-slate-200 ml-2.5">
                    Sans Spoiler — {portal.name}
                  </Text>
                </View>
                <Switch
                  value={spoilerFree || sportHidden}
                  disabled={spoilerFree}
                  onValueChange={() => {
                    void toggleSportSpoilerFree(portal.id);
                  }}
                  trackColor={{ false: '#334155', true: portal.accentColor }}
                  thumbColor="#F8FAFC"
                />
              </View>
            );
          })}
        </Card>

        {/* Ne pas déranger */}
        <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
          Ne pas déranger
        </Text>
        <Card className="mb-6">
          <View className="flex-row items-center justify-between pb-3 border-b border-slate-800">
            <View className="flex-row items-center flex-1 mr-3">
              <Moon size={18} color="#60A5FA" style={{ marginRight: 10 }} />
              <View className="flex-1">
                <Text className="text-sm font-semibold text-slate-100">
                  Plage silencieuse
                </Text>
                <Text className="text-xs text-slate-400">
                  Horaire : {dndStart} – {dndEnd}
                </Text>
              </View>
            </View>
            <Switch
              value={dndEnabled}
              onValueChange={(value) => {
                void updateDnd({ dndEnabled: value });
              }}
              trackColor={{ false: '#334155', true: '#3B82F6' }}
              thumbColor="#F8FAFC"
            />
          </View>

          <View className="flex-row items-center justify-between pt-3">
            <View className="flex-1 mr-3">
              <Text className="text-sm text-slate-200">
                Exceptions matchs en direct
              </Text>
              <Text className="text-xs text-slate-400">
                Autoriser les alertes live des favoris même la nuit
              </Text>
            </View>
            <Switch
              value={dndAllowLiveExceptions}
              onValueChange={(value) => {
                void updateDnd({ dndAllowLiveExceptions: value });
              }}
              trackColor={{ false: '#334155', true: '#3B82F6' }}
              thumbColor="#F8FAFC"
            />
          </View>
        </Card>

        {/* Portails actifs */}
        <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
          Portails actifs
        </Text>
        <Card className="mb-6">
          {allPortals.map((portal, index) => {
            const isLast = index === allPortals.length - 1;
            const enabled =
              enabledPortals.length === 0 || enabledPortals.includes(portal.id);
            const isOnlyActive =
              enabled && enabledPortals.length === 1;
            return (
              <View
                key={portal.id}
                className={`flex-row items-center justify-between py-3 ${
                  !isLast ? 'border-b border-slate-800/70' : ''
                }`}
              >
                <View className="flex-row items-center flex-1 mr-3">
                  <PortalIcon
                    icon={portal.icon}
                    color={portal.accentColor}
                    size={18}
                  />
                  <View className="ml-2.5 flex-1">
                    <Text className="text-sm font-medium text-slate-100">
                      {portal.name}
                    </Text>
                    <Text className="text-xs text-slate-400" numberOfLines={1}>
                      {portal.description}
                    </Text>
                  </View>
                </View>
                <Switch
                  value={enabled}
                  disabled={isOnlyActive}
                  onValueChange={() => {
                    void togglePortalEnabled(portal.id);
                  }}
                  trackColor={{ false: '#334155', true: portal.accentColor }}
                  thumbColor="#F8FAFC"
                />
              </View>
            );
          })}
        </Card>

        {/* Données & Cache */}
        <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
          Données & Cache
        </Text>
        <Card>
          <View className="flex-row items-center justify-between mb-4">
            <View className="flex-row items-center">
              <Database size={18} color="#94A3B8" style={{ marginRight: 10 }} />
              <Text className="text-sm text-slate-200">Favoris enregistrés</Text>
            </View>
            <Badge variant="neutral" label={String(favorites.length)} />
          </View>

          <Pressable
            onPress={handleClearCache}
            style={({ pressed }) => [pressed ? { opacity: 0.85 } : undefined]}
            className="flex-row items-center justify-center bg-slate-800 border border-slate-700 rounded-xl py-3"
          >
            <Trash2 size={16} color="#F8FAFC" style={{ marginRight: 8 }} />
            <Text className="text-sm font-semibold text-slate-100">
              Vider le cache local
            </Text>
          </Pressable>

          {cacheClearedNotice && (
            <Text className="text-xs font-medium text-emerald-400 text-center mt-2.5">
              Cache TanStack Query vidé avec succès.
            </Text>
          )}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
