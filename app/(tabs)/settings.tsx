import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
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
  LayoutGrid,
  LogIn,
  LogOut,
  Moon,
  Radio,
  RefreshCw,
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
import {
  displayOrUpdateLiveNotification,
  fetchLiveFeed,
  getCachedLiveFeed,
  refreshAllAndroidWidgets,
  resolveLiveNotificationContent,
  saveWidgetDisplayPreferences,
  syncIosLiveActivity,
  syncIosWidgetSnapshot,
  type LiveFeedPayload,
  type LiveTrackingEvent,
} from '@/widgets';

function formatRefreshTime(isoString?: string): string {
  if (!isoString) {
    return 'Jamais';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return 'Récent';
  }
  return date.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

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
  const [widgetSnapshot, setWidgetSnapshot] = useState<LiveFeedPayload | null>(
    () => getCachedLiveFeed()
  );
  const [isRefreshingWidgets, setIsRefreshingWidgets] = useState(false);
  const [widgetRefreshNotice, setWidgetRefreshNotice] = useState<string | null>(
    null
  );
  const [isTestingLive, setIsTestingLive] = useState(false);
  const [liveTestNotice, setLiveTestNotice] = useState<string | null>(null);

  const allPortals = getAllPortals();

  const handleClearCache = () => {
    queryClient.clear();
    setCacheClearedNotice(true);
    setTimeout(() => setCacheClearedNotice(false), 3000);
  };

  const handleRefreshWidgets = async () => {
    if (isRefreshingWidgets) {
      return;
    }
    setIsRefreshingWidgets(true);
    setWidgetRefreshNotice(null);

    const prefs = {
      spoilerFree,
      spoilerFreeSports,
      enabledPortals,
    };

    try {
      saveWidgetDisplayPreferences(prefs);
      const payload = await fetchLiveFeed({ favorites, prefs });
      setWidgetSnapshot(payload);
      await Promise.allSettled([
        refreshAllAndroidWidgets(payload),
        syncIosWidgetSnapshot(payload),
      ]);
      setWidgetRefreshNotice(
        `Widgets actualisés (${payload.counts.live} en direct, ${payload.counts.upcoming} à venir, ${payload.counts.finished} terminés).`
      );
    } catch {
      setWidgetRefreshNotice(
        'Impossible d’actualiser les widgets pour le moment.'
      );
    } finally {
      setIsRefreshingWidgets(false);
    }
  };

  const handleTestLiveTracking = async () => {
    if (isTestingLive) {
      return;
    }
    setIsTestingLive(true);
    setLiveTestNotice(null);

    const nowIso = new Date().toISOString();
    const sampleEvent: LiveTrackingEvent = {
      trackingId: 'sporthub-test-live-football',
      eventKey: `test:foot:psg-arsenal:${Date.now()}`,
      sport: 'football',
      title: 'PSG 2 – 1 Arsenal',
      body: 'LDC • 67’ • But de Dembélé',
      spoilerSafeTitle: 'PSG – Arsenal',
      spoilerSafeBody: 'LDC • 67’ • Résultat masqué (Sans Spoiler)',
      deepLink: 'sporthub://football',
      silentUpdate: false,
      finished: false,
      updatedAt: nowIso,
      activityData: {
        sport: 'football',
        matchId: 'test-psg-arsenal',
        competition: 'Ligue des Champions',
        homeTeam: 'PSG',
        awayTeam: 'Arsenal',
        homeColor: '#004170',
        awayColor: '#EF0107',
        homeScore: 2,
        awayScore: 1,
        minute: "67'",
        lastScorer: 'Dembélé',
        status: 'live',
        deepLink: 'sporthub://football',
      },
    };

    const spoilerPrefs = { spoilerFree, spoilerFreeSports };
    const isFootballSpoilerMasked =
      spoilerFree || spoilerFreeSports.includes('football');
    const resolved = resolveLiveNotificationContent(sampleEvent, spoilerPrefs);

    try {
      const [androidResult, iosSynced] = await Promise.all([
        displayOrUpdateLiveNotification(sampleEvent, spoilerPrefs),
        syncIosLiveActivity(sampleEvent, isFootballSpoilerMasked),
      ]);

      if (androidResult.displayed) {
        setLiveTestNotice(
          `Notification persistante affichée sur Android : « ${resolved.title} — ${resolved.body} ».`
        );
      } else if (iosSynced) {
        setLiveTestNotice(
          `Live Activity iOS mise à jour : « ${resolved.title} — ${resolved.body} ».`
        );
      } else {
        const platformLabel =
          Platform.OS === 'ios'
            ? 'iOS (aperçu hors build natif)'
            : Platform.OS === 'android'
              ? 'Android (Notifee indisponible)'
              : 'Web (aperçu)';
        setLiveTestNotice(
          `${platformLabel} : « ${resolved.title} — ${resolved.body} ».`
        );
      }
    } catch {
      setLiveTestNotice('Erreur lors du test de suivi en direct.');
    } finally {
      setIsTestingLive(false);
    }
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

        {/* Widgets & Suivi en direct */}
        <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
          Widgets & Suivi en direct
        </Text>
        <Card className="mb-6">
          <View className="flex-row items-start mb-3">
            <View className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 items-center justify-center mr-3 mt-0.5">
              <LayoutGrid size={18} color="#818CF8" />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-semibold text-slate-100">
                Widgets écran d’accueil (S 2×2, M 4×2, L 4×4)
              </Text>
              <Text className="text-xs text-slate-400 mt-1 leading-4">
                Les widgets et notifications persistantes de suivi en direct
                respectent automatiquement le Mode Sans Spoiler et vos portails
                actifs.
              </Text>
            </View>
          </View>

          <View className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 mb-4">
            <View className="flex-row items-center justify-between mb-2">
              <Text className="text-xs font-medium text-slate-300">
                Dernier rafraîchissement
              </Text>
              <Text className="text-xs text-slate-400">
                {formatRefreshTime(widgetSnapshot?.generatedAt)}
              </Text>
            </View>

            {widgetSnapshot ? (
              <View className="flex-row flex-wrap gap-2">
                <Badge
                  variant="live"
                  label={`${widgetSnapshot.counts.live} direct`}
                />
                <Badge
                  variant="upcoming"
                  label={`${widgetSnapshot.counts.upcoming} à venir`}
                />
                <Badge
                  variant="finished"
                  label={`${widgetSnapshot.counts.finished} terminés`}
                />
              </View>
            ) : (
              <Text className="text-xs text-slate-500">
                Aucun snapshot en cache pour le moment.
              </Text>
            )}
          </View>

          <Pressable
            onPress={() => {
              void handleRefreshWidgets();
            }}
            disabled={isRefreshingWidgets}
            style={({ pressed }) => [
              pressed || isRefreshingWidgets ? { opacity: 0.8 } : undefined,
            ]}
            className="flex-row items-center justify-center bg-blue-600/20 border border-blue-500/40 rounded-xl py-3 mb-2.5"
          >
            {isRefreshingWidgets ? (
              <ActivityIndicator
                size="small"
                color="#93C5FD"
                style={{ marginRight: 8 }}
              />
            ) : (
              <RefreshCw size={16} color="#93C5FD" style={{ marginRight: 8 }} />
            )}
            <Text className="text-sm font-semibold text-blue-200">
              {isRefreshingWidgets
                ? 'Actualisation en cours...'
                : 'Actualiser les widgets'}
            </Text>
          </Pressable>

          {widgetRefreshNotice && (
            <Text className="text-xs font-medium text-emerald-400 text-center mb-3">
              {widgetRefreshNotice}
            </Text>
          )}

          <Pressable
            onPress={() => {
              void handleTestLiveTracking();
            }}
            disabled={isTestingLive}
            style={({ pressed }) => [
              pressed || isTestingLive ? { opacity: 0.8 } : undefined,
            ]}
            className="flex-row items-center justify-center bg-slate-800 border border-slate-700 rounded-xl py-3"
          >
            {isTestingLive ? (
              <ActivityIndicator
                size="small"
                color="#F8FAFC"
                style={{ marginRight: 8 }}
              />
            ) : (
              <Radio size={16} color="#34D399" style={{ marginRight: 8 }} />
            )}
            <Text className="text-sm font-semibold text-slate-100">
              {isTestingLive
                ? 'Envoi du test...'
                : 'Tester le suivi en direct'}
            </Text>
          </Pressable>

          {liveTestNotice && (
            <Text className="text-xs font-medium text-sky-300 text-center mt-2.5 leading-4">
              {liveTestNotice}
            </Text>
          )}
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
