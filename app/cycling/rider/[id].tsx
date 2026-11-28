import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Award,
  Calendar,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  History,
  Share2,
  Trophy,
  Users,
} from 'lucide-react-native';

import {
  buildRaceDeepLink,
  buildRiderDeepLink,
  fetchRiderUnified,
  flagCodeToEmoji,
  formatRank,
} from '@/portals/cycling/api';
import { CategoryBadge, FollowCyclingButton } from '@/portals/cycling/components';
import type {
  CyclingRiderResult,
  CyclingRidersRaceMeta,
  CyclingSeasonSource,
  UnifiedRiderSeasonRow,
} from '@/portals/cycling/types';
import { EmptyState } from '@/ui';

type ResultsTab = 'season' | 'best';

const MAX_INITIAL_RESULTS = 25;

function paramStr(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0]?.trim() ?? '';
  return val?.trim() ?? '';
}

function formatDateShort(isoDate?: string | null): string {
  if (!isoDate) return '';
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatNumberSpaced(value?: number | null): string {
  if (value == null || !Number.isFinite(value)) return '0';
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function formatClassificationLabel(classification?: string | null): string | null {
  if (!classification) return null;
  switch (classification.toLowerCase()) {
    case 'gc':
      return 'Général';
    case 'stage':
      return 'Étape';
    case 'points':
      return 'Points';
    case 'mountain':
      return 'Montagne';
    case 'youth':
      return 'Jeune';
    default:
      return classification;
  }
}

function getRankBadgeStyle(rank: number): {
  bgClass: string;
  borderClass: string;
  textClass: string;
} {
  if (rank === 1) {
    return {
      bgClass: 'bg-amber-500/20',
      borderClass: 'border-amber-400/50',
      textClass: 'text-amber-300',
    };
  }
  if (rank === 2) {
    return {
      bgClass: 'bg-slate-300/20',
      borderClass: 'border-slate-300/40',
      textClass: 'text-slate-100',
    };
  }
  if (rank === 3) {
    return {
      bgClass: 'bg-orange-600/20',
      borderClass: 'border-orange-500/40',
      textClass: 'text-orange-300',
    };
  }
  return {
    bgClass: 'bg-slate-800',
    borderClass: 'border-slate-700',
    textClass: 'text-slate-300',
  };
}

interface ResultRowCardProps {
  result: CyclingRiderResult;
  raceCatalog: Record<string, CyclingRidersRaceMeta>;
  onPress: () => void;
  showDivider: boolean;
}

function ResultRowCard({
  result,
  raceCatalog,
  onPress,
  showDivider,
}: ResultRowCardProps) {
  const raceMeta = raceCatalog[result.race_id];
  const raceName = raceMeta?.name ?? result.race_id;
  const rankStyle = getRankBadgeStyle(result.rank);
  const classLabel = formatClassificationLabel(result.classification);
  const dateLabel = formatDateShort(result.date);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => (pressed ? { opacity: 0.75 } : undefined)}
      className={`flex-row items-center px-3.5 py-3 gap-3 ${
        showDivider ? 'border-b border-slate-800/70' : ''
      }`}
      accessibilityRole="button"
      accessibilityLabel={`${formatRank(result.rank)} ${raceName}`}
    >
      {/* Rank Badge */}
      <View
        className={`w-11 py-1 rounded-lg border items-center justify-center ${rankStyle.bgClass} ${rankStyle.borderClass}`}
      >
        <Text className={`text-xs font-bold ${rankStyle.textClass}`}>
          {formatRank(result.rank)}
        </Text>
      </View>

      {/* Race & Stage Details */}
      <View className="flex-1 min-w-0 gap-1">
        <View className="flex-row items-center gap-1.5">
          <Text
            className="text-sm font-semibold text-slate-100 shrink"
            numberOfLines={1}
          >
            {raceName}
          </Text>
          {raceMeta && (raceMeta.category || raceMeta.uci_class) ? (
            <CategoryBadge
              category={raceMeta.category}
              uciClass={raceMeta.uci_class}
              size="sm"
            />
          ) : null}
        </View>

        <View className="flex-row flex-wrap items-center gap-1.5">
          {result.label ? (
            <Text className="text-xs text-slate-300" numberOfLines={1}>
              {result.label}
            </Text>
          ) : null}

          {classLabel ? (
            <View className="rounded bg-slate-800 border border-slate-700/80 px-1.5 py-0.5">
              <Text className="text-[10px] font-semibold text-slate-300">
                {classLabel}
              </Text>
            </View>
          ) : null}

          {dateLabel ? (
            <Text className="text-[11px] text-slate-500">{dateLabel}</Text>
          ) : null}
        </View>
      </View>

      {/* UCI Points + Chevron */}
      <View className="flex-row items-center gap-1.5">
        {result.uci_points != null && result.uci_points > 0 ? (
          <View className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5">
            <Text className="text-[10px] font-bold font-mono text-emerald-300">
              +{result.uci_points} pts
            </Text>
          </View>
        ) : null}
        <ChevronRight size={15} color="#64748B" />
      </View>
    </Pressable>
  );
}

