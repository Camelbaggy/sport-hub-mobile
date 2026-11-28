import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { type Href, useRouter } from 'expo-router';
import { Eye, EyeOff, Search, Star } from 'lucide-react-native';

import {
  fetchAllPortalSummaries,
  getEnabledPortals,
  getPortal,
  type PortalSummary,
  type TodayEventItem,
  type TodayEventStatus,
} from '@/portals';
import { useAuth, useFavorites, usePreferences } from '@/store';
import {
  Badge,
  Card,
  COLORS,
  EmptyState,
  PortalIcon,
  RADIUS,
  ScorePill,
  SectionHeader,
  TABULAR_NUMS,
} from '@/ui';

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
      return { variant: 'live', label: 'Direct' };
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

  const totalLiveCount = useMemo(() => {
    if (!summaries) return 0;
    return summaries.reduce((acc, s) => acc + s.liveCount, 0);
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
    <SafeAreaView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      edges={['top', 'left', 'right']}
    >
      {/* Compact Sticky-Feel Top Header Bar */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 14,
          paddingVertical: 10,
          backgroundColor: COLORS.bg,
          borderBottomWidth: 1,
          borderBottomColor: COLORS.border,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 }}>
          <Image
            source={require('../../assets/images/logo.png')}
            style={{ width: 28, height: 28, borderRadius: 7, marginRight: 9 }}
            accessibilityLabel="Logo Iriscore"
          />
          <View style={{ flex: 1 }}>
            <Text
              numberOfLines={1}
              style={{
                fontSize: 17,
                fontWeight: '700',
                letterSpacing: -0.3,
                color: COLORS.text,
              }}
            >
              Iriscore
            </Text>
            <Text
              numberOfLines={1}
              style={{
                fontSize: 11.5,
                color: COLORS.textMuted,
                marginTop: 0.5,
              }}
            >
              {greetingLabel}
            </Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {totalLiveCount > 0 && (
            <Badge variant="live" label={`${totalLiveCount} live`} />
          )}

          <Pressable
            onPress={() => {
              void toggleSpoilerFree();
            }}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: RADIUS.pill,
              borderWidth: 1,
              backgroundColor: spoilerFree
                ? COLORS.warnSoft
                : pressed
                  ? COLORS.surfaceHover
                  : COLORS.surfaceElevated,
              borderColor: spoilerFree
                ? 'rgba(245, 158, 11, 0.45)'
                : COLORS.border,
            })}
            accessibilityRole="button"
            accessibilityLabel="Basculer le mode Sans Spoiler"
          >
            {spoilerFree ? (
              <EyeOff size={13} color={COLORS.warnText} style={{ marginRight: 5 }} />
            ) : (
              <Eye size={13} color={COLORS.textMuted} style={{ marginRight: 5 }} />
            )}
            <Text
              style={{
                fontSize: 11.5,
                fontWeight: '700',
                color: spoilerFree ? COLORS.warnText : COLORS.textSecondary,
              }}
            >
              Sans Spoiler
            </Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 14, paddingBottom: 28 }}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              void refetch();
            }}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      >
        {/* Compact Quick Search Trigger */}
        <Pressable
          onPress={() => router.push('/(tabs)/search')}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: pressed ? COLORS.surfaceHover : COLORS.surface,
            borderWidth: 1,
            borderColor: COLORS.border,
            borderRadius: RADIUS.tile,
            paddingHorizontal: 12,
            minHeight: 42,
            marginBottom: 16,
          })}
        >
          <Search size={16} color={COLORS.placeholder} style={{ marginRight: 9 }} />
          <Text
            numberOfLines={1}
            style={{
              fontSize: 13.5,
              color: COLORS.placeholder,
              flex: 1,
            }}
          >
            Rechercher un club, un coureur, un joueur...
          </Text>
        </Pressable>

        {/* Portails Section — Compact 3-Column Horizontal Switcher */}
        <View style={{ marginBottom: 18 }}>
          <SectionHeader title="Portails" accentColor={COLORS.primary} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {activePortals.map((portal) => {
              const summary = summaryByPortal.get(portal.id);
              const hidden = isSpoilerHidden(portal.id);
              const headline = summary
                ? hidden
                  ? summary.spoilerSafeHeadline
                  : summary.headline
                : portal.description;
              const hasLive = Boolean(summary && summary.liveCount > 0);
              const hasToday = Boolean(summary && summary.todayCount > 0);

              return (
                <Pressable
                  key={portal.id}
                  onPress={() => router.push(portal.route as Href)}
                  style={({ pressed }) => ({
                    flex: 1,
                    backgroundColor: pressed ? COLORS.surfaceHover : COLORS.surface,
                    borderWidth: 1,
                    borderColor: COLORS.border,
                    borderLeftWidth: 3.5,
                    borderLeftColor: portal.accentColor,
                    borderRadius: RADIUS.tile,
                    paddingHorizontal: 10,
                    paddingVertical: 10,
                    minHeight: 84,
                    justifyContent: 'space-between',
                  })}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 6,
                    }}
                  >
                    <View
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: RADIUS.sm,
                        backgroundColor: `${portal.accentColor}1F`,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <PortalIcon
                        icon={portal.icon}
                        color={portal.accentColor}
                        size={15}
                      />
                    </View>

                    {hasLive ? (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          backgroundColor: COLORS.liveSoft,
                          borderWidth: 1,
                          borderColor: COLORS.liveBorder,
                          borderRadius: RADIUS.pill,
                          paddingHorizontal: 6,
                          paddingVertical: 2,
                        }}
                      >
                        <View
                          style={{
                            width: 5,
                            height: 5,
                            borderRadius: 2.5,
                            backgroundColor: COLORS.live,
                            marginRight: 4,
                          }}
                        />
                        <Text
                          style={[
                            TABULAR_NUMS,
                            {
                              fontSize: 10,
                              fontWeight: '700',
                              color: COLORS.liveText,
                            },
                          ]}
                        >
                          {summary?.liveCount}
                        </Text>
                      </View>
                    ) : hasToday ? (
                      <Text
                        style={[
                          TABULAR_NUMS,
                          {
                            fontSize: 10.5,
                            fontWeight: '700',
                            color: portal.accentColor,
                          },
                        ]}
                      >
                        {summary?.todayCount} auj.
                      </Text>
                    ) : null}
                  </View>

                  <View>
                    <Text
                      numberOfLines={1}
                      style={{
                        fontSize: 13.5,
                        fontWeight: '700',
                        color: COLORS.text,
                      }}
                    >
                      {portal.shortName}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={{
                        fontSize: 11,
                        color: COLORS.textMuted,
                        marginTop: 2,
                      }}
                    >
                      {headline}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Mes Favoris Horizontal Chip Strip */}
        {favorites.length > 0 && (
          <View style={{ marginBottom: 18 }}>
            <SectionHeader
              title="Mes Favoris"
              accentColor={COLORS.warn}
              rightSlot={
                <Text
                  style={[
                    TABULAR_NUMS,
                    { fontSize: 11.5, fontWeight: '600', color: COLORS.textMuted },
                  ]}
                >
                  {favorites.length} suivi{favorites.length > 1 ? 's' : ''}
                </Text>
              }
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6 }}
            >
              {favorites.map((fav) => {
                const portal = getPortal(fav.sport);
                const accent = portal?.accentColor ?? COLORS.primary;
                return (
                  <Pressable
                    key={fav.id}
                    onPress={() => {
                      if (portal?.route) {
                        router.push(portal.route as Href);
                      }
                    }}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      backgroundColor: pressed ? COLORS.surfaceHover : COLORS.surface,
                      borderWidth: 1,
                      borderColor: COLORS.border,
                      borderRadius: RADIUS.pill,
                      paddingHorizontal: 11,
                      paddingVertical: 6,
                      minHeight: 34,
                    })}
                  >
                    <Star
                      size={12}
                      color={accent}
                      fill={accent}
                      style={{ marginRight: 6 }}
                    />
                    <Text
                      numberOfLines={1}
                      style={{
                        fontSize: 12.5,
                        fontWeight: '600',
                        color: COLORS.text,
                      }}
                    >
                      {fav.entityName}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* En direct & Aujourd'hui (Ma Journée) — Grouped Dashboard Card */}
        <View>
          <SectionHeader
            title="En direct & Aujourd’hui"
            accentColor={totalLiveCount > 0 ? COLORS.live : COLORS.primary}
            rightSlot={
              sortedEvents.length > 0 ? (
                <Text
                  style={[
                    TABULAR_NUMS,
                    { fontSize: 11.5, fontWeight: '600', color: COLORS.textMuted },
                  ]}
                >
                  {sortedEvents.length} événement{sortedEvents.length > 1 ? 's' : ''}
                </Text>
              ) : undefined
            }
          />

          {isLoading && !summaries ? (
            <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <Text
                style={{
                  fontSize: 12.5,
                  color: COLORS.textMuted,
                  marginTop: 10,
                }}
              >
                Chargement de votre journée sport...
              </Text>
            </Card>
          ) : sortedEvents.length === 0 ? (
            <EmptyState
              title="Aucun événement aujourd’hui"
              description="Tirez vers le bas pour actualiser ou ouvrez l’un des portails sportifs."
            />
          ) : (
            <Card noPadding style={{ overflow: 'hidden' }}>
              {sortedEvents.map((event, index) => {
                const portal = getPortal(event.sport);
                const accentColor = portal?.accentColor ?? COLORS.primary;
                const hidden = isSpoilerHidden(event.sport);
                const isLive = event.status === 'live';
                const badgeProps = getStatusBadgeProps(event.status);
                const stripeColor = isLive ? COLORS.live : accentColor;
                const isLast = index === sortedEvents.length - 1;

                return (
                  <Pressable
                    key={event.id}
                    onPress={() => {
                      const target = event.deepLink || portal?.route;
                      if (target) {
                        router.push(target as Href);
                      }
                    }}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      minHeight: 56,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      borderLeftWidth: 3.5,
                      borderLeftColor: stripeColor,
                      borderBottomWidth: isLast ? 0 : 1,
                      borderBottomColor: COLORS.borderSubtle,
                      backgroundColor: pressed
                        ? COLORS.surfaceHover
                        : event.highlight
                          ? 'rgba(56, 189, 248, 0.04)'
                          : 'transparent',
                    })}
                  >
                    <View style={{ flex: 1, marginRight: 10 }}>
                      {/* Sport & Status Micro-Meta Row */}
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          marginBottom: 2,
                        }}
                      >
                        <PortalIcon
                          icon={portal?.icon ?? event.sport}
                          color={accentColor}
                          size={12}
                        />
                        <Text
                          numberOfLines={1}
                          style={{
                            fontSize: 10.5,
                            fontWeight: '700',
                            textTransform: 'uppercase',
                            letterSpacing: 0.5,
                            color: accentColor,
                            marginLeft: 5,
                          }}
                        >
                          {portal?.shortName ?? event.sport}
                        </Text>
                        {event.highlight && (
                          <Star
                            size={10}
                            color={accentColor}
                            fill={accentColor}
                            style={{ marginLeft: 5 }}
                          />
                        )}
                        {isLive && (
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              marginLeft: 7,
                            }}
                          >
                            <View
                              style={{
                                width: 5,
                                height: 5,
                                borderRadius: 2.5,
                                backgroundColor: COLORS.live,
                                marginRight: 4,
                              }}
                            />
                            <Text
                              style={{
                                fontSize: 10,
                                fontWeight: '700',
                                color: COLORS.liveText,
                                textTransform: 'uppercase',
                                letterSpacing: 0.4,
                              }}
                            >
                              Live
                            </Text>
                          </View>
                        )}
                      </View>

                      {/* Crisp 14px Bold Title */}
                      <Text
                        numberOfLines={1}
                        style={{
                          fontSize: 14,
                          fontWeight: '700',
                          color: COLORS.text,
                        }}
                      >
                        {hidden ? event.spoilerSafeLabel : event.title}
                      </Text>

                      {/* 12px Muted Subtitle */}
                      <Text
                        numberOfLines={1}
                        style={{
                          fontSize: 12,
                          color: COLORS.textMuted,
                          marginTop: 1,
                        }}
                      >
                        {event.subtitle}
                      </Text>
                    </View>

                    {/* Right-Aligned ScorePill or Status Badge */}
                    {event.scoreOrResult ? (
                      <ScorePill
                        value={event.scoreOrResult}
                        live={isLive}
                        spoilerHidden={hidden}
                      />
                    ) : (
                      <Badge
                        variant={badgeProps.variant}
                        label={badgeProps.label}
                      />
                    )}
                  </Pressable>
                );
              })}
            </Card>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
