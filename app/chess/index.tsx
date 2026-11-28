import React, { useCallback } from 'react';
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
import { ArrowLeft, Star } from 'lucide-react-native';

import { chessPortal, type TodayEventStatus } from '@/portals';
import { useFavorites, usePreferences } from '@/store';
import { Badge, Card, EmptyState, PortalIcon, SpoilerText } from '@/ui';

function getStatusBadgeProps(status: TodayEventStatus): {
  variant: 'live' | 'upcoming' | 'finished';
  label: string;
} {
  switch (status) {
    case 'live':
      return { variant: 'live', label: 'En cours' };
    case 'upcoming':
      return { variant: 'upcoming', label: 'À venir' };
    case 'finished':
    default:
      return { variant: 'finished', label: 'Terminé' };
  }
}

export default function ChessPortalScreen() {
  const router = useRouter();
  const { isSpoilerHidden } = usePreferences();
  const { getFavoritesBySport, toggleFavorite, isFavorite } = useFavorites();

  const favorites = getFavoritesBySport(chessPortal.id);
  const spoilerHidden = isSpoilerHidden(chessPortal.id);

  const {
    data: summary,
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ['portal-summary', chessPortal.id, favorites.length],
    queryFn: () => chessPortal.fetchTodaySummary(favorites),
  });

  const handleRefresh = useCallback(() => {
    void refetch();
  }, [refetch]);

  const headerSubtitle = summary
    ? spoilerHidden
      ? summary.spoilerSafeHeadline
      : summary.headline
    : chessPortal.description;

  return (
    <SafeAreaView className="flex-1 bg-slate-950" edges={['top', 'left', 'right']}>
      {/* Top Navigation Bar */}
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-slate-800">
        <View className="flex-row items-center flex-1 mr-3">
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Retour"
            style={({ pressed }) => [pressed ? { opacity: 0.8 } : undefined]}
            className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 items-center justify-center mr-3"
          >
            <ArrowLeft size={20} color="#F8FAFC" />
          </Pressable>

          <View
            style={{ backgroundColor: `${chessPortal.accentColor}20` }}
            className="w-10 h-10 rounded-xl items-center justify-center mr-3"
          >
            <PortalIcon
              icon={chessPortal.icon}
              color={chessPortal.accentColor}
              size={22}
            />
          </View>

          <View className="flex-1">
            <Text className="text-lg font-bold text-slate-50" numberOfLines={1}>
              {chessPortal.name}
            </Text>
            <Text className="text-xs text-slate-400 mt-0.5" numberOfLines={1}>
              {headerSubtitle}
            </Text>
          </View>
        </View>

        <Badge
          variant="neutral"
          color={chessPortal.accentColor}
          label="Phase 1"
        />
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={handleRefresh}
            tintColor={chessPortal.accentColor}
          />
        }
      >
        {/* Favorites Section */}
        <View className="mb-6">
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-base font-semibold text-slate-100">
              Favoris Échecs
            </Text>
            <Badge
              variant="neutral"
              color={chessPortal.accentColor}
              label={String(favorites.length)}
            />
          </View>

          {favorites.length === 0 ? (
            <EmptyState
              title="Aucun favori Échecs"
              description="Ajoutez des joueurs ou tournois depuis l’onglet Recherche pour les retrouver ici."
              actionLabel="Rechercher"
              onAction={() => router.push('/(tabs)/search')}
            />
          ) : (
            <View className="flex-row flex-wrap gap-2">
              {favorites.map((fav) => {
                const favorited = isFavorite(fav.sport, fav.entityType, fav.entityId);
                return (
                  <Pressable
                    key={fav.id}
                    onPress={() => {
                      void toggleFavorite({
                        sport: fav.sport,
                        entityType: fav.entityType,
                        entityId: fav.entityId,
                        entityName: fav.entityName,
                        metadata: fav.metadata,
                      });
                    }}
                    style={({ pressed }) => [pressed ? { opacity: 0.8 } : undefined]}
                    className="flex-row items-center bg-slate-900 border border-slate-800 rounded-full px-3.5 py-2"
                  >
                    <Star
                      size={14}
                      color={chessPortal.accentColor}
                      fill={favorited ? chessPortal.accentColor : 'transparent'}
                      style={{ marginRight: 6 }}
                    />
                    <Text className="text-xs font-semibold text-slate-100">
                      {fav.entityName}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {/* Live / Today Events Section */}
        <View className="mb-6">
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-base font-semibold text-slate-100">
              Tournois & Rondes du jour
            </Text>
            {summary && summary.liveCount > 0 && (
              <Badge
                variant="live"
                label={`${summary.liveCount} en cours`}
              />
            )}
          </View>

          {isLoading && !summary ? (
            <Card className="items-center py-8">
              <ActivityIndicator size="small" color={chessPortal.accentColor} />
              <Text className="text-xs text-slate-400 mt-3">
                Chargement des tournois d’échecs...
              </Text>
            </Card>
          ) : !summary || summary.events.length === 0 ? (
            <EmptyState
              title="Aucun tournoi actif"
              description={
                summary?.headline ||
                'Consultez ultérieurement les super-tournois et le classement FIDE.'
              }
            />
          ) : (
            <View className="gap-3">
              {summary.events.map((event) => {
                const badgeProps = getStatusBadgeProps(event.status);
                return (
                  <Card
                    key={event.id}
                    accentColor={
                      event.highlight ? chessPortal.accentColor : undefined
                    }
                    onPress={
                      event.deepLink
                        ? () => router.push(event.deepLink as Href)
                        : undefined
                    }
                  >
                    <View className="flex-row items-center justify-between mb-1.5">
                      <Text
                        className="text-sm font-semibold text-slate-50 flex-1 mr-2"
                        numberOfLines={2}
                      >
                        {spoilerHidden ? event.spoilerSafeLabel : event.title}
                      </Text>
                      <Badge
                        variant={badgeProps.variant}
                        label={badgeProps.label}
                      />
                    </View>

                    <Text className="text-xs text-slate-400 mb-2">
                      {event.subtitle}
                    </Text>

                    {event.scoreOrResult ? (
                      <SpoilerText
                        text={event.scoreOrResult}
                        hidden={spoilerHidden}
                        className="text-xs font-semibold"
                      />
                    ) : (
                      <Text className="text-xs text-slate-500" numberOfLines={1}>
                        {event.spoilerSafeLabel}
                      </Text>
                    )}
                  </Card>
                );
              })}
            </View>
          )}
        </View>

        {/* Upcoming Native Features Footer Card */}
        <Card accentColor={chessPortal.accentColor}>
          <Text className="text-sm font-semibold text-purple-400 mb-1">
            Portail Échecs complet — Phase 5
          </Text>
          <Text className="text-xs text-slate-400 leading-relaxed">
            À venir : échiquier vectoriel PGN coup par coup, barre d’évaluation Stockfish en direct via Lichess, classement FIDE mensuel et fiches joueurs.
          </Text>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
