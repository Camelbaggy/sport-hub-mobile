import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { type Href, useRouter } from 'expo-router';
import { ChevronRight, Eye, EyeOff, Search, Star } from 'lucide-react-native';

import {
  fetchAllPortalSummaries,
  getEnabledPortals,
  getPortal,
  type PortalSummary,
  type TodayEventItem,
  type TodayEventStatus,
} from '@/portals';
import { useAuth, useFavorites, usePreferences } from '@/store';
import { Badge, Card, EmptyState, PortalIcon, SpoilerText } from '@/ui';

const STATUS_ORDER: Record<TodayEventStatus, number> = {
  live: 0,
  upcoming: 1,
  finished: 2,
};

function getStatusBadgeProps(status: TodayEventStatus): {
  variant: 'live' | 'upcoming' | 'finished';
  label: string;
} {
  switch (status) {
    case 'live':
      return { variant: 'live', label: 'En direct' };
    case 'upcoming':
      return { variant: 'upcoming', label: 'À venir' };
    case 'finished':
    default:
      return { variant: 'finished', label: 'Terminé' };
  }
}

export default function HomeScreen() {
  const router = useRouter();
  const { profile, user, isGuestMode } = useAuth();
  const {
    enabledPortals,
    spoilerFree,
    isSpoilerHidden,
    toggleSpoilerFree,
  } = usePreferences();
  const { favorites } = useFavorites();

  const activePortals = useMemo(
    () => getEnabledPortals(enabledPortals),
    [enabledPortals]
  );

  const {
    data: summaries,
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ['portal-summaries', enabledPortals, favorites.length],
    queryFn: () => fetchAllPortalSummaries(enabledPortals, favorites),
  });

  const summaryByPortal = useMemo(() => {
    const map = new Map<string, PortalSummary>();
    if (summaries) {
      for (const summary of summaries) {
        map.set(summary.portalId, summary);
      }
    }
    return map;
  }, [summaries]);

  const sortedEvents = useMemo(() => {
    if (!summaries) return [];
    const all: TodayEventItem[] = summaries.flatMap((s) => s.events);
    return all.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);
  }, [summaries]);

  const greetingLabel = useMemo(() => {
    if (profile?.display_name?.trim()) {
      return `Bonjour, ${profile.display_name.trim()}`;
    }
    if (user?.email) {
      return user.email;
    }
    return isGuestMode ? 'Mode Aperçu' : 'Bienvenue';
  }, [profile?.display_name, user?.email, isGuestMode]);

  return (
    <SafeAreaView className="flex-1 bg-slate-950" edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              void refetch();
            }}
            tintColor="#3B82F6"
          />
        }
      >
        {/* Top Header */}
        <View className="flex-row items-center justify-between mb-5">
          <View className="flex-1 mr-3">
            <Text className="text-2xl font-bold text-slate-50 tracking-tight">
              Sport Hub
            </Text>
            <Text className="text-sm text-slate-400 mt-0.5" numberOfLines={1}>
              {greetingLabel}
            </Text>
          </View>

          <Pressable
            onPress={() => {
              void toggleSpoilerFree();
            }}
            style={({ pressed }) => [pressed ? { opacity: 0.8 } : undefined]}
            className={`flex-row items-center px-3.5 py-2 rounded-full border ${
              spoilerFree
                ? 'bg-amber-500/15 border-amber-500/40'
                : 'bg-slate-900 border-slate-800'
            }`}
          >
            {spoilerFree ? (
              <EyeOff size={15} color="#FBBF24" style={{ marginRight: 6 }} />
            ) : (
              <Eye size={15} color="#94A3B8" style={{ marginRight: 6 }} />
            )}
            <Text
              className={`text-xs font-semibold ${
                spoilerFree ? 'text-amber-300' : 'text-slate-300'
              }`}
            >
              Sans Spoiler
            </Text>
          </Pressable>
        </View>

        {/* Quick Search Bar */}
        <Pressable
          onPress={() => router.push('/(tabs)/search')}
          style={({ pressed }) => [pressed ? { opacity: 0.85 } : undefined]}
          className="flex-row items-center bg-slate-900 border border-slate-800 rounded-2xl px-4 py-3.5 mb-6"
        >
          <Search size={18} color="#64748B" style={{ marginRight: 10 }} />
          <Text className="text-sm text-slate-400 flex-1">
            Rechercher un club, un coureur, un joueur...
          </Text>
        </Pressable>

        {/* Mes Favoris Horizontal Strip */}
        {favorites.length > 0 && (
          <View className="mb-6">
            <View className="flex-row items-center justify-between mb-3">
              <Text className="text-base font-semibold text-slate-100">
                Mes Favoris
              </Text>
              <Text className="text-xs font-medium text-slate-400">
                {favorites.length} suivi{favorites.length > 1 ? 's' : ''}
              </Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {favorites.map((fav) => {
                const portal = getPortal(fav.sport);
                const accent = portal?.accentColor ?? '#3B82F6';
                return (
                  <Pressable
                    key={fav.id}
                    onPress={() => {
                      if (portal?.route) {
                        router.push(portal.route as Href);
                      }
                    }}
                    style={({ pressed }) => [pressed ? { opacity: 0.8 } : undefined]}
                    className="flex-row items-center bg-slate-900 border border-slate-800 rounded-full px-3.5 py-2"
                  >
                    <Star
                      size={13}
                      color={accent}
                      fill={accent}
                      style={{ marginRight: 6 }}
                    />
                    <Text className="text-xs font-semibold text-slate-100">
                      {fav.entityName}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Portails Section */}
        <View className="mb-6">
          <Text className="text-base font-semibold text-slate-100 mb-3">
            Portails
          </Text>
          <View className="gap-3">
            {activePortals.map((portal) => {
              const summary = summaryByPortal.get(portal.id);
              const hidden = isSpoilerHidden(portal.id);
              const headline = summary
                ? hidden
                  ? summary.spoilerSafeHeadline
                  : summary.headline
                : portal.description;

              return (
                <Card
                  key={portal.id}
                  accentColor={portal.accentColor}
                  onPress={() => router.push(portal.route as Href)}
                >
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center flex-1 mr-3">
                      <View
                        style={{ backgroundColor: `${portal.accentColor}20` }}
                        className="w-11 h-11 rounded-xl items-center justify-center mr-3"
                      >
                        <PortalIcon
                          icon={portal.icon}
                          color={portal.accentColor}
                          size={22}
                        />
                      </View>
                      <View className="flex-1">
                        <Text className="text-base font-bold text-slate-50">
                          {portal.name}
                        </Text>
                        <Text
                          className="text-xs text-slate-400 mt-0.5"
                          numberOfLines={1}
                        >
                          {headline}
                        </Text>
                      </View>
                    </View>

                    <View className="flex-row items-center gap-2">
                      {summary && summary.liveCount > 0 ? (
                        <Badge
                          variant="live"
                          label={`${summary.liveCount} direct`}
                        />
                      ) : summary && summary.todayCount > 0 ? (
                        <Badge
                          variant="neutral"
                          color={portal.accentColor}
                          label={`${summary.todayCount} auj.`}
                        />
                      ) : null}
                      <ChevronRight size={18} color="#64748B" />
                    </View>
                  </View>
                </Card>
              );
            })}
          </View>
        </View>

        {/* En direct & Aujourd'hui Section */}
        <View>
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-base font-semibold text-slate-100">
              En direct & Aujourd’hui
            </Text>
            {sortedEvents.length > 0 && (
              <Text className="text-xs font-medium text-slate-400">
                {sortedEvents.length} événement{sortedEvents.length > 1 ? 's' : ''}
              </Text>
            )}
          </View>

          {isLoading && !summaries ? (
            <Card className="items-center py-8">
              <ActivityIndicator size="small" color="#3B82F6" />
              <Text className="text-xs text-slate-400 mt-3">
                Chargement de votre journée sport...
              </Text>
            </Card>
          ) : sortedEvents.length === 0 ? (
            <EmptyState
              title="Aucun événement aujourd’hui"
              description="Tirez vers le bas pour actualiser ou ouvrez l’un des portails sportifs."
            />
          ) : (
            <View className="gap-3">
              {sortedEvents.map((event) => {
                const portal = getPortal(event.sport);
                const accentColor = portal?.accentColor ?? '#3B82F6';
                const hidden = isSpoilerHidden(event.sport);
                const badgeProps = getStatusBadgeProps(event.status);

                return (
                  <Card
                    key={event.id}
                    accentColor={event.highlight ? accentColor : undefined}
                    onPress={() => {
                      const target = event.deepLink || portal?.route;
                      if (target) {
                        router.push(target as Href);
                      }
                    }}
                  >
                    <View className="flex-row items-center justify-between mb-2">
                      <View className="flex-row items-center flex-1 mr-2">
                        <PortalIcon
                          icon={portal?.icon ?? event.sport}
                          color={accentColor}
                          size={16}
                        />
                        <Text
                          className="text-xs font-semibold uppercase tracking-wider ml-1.5"
                          style={{ color: accentColor }}
                        >
                          {portal?.shortName ?? event.sport}
                        </Text>
                        {event.highlight && (
                          <Star
                            size={12}
                            color={accentColor}
                            fill={accentColor}
                            style={{ marginLeft: 6 }}
                          />
                        )}
                      </View>
                      <Badge
                        variant={badgeProps.variant}
                        label={badgeProps.label}
                      />
                    </View>

                    <Text className="text-sm font-semibold text-slate-50 mb-1">
                      {hidden ? event.spoilerSafeLabel : event.title}
                    </Text>

                    <Text className="text-xs text-slate-400 mb-2">
                      {event.subtitle}
                    </Text>

                    {event.scoreOrResult && (
                      <SpoilerText
                        text={event.scoreOrResult}
                        hidden={hidden}
                        className="text-xs font-semibold"
                      />
                    )}
                  </Card>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
