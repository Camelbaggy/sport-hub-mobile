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
import {
  Badge,
  Card,
  COLORS,
  PortalIcon,
  RADIUS,
  ScreenHeader,
  SectionHeader,
  TABULAR_NUMS,
} from '@/ui';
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
      'Voulez-vous vraiment vous déconnecter de votre compte Iriscore ?',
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
    <SafeAreaView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      edges={['top', 'left', 'right']}
    >
      <ScreenHeader title="Réglages" />

      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 28 }}>
        {/* Account Card */}
        <Card compact style={{ marginBottom: 18 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 12,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: RADIUS.md,
                  backgroundColor: COLORS.primarySoft,
                  borderWidth: 1,
                  borderColor: 'rgba(56, 189, 248, 0.35)',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: 11,
                }}
              >
                <User size={18} color={COLORS.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: 15,
                    fontWeight: '700',
                    color: COLORS.text,
                  }}
                >
                  {user
                    ? profile?.display_name?.trim() || 'Compte Iriscore'
                    : 'Mode Aperçu local'}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: 12,
                    color: COLORS.textMuted,
                    marginTop: 1.5,
                  }}
                >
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
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: COLORS.lossSoft,
                borderWidth: 1,
                borderColor: COLORS.liveBorder,
                borderRadius: RADIUS.md,
                minHeight: 42,
                paddingVertical: 9,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <LogOut size={15} color={COLORS.lossText} style={{ marginRight: 7 }} />
              <Text
                style={{
                  fontSize: 13.5,
                  fontWeight: '700',
                  color: COLORS.liveText,
                }}
              >
                Se déconnecter
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => {
                void handleAuthAction();
              }}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: COLORS.primary,
                borderRadius: RADIUS.md,
                minHeight: 42,
                paddingVertical: 9,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <LogIn size={15} color={COLORS.onBright} style={{ marginRight: 7 }} />
              <Text
                style={{
                  fontSize: 13.5,
                  fontWeight: '700',
                  color: COLORS.onBright,
                }}
              >
                Se connecter avec un compte
              </Text>
            </Pressable>
          )}
        </Card>

        {/* Mode Sans Spoiler */}
        <SectionHeader title="Mode Sans Spoiler" accentColor={COLORS.warn} />
        <Card noPadding style={{ marginBottom: 18, overflow: 'hidden' }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              minHeight: 54,
              paddingHorizontal: 14,
              paddingVertical: 11,
              borderBottomWidth: 1,
              borderBottomColor: COLORS.borderSubtle,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 }}>
              <EyeOff size={17} color={COLORS.warnText} style={{ marginRight: 10 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '600', color: COLORS.text }}>
                  Masquer tous les résultats
                </Text>
                <Text style={{ fontSize: 12, color: COLORS.textMuted, marginTop: 1 }}>
                  Active le mode Sans Spoiler sur tous les sports
                </Text>
              </View>
            </View>
            <Switch
              value={spoilerFree}
              onValueChange={() => {
                void toggleSpoilerFree();
              }}
              trackColor={{ false: COLORS.surfaceElevated, true: COLORS.warn }}
              thumbColor={COLORS.text}
            />
          </View>

          {allPortals.map((portal, index) => {
            const isLast = index === allPortals.length - 1;
            const sportHidden = spoilerFreeSports.includes(portal.id);
            return (
              <View
                key={portal.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  minHeight: 48,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderBottomWidth: isLast ? 0 : 1,
                  borderBottomColor: COLORS.borderSubtle,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 }}>
                  <PortalIcon
                    icon={portal.icon}
                    color={portal.accentColor}
                    size={16}
                  />
                  <Text
                    style={{
                      fontSize: 13.5,
                      fontWeight: '500',
                      color: COLORS.textSecondary,
                      marginLeft: 10,
                    }}
                  >
                    Sans Spoiler — {portal.name}
                  </Text>
                </View>
                <Switch
                  value={spoilerFree || sportHidden}
                  disabled={spoilerFree}
                  onValueChange={() => {
                    void toggleSportSpoilerFree(portal.id);
                  }}
                  trackColor={{ false: COLORS.surfaceElevated, true: portal.accentColor }}
                  thumbColor={COLORS.text}
                />
              </View>
            );
          })}
        </Card>

        {/* Ne pas déranger */}
        <SectionHeader title="Ne pas déranger" accentColor={COLORS.french} />
        <Card noPadding style={{ marginBottom: 18, overflow: 'hidden' }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              minHeight: 54,
              paddingHorizontal: 14,
              paddingVertical: 11,
              borderBottomWidth: 1,
              borderBottomColor: COLORS.borderSubtle,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 }}>
              <Moon size={17} color={COLORS.french} style={{ marginRight: 10 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '600', color: COLORS.text }}>
                  Plage silencieuse
                </Text>
                <Text style={[TABULAR_NUMS, { fontSize: 12, color: COLORS.textMuted, marginTop: 1 }]}>
                  Horaire : {dndStart} – {dndEnd}
                </Text>
              </View>
            </View>
            <Switch
              value={dndEnabled}
              onValueChange={(value) => {
                void updateDnd({ dndEnabled: value });
              }}
              trackColor={{ false: COLORS.surfaceElevated, true: COLORS.primary }}
              thumbColor={COLORS.text}
            />
          </View>

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              minHeight: 54,
              paddingHorizontal: 14,
              paddingVertical: 11,
            }}
          >
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={{ fontSize: 13.5, fontWeight: '500', color: COLORS.textSecondary }}>
                Exceptions matchs en direct
              </Text>
              <Text style={{ fontSize: 12, color: COLORS.textMuted, marginTop: 1 }}>
                Autoriser les alertes live des favoris même la nuit
              </Text>
            </View>
            <Switch
              value={dndAllowLiveExceptions}
              onValueChange={(value) => {
                void updateDnd({ dndAllowLiveExceptions: value });
              }}
              trackColor={{ false: COLORS.surfaceElevated, true: COLORS.primary }}
              thumbColor={COLORS.text}
            />
          </View>
        </Card>

        {/* Portails actifs */}
        <SectionHeader title="Portails actifs" accentColor={COLORS.primary} />
        <Card noPadding style={{ marginBottom: 18, overflow: 'hidden' }}>
          {allPortals.map((portal, index) => {
            const isLast = index === allPortals.length - 1;
            const enabled =
              enabledPortals.length === 0 || enabledPortals.includes(portal.id);
            const isOnlyActive =
              enabled && enabledPortals.length === 1;
            return (
              <View
                key={portal.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  minHeight: 54,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderBottomWidth: isLast ? 0 : 1,
                  borderBottomColor: COLORS.borderSubtle,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 }}>
                  <PortalIcon
                    icon={portal.icon}
                    color={portal.accentColor}
                    size={17}
                  />
                  <View style={{ marginLeft: 10, flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '600', color: COLORS.text }}>
                      {portal.name}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={{ fontSize: 12, color: COLORS.textMuted, marginTop: 1 }}
                    >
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
                  trackColor={{ false: COLORS.surfaceElevated, true: portal.accentColor }}
                  thumbColor={COLORS.text}
                />
              </View>
            );
          })}
        </Card>

        {/* Widgets & Suivi en direct */}
        <SectionHeader title="Widgets & Suivi en direct" accentColor={COLORS.chess} />
        <Card noPadding style={{ marginBottom: 18, overflow: 'hidden' }}>
          {/* Header Row */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              padding: 14,
              borderBottomWidth: 1,
              borderBottomColor: COLORS.borderSubtle,
            }}
          >
            <View
              style={{
                width: 34,
                height: 34,
                borderRadius: RADIUS.sm,
                backgroundColor: 'rgba(167, 139, 250, 0.16)',
                borderWidth: 1,
                borderColor: 'rgba(167, 139, 250, 0.35)',
                alignItems: 'center',
                justifyContent: 'center',
                marginRight: 11,
                marginTop: 1,
              }}
            >
              <LayoutGrid size={16} color={COLORS.chess} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: COLORS.text }}>
                Widgets écran d’accueil (S 2×2, M 4×2, L 4×4)
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  color: COLORS.textMuted,
                  marginTop: 3,
                  lineHeight: 17,
                }}
              >
                Les widgets et notifications persistantes de suivi en direct
                respectent automatiquement le Mode Sans Spoiler et vos portails
                actifs.
              </Text>
            </View>
          </View>

          {/* Snapshot Status Row (clean hairline-separated row, no inverted dark box) */}
          <View
            style={{
              paddingHorizontal: 14,
              paddingVertical: 11,
              borderBottomWidth: 1,
              borderBottomColor: COLORS.borderSubtle,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 8,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '600', color: COLORS.textSecondary }}>
                Dernier rafraîchissement
              </Text>
              <Text style={[TABULAR_NUMS, { fontSize: 12, fontWeight: '600', color: COLORS.textMuted }]}>
                {formatRefreshTime(widgetSnapshot?.generatedAt)}
              </Text>
            </View>

            {widgetSnapshot ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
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
              <Text style={{ fontSize: 12, color: COLORS.textMuted }}>
                Aucun snapshot en cache pour le moment.
              </Text>
            )}
          </View>

          {/* Actions */}
          <View style={{ padding: 14, gap: 8 }}>
            <Pressable
              onPress={() => {
                void handleRefreshWidgets();
              }}
              disabled={isRefreshingWidgets}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: COLORS.primarySoft,
                borderWidth: 1,
                borderColor: 'rgba(56, 189, 248, 0.38)',
                borderRadius: RADIUS.md,
                minHeight: 42,
                paddingVertical: 9,
                opacity: pressed || isRefreshingWidgets ? 0.75 : 1,
              })}
            >
              {isRefreshingWidgets ? (
                <ActivityIndicator
                  size="small"
                  color={COLORS.primary}
                  style={{ marginRight: 8 }}
                />
              ) : (
                <RefreshCw size={15} color={COLORS.primary} style={{ marginRight: 8 }} />
              )}
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: COLORS.primary }}>
                {isRefreshingWidgets
                  ? 'Actualisation en cours...'
                  : 'Actualiser les widgets'}
              </Text>
            </Pressable>

            {widgetRefreshNotice && (
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '600',
                  color: COLORS.winText,
                  textAlign: 'center',
                }}
              >
                {widgetRefreshNotice}
              </Text>
            )}

            <Pressable
              onPress={() => {
                void handleTestLiveTracking();
              }}
              disabled={isTestingLive}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: pressed ? COLORS.surfaceHover : COLORS.surfaceElevated,
                borderWidth: 1,
                borderColor: COLORS.border,
                borderRadius: RADIUS.md,
                minHeight: 42,
                paddingVertical: 9,
                opacity: isTestingLive ? 0.75 : 1,
              })}
            >
              {isTestingLive ? (
                <ActivityIndicator
                  size="small"
                  color={COLORS.text}
                  style={{ marginRight: 8 }}
                />
              ) : (
                <Radio size={15} color={COLORS.winText} style={{ marginRight: 8 }} />
              )}
              <Text style={{ fontSize: 13.5, fontWeight: '600', color: COLORS.text }}>
                {isTestingLive
                  ? 'Envoi du test...'
                  : 'Tester le suivi en direct'}
              </Text>
            </Pressable>

            {liveTestNotice && (
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '500',
                  color: COLORS.primary,
                  textAlign: 'center',
                  lineHeight: 17,
                }}
              >
                {liveTestNotice}
              </Text>
            )}
          </View>
        </Card>

        {/* Données & Cache */}
        <SectionHeader title="Données & Cache" accentColor={COLORS.textMuted} />
        <Card noPadding style={{ overflow: 'hidden' }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              minHeight: 48,
              paddingHorizontal: 14,
              paddingVertical: 11,
              borderBottomWidth: 1,
              borderBottomColor: COLORS.borderSubtle,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Database size={16} color={COLORS.textMuted} style={{ marginRight: 10 }} />
              <Text style={{ fontSize: 13.5, fontWeight: '500', color: COLORS.textSecondary }}>
                Favoris enregistrés
              </Text>
            </View>
            <Badge variant="neutral" label={String(favorites.length)} />
          </View>

          <View style={{ padding: 14 }}>
            <Pressable
              onPress={handleClearCache}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: pressed ? COLORS.surfaceHover : COLORS.surfaceElevated,
                borderWidth: 1,
                borderColor: COLORS.border,
                borderRadius: RADIUS.md,
                minHeight: 42,
                paddingVertical: 9,
              })}
            >
              <Trash2 size={15} color={COLORS.text} style={{ marginRight: 8 }} />
              <Text style={{ fontSize: 13.5, fontWeight: '600', color: COLORS.text }}>
                Vider le cache local
              </Text>
            </Pressable>

            {cacheClearedNotice && (
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '600',
                  color: COLORS.winText,
                  textAlign: 'center',
                  marginTop: 8,
                }}
              >
                Cache TanStack Query vidé avec succès.
              </Text>
            )}
          </View>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