export default function CyclingRiderScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string; season?: string }>();

  const riderId = paramStr(params.id);
  const seasonRaw = paramStr(params.season);
  const parsedSeason = seasonRaw ? Number(seasonRaw) : undefined;
  const season =
    parsedSeason != null && Number.isFinite(parsedSeason) ? parsedSeason : undefined;

  const [resultsTab, setResultsTab] = useState<ResultsTab>('season');
  const [showAllResults, setShowAllResults] = useState(false);
  const [expandedSeasons, setExpandedSeasons] = useState<Record<number, boolean>>({});

  const riderQuery = useQuery({
    queryKey: ['cycling', 'rider', riderId, season ?? 'current'],
    queryFn: () => fetchRiderUnified(riderId, { season }),
    enabled: riderId.length > 0,
    staleTime: 10 * 60 * 1000,
  });

  const profile = riderQuery.data;

  const sortedCareerSeasons = useMemo<UnifiedRiderSeasonRow[]>(() => {
    if (!profile?.careerSeasons) return [];
    return [...profile.careerSeasons].sort((a, b) => b.season - a.season);
  }, [profile?.careerSeasons]);

  const hasBestResults = (profile?.bestResults?.length ?? 0) > 0;
  const activeResultsTab: ResultsTab =
    resultsTab === 'best' && hasBestResults ? 'best' : 'season';

  const displayedResults = useMemo<CyclingRiderResult[]>(() => {
    if (!profile) return [];
    return activeResultsTab === 'best'
      ? profile.bestResults
      : profile.currentResults;
  }, [activeResultsTab, profile]);

  const visibleResults = showAllResults
    ? displayedResults
    : displayedResults.slice(0, MAX_INITIAL_RESULTS);
  const hasMoreResults =
    !showAllResults && displayedResults.length > MAX_INITIAL_RESULTS;

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/cycling' as Href);
    }
  };

  const handleShare = async () => {
    if (!riderId) return;
    const relativeLink = buildRiderDeepLink(riderId, {
      season: profile?.currentSeason ?? season,
    });
    const deepLink = `sporthub://${relativeLink.replace(/^\//, '')}`;
    const title = profile?.name ?? 'Fiche Coureur';
    try {
      await Share.share({
        title,
        message: `${title}\n${deepLink}`,
        url: deepLink,
      });
    } catch {
      // Share dismissed
    }
  };

  const handleOpenRace = (
    raceId: string,
    targetSeason: number,
    stageNumber?: number | null,
    targetSource?: CyclingSeasonSource,
  ) => {
    const link = buildRaceDeepLink(raceId, {
      season: targetSeason,
      source: targetSource,
      stage: stageNumber ?? 'final',
    });
    router.push(link as Href);
  };

  const toggleSeasonExpanded = (seasonYear: number) => {
    setExpandedSeasons((prev) => ({
      ...prev,
      [seasonYear]: !prev[seasonYear],
    }));
  };

  const flagEmoji = flagCodeToEmoji(profile?.flag ?? profile?.nationality);
  const birthDateLabel = formatDateShort(profile?.birthDate);

  const kpiTiles = useMemo(() => {
    const stats = profile?.currentStats ?? {};
    return [
      { label: 'Victoires', value: stats.wins ?? 0, highlight: (stats.wins ?? 0) > 0 },
      { label: 'Podiums', value: stats.podiums ?? 0, highlight: false },
      { label: 'Top 10', value: stats.top10 ?? 0, highlight: false },
      { label: 'Jours', value: stats.race_days ?? 0, highlight: false },
      { label: 'Général', value: stats.gc_wins ?? 0, highlight: (stats.gc_wins ?? 0) > 0 },
      { label: 'Courses', value: stats.races ?? 0, highlight: false },
    ];
  }, [profile?.currentStats]);

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-950">
      {/* Top Bar */}
      <View className="flex-row items-center gap-1.5 px-3 py-2.5 border-b border-slate-800/80 bg-slate-950">
        <Pressable
          onPress={handleBack}
          style={({ pressed }) => (pressed ? { opacity: 0.7 } : undefined)}
          className="w-9 h-9 rounded-full bg-slate-900 border border-slate-800 items-center justify-center"
          accessibilityRole="button"
          accessibilityLabel="Retour"
        >
          <ArrowLeft size={18} color="#F8FAFC" />
        </Pressable>

        <Text
          className="flex-1 text-sm font-bold text-slate-100 mx-1"
          numberOfLines={1}
        >
          {profile?.name ?? 'Fiche Coureur'}
        </Text>

        {profile ? (
          <FollowCyclingButton
            entityType="rider"
            entityId={profile.id}
            entityName={profile.name}
            compact
          />
        ) : null}

        <Pressable
          onPress={() => void handleShare()}
          style={({ pressed }) => (pressed ? { opacity: 0.7 } : undefined)}
          className="w-9 h-9 rounded-full bg-slate-900 border border-slate-800 items-center justify-center"
          accessibilityRole="button"
          accessibilityLabel="Partager"
        >
          <Share2 size={17} color="#F8FAFC" />
        </Pressable>
      </View>

      {riderQuery.isLoading ? (
        <View className="flex-1 items-center justify-center gap-3">
          <ActivityIndicator size="large" color="#F59E0B" />
          <Text className="text-sm text-slate-400">Chargement du coureur…</Text>
        </View>
      ) : !profile ? (
        <View className="flex-1 justify-center px-4">
          <EmptyState
            title="Coureur introuvable"
            description="Impossible de charger le profil de ce coureur cycliste."
            actionLabel="Réessayer"
            onAction={() => void riderQuery.refetch()}
          />
        </View>
      ) : (
        <ScrollView
          className="flex-1"
          contentContainerClassName="px-4 py-4 pb-12 gap-4"
          refreshControl={
            <RefreshControl
              refreshing={riderQuery.isRefetching}
              onRefresh={() => void riderQuery.refetch()}
              tintColor="#F59E0B"
            />
          }
        >
          {/* Hero Card */}
          <View className="rounded-2xl border border-slate-800 bg-slate-900 p-4 gap-3">
            <View className="flex-row items-start justify-between gap-3">
              <View className="flex-1 flex-row items-center gap-3 min-w-0">
                <View className="w-12 h-12 rounded-2xl bg-slate-950 border border-slate-800 items-center justify-center">
                  <Text className="text-2xl">{flagEmoji}</Text>
                </View>

                <View className="flex-1 min-w-0">
                  <View className="flex-row items-center gap-2">
                    <Text
                      className="text-lg font-bold text-slate-50 shrink"
                      numberOfLines={2}
                    >
                      {profile.name}
                    </Text>
                    {profile.isFrench ? (
                      <View className="rounded-md bg-indigo-500/20 border border-indigo-400/40 px-1.5 py-0.5">
                        <Text className="text-[10px] font-bold text-indigo-300">
                          FR
                        </Text>
                      </View>
                    ) : profile.nationality ? (
                      <View className="rounded-md bg-slate-800 border border-slate-700 px-1.5 py-0.5">
                        <Text className="text-[10px] font-bold text-slate-300">
                          {profile.nationality.toUpperCase()}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {profile.team ? (
                    <View className="flex-row items-center gap-1.5 mt-1">
                      <Users size={12} color="#94A3B8" />
                      <Text
                        className="text-xs font-medium text-slate-300 flex-1"
                        numberOfLines={1}
                      >
                        {profile.team}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </View>

            {/* Age, Birth Date & UCI Ranking Badges */}
            <View className="flex-row flex-wrap items-center gap-2">
              {profile.uciRank != null && (
                <View className="flex-row items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1">
                  <Award size={13} color="#FBBF24" />
                  <Text className="text-xs font-bold text-amber-300">
                    UCI #{profile.uciRank}
                  </Text>
                  {profile.uciPoints != null && (
                    <Text className="text-xs font-mono text-amber-200/90">
                      · {formatNumberSpaced(profile.uciPoints)} pts
                    </Text>
                  )}
                </View>
              )}

              {(profile.age != null || birthDateLabel) && (
                <View className="flex-row items-center gap-1.5 rounded-full border border-slate-800 bg-slate-950/70 px-3 py-1">
                  <Calendar size={12} color="#94A3B8" />
                  <Text className="text-xs text-slate-300">
                    {profile.age != null ? `${profile.age} ans` : ''}
                    {profile.age != null && birthDateLabel ? ' · ' : ''}
                    {birthDateLabel ? `Né le ${birthDateLabel}` : ''}
                  </Text>
                </View>
              )}
            </View>
          </View>

          {/* Season KPIs Grid */}
          <View className="gap-2">
            <View className="flex-row items-center gap-2 px-0.5">
              <Trophy size={14} color="#F59E0B" />
              <Text className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Saison {profile.currentSeason}
              </Text>
            </View>

            <View className="flex-row flex-wrap -mx-1">
              {kpiTiles.map((tile) => (
                <View key={tile.label} className="w-1/3 p-1">
                  <View
                    className={`rounded-xl border px-3 py-2.5 items-center ${
                      tile.highlight
                        ? 'border-amber-500/35 bg-amber-500/10'
                        : 'border-slate-800 bg-slate-900'
                    }`}
                  >
                    <Text
                      className={`text-lg font-bold font-mono ${
                        tile.highlight ? 'text-amber-300' : 'text-slate-100'
                      }`}
                    >
                      {tile.value}
                    </Text>
                    <Text className="text-[11px] font-medium text-slate-400 mt-0.5">
                      {tile.label}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* Season Results Section */}
          <View className="gap-2.5">
            {hasBestResults ? (
              <View className="flex-row rounded-xl border border-slate-800 bg-slate-900 p-1 gap-1">
                <Pressable
                  onPress={() => {
                    setResultsTab('season');
                    setShowAllResults(false);
                  }}
                  style={({ pressed }) => (pressed ? { opacity: 0.85 } : undefined)}
                  className={`flex-1 rounded-lg py-2 px-2 items-center ${
                    activeResultsTab === 'season' ? 'bg-slate-100' : 'bg-transparent'
                  }`}
                  accessibilityRole="button"
                >
                  <Text
                    className={`text-xs font-bold ${
                      activeResultsTab === 'season'
                        ? 'text-slate-950'
                        : 'text-slate-400'
                    }`}
                    numberOfLines={1}
                  >
                    Résultats {profile.currentSeason} ({profile.currentResults.length})
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setResultsTab('best');
                    setShowAllResults(false);
                  }}
                  style={({ pressed }) => (pressed ? { opacity: 0.85 } : undefined)}
                  className={`flex-1 rounded-lg py-2 px-2 items-center ${
                    activeResultsTab === 'best' ? 'bg-slate-100' : 'bg-transparent'
                  }`}
                  accessibilityRole="button"
                >
                  <Text
                    className={`text-xs font-bold ${
                      activeResultsTab === 'best'
                        ? 'text-slate-950'
                        : 'text-slate-400'
                    }`}
                    numberOfLines={1}
                  >
                    Meilleurs résultats UCI ({profile.bestResults.length})
                  </Text>
                </Pressable>
              </View>
            ) : (
              <Text className="text-xs font-bold uppercase tracking-wider text-slate-400 px-0.5">
                Résultats {profile.currentSeason}
              </Text>
            )}

            {visibleResults.length > 0 ? (
              <View className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden">
                {visibleResults.map((res, idx) => (
                  <ResultRowCard
                    key={`${activeResultsTab}-${res.race_id}-${res.stage_number ?? 'final'}-${res.classification ?? 'res'}-${idx}`}
                    result={res}
                    raceCatalog={profile.raceCatalog}
                    showDivider={idx < visibleResults.length - 1}
                    onPress={() =>
                      handleOpenRace(
                        res.race_id,
                        profile.currentSeason,
                        res.stage_number,
                      )
                    }
                  />
                ))}

                {hasMoreResults && (
                  <Pressable
                    onPress={() => setShowAllResults(true)}
                    style={({ pressed }) => (pressed ? { opacity: 0.75 } : undefined)}
                    className="border-t border-slate-800 bg-slate-950/40 py-3 items-center"
                    accessibilityRole="button"
                  >
                    <Text className="text-xs font-semibold text-amber-400">
                      Voir tout ({displayedResults.length})
                    </Text>
                  </Pressable>
                )}
              </View>
            ) : (
              <View className="rounded-2xl border border-slate-800 bg-slate-900 p-5 items-center">
                <Text className="text-sm text-slate-400">
                  Aucun résultat enregistré pour cette saison.
                </Text>
              </View>
            )}
          </View>

          {/* Multi-Season Career History Section */}
          {sortedCareerSeasons.length > 0 && (
            <View className="gap-2.5">
              <View className="flex-row items-center gap-2 px-0.5">
                <History size={14} color="#94A3B8" />
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Historique carrière ({sortedCareerSeasons.length}{' '}
                  {sortedCareerSeasons.length > 1 ? 'saisons' : 'saison'})
                </Text>
              </View>

              <View className="gap-2.5">
                {sortedCareerSeasons.map((seasonRow) => {
                  const hasSeasonResults = seasonRow.results.length > 0;
                  const isExpanded = Boolean(expandedSeasons[seasonRow.season]);
                  const wins = seasonRow.stats.wins ?? 0;
                  const podiums = seasonRow.stats.podiums ?? 0;
                  const top10 = seasonRow.stats.top10 ?? 0;

                  const headerContent = (
                    <View className="p-3.5 gap-2">
                      <View className="flex-row items-center justify-between gap-2">
                        <View className="flex-row items-center gap-2 flex-1 min-w-0">
                          <View className="rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-1">
                            <Text className="text-xs font-bold font-mono text-slate-100">
                              {seasonRow.season}
                            </Text>
                          </View>

                          <Text
                            className="text-sm font-semibold text-slate-200 flex-1"
                            numberOfLines={1}
                          >
                            {seasonRow.team || 'Équipe non renseignée'}
                          </Text>
                        </View>

                        <View className="flex-row items-center gap-2">
                          {seasonRow.uci_rank != null && (
                            <View className="rounded-full bg-amber-500/15 border border-amber-500/35 px-2 py-0.5">
                              <Text className="text-[11px] font-bold text-amber-300">
                                UCI #{seasonRow.uci_rank}
                              </Text>
                            </View>
                          )}

                          {hasSeasonResults ? (
                            isExpanded ? (
                              <ChevronUp size={16} color="#94A3B8" />
                            ) : (
                              <ChevronDown size={16} color="#94A3B8" />
                            )
                          ) : null}
                        </View>
                      </View>

                      <View className="flex-row flex-wrap items-center gap-1.5">
                        <View
                          className={`rounded-md border px-2 py-0.5 ${
                            wins > 0
                              ? 'bg-amber-500/15 border-amber-500/35'
                              : 'bg-slate-950/60 border-slate-800'
                          }`}
                        >
                          <Text
                            className={`text-[11px] font-semibold ${
                              wins > 0 ? 'text-amber-300' : 'text-slate-400'
                            }`}
                          >
                            {wins} {wins > 1 ? 'victoires' : 'victoire'}
                          </Text>
                        </View>

                        <View className="rounded-md border border-slate-800 bg-slate-950/60 px-2 py-0.5">
                          <Text className="text-[11px] font-semibold text-slate-300">
                            {podiums} {podiums > 1 ? 'podiums' : 'podium'}
                          </Text>
                        </View>

                        <View className="rounded-md border border-slate-800 bg-slate-950/60 px-2 py-0.5">
                          <Text className="text-[11px] font-semibold text-slate-300">
                            {top10} Top 10
                          </Text>
                        </View>

                        {hasSeasonResults && (
                          <Text className="text-[11px] text-slate-500 ml-auto">
                            {seasonRow.results.length}{' '}
                            {seasonRow.results.length > 1 ? 'résultats' : 'résultat'}
                          </Text>
                        )}
                      </View>
                    </View>
                  );

                  return (
                    <View
                      key={`career-${seasonRow.season}`}
                      className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden"
                    >
                      {hasSeasonResults ? (
                        <Pressable
                          onPress={() => toggleSeasonExpanded(seasonRow.season)}
                          style={({ pressed }) =>
                            pressed ? { opacity: 0.8 } : undefined
                          }
                          accessibilityRole="button"
                          accessibilityLabel={`Saison ${seasonRow.season}`}
                        >
                          {headerContent}
                        </Pressable>
                      ) : (
                        headerContent
                      )}

                      {hasSeasonResults && isExpanded && (
                        <View className="border-t border-slate-800 bg-slate-950/35">
                          {seasonRow.results.map((res, idx) => (
                            <ResultRowCard
                              key={`career-res-${seasonRow.season}-${res.race_id}-${res.stage_number ?? 'final'}-${idx}`}
                              result={res}
                              raceCatalog={profile.raceCatalog}
                              showDivider={idx < seasonRow.results.length - 1}
                              onPress={() =>
                                handleOpenRace(
                                  res.race_id,
                                  seasonRow.season,
                                  res.stage_number,
                                  seasonRow.source,
                                )
                              }
                            />
                          ))}
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
