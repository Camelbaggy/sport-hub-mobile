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
  Award,
  Calendar,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Share2,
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
import {
  COLORS,
  Card,
  EmptyState,
  RADIUS,
  ScreenHeader,
  SectionHeader,
  TABULAR_NUMS,
  TabsBar,
  type TabBarItem,
} from '@/ui';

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

function RiderResultRankPill({ rank }: { rank: number }) {
  if (rank === 1 || rank === 2 || rank === 3) {
    const bg =
      rank === 1 ? COLORS.gold : rank === 2 ? COLORS.silver : COLORS.bronze;
    return (
      <View style={{ width: 38, alignItems: 'center' }}>
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: bg,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text
            style={[
              TABULAR_NUMS,
              { fontSize: 12, fontWeight: '800', color: COLORS.onBright },
            ]}
          >
            {rank}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View
      style={{
        width: 38,
        paddingVertical: 3,
        borderRadius: 7,
        backgroundColor: COLORS.surfaceElevated,
        borderWidth: 1,
        borderColor: COLORS.border,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        style={[
          TABULAR_NUMS,
          { fontSize: 11.5, fontWeight: '700', color: COLORS.textSecondary },
        ]}
      >
        {formatRank(rank)}
      </Text>
    </View>
  );
}

interface ResultRowCardProps {
  result: CyclingRiderResult;
  raceCatalog: Record<string, CyclingRidersRaceMeta>;
  onPress: () => void;
  showDivider: boolean;
  index: number;
}

function ResultRowCard({
  result,
  raceCatalog,
  onPress,
  showDivider,
  index,
}: ResultRowCardProps) {
  const raceMeta = raceCatalog[result.race_id];
  const raceName = raceMeta?.name ?? result.race_id;
  const classLabel = formatClassificationLabel(result.classification);
  const dateLabel = formatDateShort(result.date);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 11,
        paddingVertical: 9.5,
        gap: 10,
        backgroundColor: pressed
          ? COLORS.surfaceHover
          : index % 2 === 1
            ? COLORS.zebra
            : 'transparent',
        borderBottomWidth: showDivider ? 1 : 0,
        borderBottomColor: COLORS.borderSubtle,
      })}
      accessibilityRole="button"
      accessibilityLabel={`${formatRank(result.rank)} ${raceName}`}
    >
      {/* Rank Badge */}
      <RiderResultRankPill rank={result.rank} />

      {/* Race & Stage Details */}
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text
            style={{
              fontSize: 13.5,
              fontWeight: '700',
              color: COLORS.text,
              flexShrink: 1,
            }}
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

        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 6,
          }}
        >
          {result.label ? (
            <Text
              style={{ fontSize: 11.5, color: COLORS.textSecondary }}
              numberOfLines={1}
            >
              {result.label}
            </Text>
          ) : null}

          {classLabel ? (
            <View
              style={{
                borderRadius: 5,
                backgroundColor: COLORS.surfaceElevated,
                borderWidth: 1,
                borderColor: COLORS.border,
                paddingHorizontal: 5,
                paddingVertical: 1,
              }}
            >
              <Text
                style={{
                  fontSize: 10,
                  fontWeight: '700',
                  color: COLORS.textSecondary,
                }}
              >
                {classLabel}
              </Text>
            </View>
          ) : null}

          {dateLabel ? (
            <Text
              style={[
                TABULAR_NUMS,
                { fontSize: 11, color: COLORS.textMuted },
              ]}
            >
              {dateLabel}
            </Text>
          ) : null}
        </View>
      </View>

      {/* UCI Points + Chevron */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        {result.uci_points != null && result.uci_points > 0 ? (
          <View
            style={{
              borderRadius: 6,
              backgroundColor: COLORS.winSoft,
              borderWidth: 1,
              borderColor: 'rgba(16, 185, 129, 0.38)',
              paddingHorizontal: 6,
              paddingVertical: 2,
            }}
          >
            <Text
              style={[
                TABULAR_NUMS,
                { fontSize: 10.5, fontWeight: '700', color: COLORS.winText },
              ]}
            >
              +{result.uci_points}
            </Text>
          </View>
        ) : null}
        <ChevronRight size={15} color={COLORS.placeholder} />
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

  const resultsTabItems = useMemo<TabBarItem<ResultsTab>[]>(() => {
    if (!profile) return [];
    return [
      {
        key: 'season',
        label: `Résultats ${profile.currentSeason}`,
        badge: profile.currentResults.length,
      },
      {
        key: 'best',
        label: 'Meilleurs UCI',
        badge: profile.bestResults.length,
      },
    ];
  }, [profile]);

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

  const accentColor = profile?.isFrench ? COLORS.french : COLORS.cycling;

  return (
    <SafeAreaView
      edges={['top']}
      style={{ flex: 1, backgroundColor: COLORS.bg }}
    >
      {/* Compact Header with Follow & Share */}
      <ScreenHeader
        title={profile?.name ?? 'Fiche Coureur'}
        onBack={handleBack}
        accentColor={accentColor}
        rightSlot={
          <>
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
              style={({ pressed }) => ({
                width: 34,
                height: 34,
                borderRadius: RADIUS.md,
                backgroundColor: pressed
                  ? COLORS.surfaceElevated
                  : COLORS.surface,
                borderWidth: 1,
                borderColor: COLORS.border,
                alignItems: 'center',
                justifyContent: 'center',
              })}
              accessibilityRole="button"
              accessibilityLabel="Partager"
            >
              <Share2 size={16} color={COLORS.text} />
            </Pressable>
          </>
        }
      />

      {riderQuery.isLoading ? (
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
          }}
        >
          <ActivityIndicator size="large" color={COLORS.cycling} />
          <Text style={{ fontSize: 13, color: COLORS.textMuted }}>
            Chargement du coureur…
          </Text>
        </View>
      ) : !profile ? (
        <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 14 }}>
          <EmptyState
            title="Coureur introuvable"
            description="Impossible de charger le profil de ce coureur cycliste."
            actionLabel="Réessayer"
            onAction={() => void riderQuery.refetch()}
          />
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 14, paddingBottom: 42, gap: 16 }}
          refreshControl={
            <RefreshControl
              refreshing={riderQuery.isRefetching}
              onRefresh={() => void riderQuery.refetch()}
              tintColor={COLORS.cycling}
            />
          }
        >
          {/* Hero Card */}
          <Card
            accentColor={accentColor}
            highlightFrench={Boolean(profile.isFrench)}
            style={{ gap: 11 }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: RADIUS.tile,
                  backgroundColor: COLORS.surfaceInset,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontSize: 24 }}>{flagEmoji}</Text>
              </View>

              <View style={{ flex: 1, minWidth: 0 }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 7,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 18,
                      fontWeight: '800',
                      color: COLORS.text,
                      letterSpacing: -0.3,
                      flexShrink: 1,
                    }}
                    numberOfLines={2}
                  >
                    {profile.name}
                  </Text>
                  {profile.isFrench ? (
                    <View
                      style={{
                        borderRadius: 5,
                        backgroundColor: COLORS.frenchSoft,
                        borderWidth: 1,
                        borderColor: 'rgba(96, 165, 250, 0.40)',
                        paddingHorizontal: 6,
                        paddingVertical: 2,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: '800',
                          color: COLORS.french,
                        }}
                      >
                        FR
                      </Text>
                    </View>
                  ) : profile.nationality ? (
                    <View
                      style={{
                        borderRadius: 5,
                        backgroundColor: COLORS.surfaceElevated,
                        borderWidth: 1,
                        borderColor: COLORS.border,
                        paddingHorizontal: 6,
                        paddingVertical: 2,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: '700',
                          color: COLORS.textSecondary,
                        }}
                      >
                        {profile.nationality.toUpperCase()}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {profile.team ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      marginTop: 3,
                    }}
                  >
                    <Users size={12} color={COLORS.textMuted} />
                    <Text
                      style={{
                        fontSize: 12.5,
                        fontWeight: '600',
                        color: COLORS.textSecondary,
                        flex: 1,
                      }}
                      numberOfLines={1}
                    >
                      {profile.team}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>

            {/* Age, Birth Date & UCI Ranking Badges */}
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 7,
              }}
            >
              {profile.uciRank != null && (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    borderRadius: RADIUS.pill,
                    borderWidth: 1,
                    borderColor: 'rgba(245, 158, 11, 0.42)',
                    backgroundColor: COLORS.warnSoft,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}
                >
                  <Award size={13} color={COLORS.warnText} />
                  <Text
                    style={[
                      TABULAR_NUMS,
                      {
                        fontSize: 12,
                        fontWeight: '700',
                        color: COLORS.warnText,
                      },
                    ]}
                  >
                    UCI #{profile.uciRank}
                  </Text>
                  {profile.uciPoints != null && (
                    <Text
                      style={[
                        TABULAR_NUMS,
                        {
                          fontSize: 12,
                          fontWeight: '600',
                          color: COLORS.text,
                        },
                      ]}
                    >
                      · {formatNumberSpaced(profile.uciPoints)} pts
                    </Text>
                  )}
                </View>
              )}

              {(profile.age != null || birthDateLabel) && (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    borderRadius: RADIUS.pill,
                    borderWidth: 1,
                    borderColor: COLORS.border,
                    backgroundColor: COLORS.surfaceInset,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}
                >
                  <Calendar size={12} color={COLORS.textMuted} />
                  <Text
                    style={[
                      TABULAR_NUMS,
                      { fontSize: 12, color: COLORS.textSecondary },
                    ]}
                  >
                    {profile.age != null ? `${profile.age} ans` : ''}
                    {profile.age != null && birthDateLabel ? ' · ' : ''}
                    {birthDateLabel ? `Né le ${birthDateLabel}` : ''}
                  </Text>
                </View>
              )}
            </View>
          </Card>

          {/* Season KPIs Grid */}
          <View>
            <SectionHeader
              title={`Saison ${profile.currentSeason}`}
              accentColor={COLORS.cycling}
            />

            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                marginHorizontal: -4,
              }}
            >
              {kpiTiles.map((tile) => (
                <View
                  key={tile.label}
                  style={{ width: '33.333%', padding: 4 }}
                >
                  <View
                    style={{
                      borderRadius: RADIUS.tile,
                      borderWidth: 1,
                      paddingHorizontal: 8,
                      paddingVertical: 10,
                      alignItems: 'center',
                      backgroundColor: tile.highlight
                        ? COLORS.warnSoft
                        : COLORS.surface,
                      borderColor: tile.highlight
                        ? 'rgba(245, 158, 11, 0.42)'
                        : COLORS.border,
                    }}
                  >
                    <Text
                      style={[
                        TABULAR_NUMS,
                        {
                          fontSize: 20,
                          fontWeight: '800',
                          color: tile.highlight
                            ? COLORS.warnText
                            : COLORS.text,
                        },
                      ]}
                    >
                      {tile.value}
                    </Text>
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '600',
                        color: COLORS.textMuted,
                        marginTop: 2,
                      }}
                    >
                      {tile.label}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* Season Results Section */}
          <View style={{ gap: 10 }}>
            {hasBestResults ? (
              <View
                style={{
                  marginHorizontal: -14,
                }}
              >
                <TabsBar
                  tabs={resultsTabItems}
                  activeKey={activeResultsTab}
                  onChange={(key) => {
                    setResultsTab(key);
                    setShowAllResults(false);
                  }}
                  accentColor={COLORS.cycling}
                />
              </View>
            ) : (
              <SectionHeader
                title={`Résultats ${profile.currentSeason}`}
                accentColor={COLORS.cycling}
                style={{ marginBottom: 0 }}
              />
            )}

            {visibleResults.length > 0 ? (
              <View
                style={{
                  borderRadius: RADIUS.tile,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                  backgroundColor: COLORS.surface,
                  overflow: 'hidden',
                }}
              >
                {visibleResults.map((res, idx) => (
                  <ResultRowCard
                    key={`${activeResultsTab}-${res.race_id}-${res.stage_number ?? 'final'}-${res.classification ?? 'res'}-${idx}`}
                    result={res}
                    raceCatalog={profile.raceCatalog}
                    showDivider={idx < visibleResults.length - 1}
                    index={idx}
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
                    style={({ pressed }) => ({
                      borderTopWidth: 1,
                      borderTopColor: COLORS.border,
                      backgroundColor: pressed
                        ? COLORS.surfaceHover
                        : COLORS.surfaceInset,
                      paddingVertical: 11,
                      alignItems: 'center',
                    })}
                    accessibilityRole="button"
                  >
                    <Text
                      style={[
                        TABULAR_NUMS,
                        {
                          fontSize: 12,
                          fontWeight: '700',
                          color: COLORS.cycling,
                        },
                      ]}
                    >
                      Voir tout ({displayedResults.length})
                    </Text>
                  </Pressable>
                )}
              </View>
            ) : (
              <View
                style={{
                  borderRadius: RADIUS.tile,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                  backgroundColor: COLORS.surface,
                  padding: 20,
                  alignItems: 'center',
                }}
              >
                <Text style={{ fontSize: 13, color: COLORS.textMuted }}>
                  Aucun résultat enregistré pour cette saison.
                </Text>
              </View>
            )}
          </View>

          {/* Multi-Season Career History Section */}
          {sortedCareerSeasons.length > 0 && (
            <View>
              <SectionHeader
                title={`Historique carrière (${sortedCareerSeasons.length} ${
                  sortedCareerSeasons.length > 1 ? 'saisons' : 'saison'
                })`}
                accentColor={COLORS.textMuted}
              />

              <View
                style={{
                  borderRadius: RADIUS.tile,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                  backgroundColor: COLORS.surface,
                  overflow: 'hidden',
                }}
              >
                {sortedCareerSeasons.map((seasonRow, seasonIdx) => {
                  const hasSeasonResults = seasonRow.results.length > 0;
                  const isExpanded = Boolean(expandedSeasons[seasonRow.season]);
                  const wins = seasonRow.stats.wins ?? 0;
                  const podiums = seasonRow.stats.podiums ?? 0;
                  const top10 = seasonRow.stats.top10 ?? 0;
                  const isLastSeason =
                    seasonIdx === sortedCareerSeasons.length - 1;

                  const headerContent = (
                    <View style={{ padding: 12, gap: 7 }}>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 8,
                            flex: 1,
                            minWidth: 0,
                          }}
                        >
                          <View
                            style={{
                              borderRadius: 7,
                              backgroundColor: COLORS.surfaceElevated,
                              borderWidth: 1,
                              borderColor: COLORS.border,
                              paddingHorizontal: 8,
                              paddingVertical: 3,
                            }}
                          >
                            <Text
                              style={[
                                TABULAR_NUMS,
                                {
                                  fontSize: 12,
                                  fontWeight: '800',
                                  color: COLORS.text,
                                },
                              ]}
                            >
                              {seasonRow.season}
                            </Text>
                          </View>

                          <Text
                            style={{
                              fontSize: 13.5,
                              fontWeight: '600',
                              color: COLORS.text,
                              flex: 1,
                            }}
                            numberOfLines={1}
                          >
                            {seasonRow.team || 'Équipe non renseignée'}
                          </Text>
                        </View>

                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 7,
                          }}
                        >
                          {seasonRow.uci_rank != null && (
                            <View
                              style={{
                                borderRadius: RADIUS.pill,
                                backgroundColor: COLORS.warnSoft,
                                borderWidth: 1,
                                borderColor: 'rgba(245, 158, 11, 0.38)',
                                paddingHorizontal: 8,
                                paddingVertical: 2,
                              }}
                            >
                              <Text
                                style={[
                                  TABULAR_NUMS,
                                  {
                                    fontSize: 11,
                                    fontWeight: '700',
                                    color: COLORS.warnText,
                                  },
                                ]}
                              >
                                UCI #{seasonRow.uci_rank}
                              </Text>
                            </View>
                          )}

                          {hasSeasonResults ? (
                            isExpanded ? (
                              <ChevronUp size={16} color={COLORS.textMuted} />
                            ) : (
                              <ChevronDown size={16} color={COLORS.textMuted} />
                            )
                          ) : null}
                        </View>
                      </View>

                      <View
                        style={{
                          flexDirection: 'row',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          gap: 6,
                        }}
                      >
                        <View
                          style={{
                            borderRadius: 6,
                            borderWidth: 1,
                            paddingHorizontal: 7,
                            paddingVertical: 2,
                            backgroundColor:
                              wins > 0 ? COLORS.warnSoft : COLORS.surfaceInset,
                            borderColor:
                              wins > 0
                                ? 'rgba(245, 158, 11, 0.38)'
                                : COLORS.border,
                          }}
                        >
                          <Text
                            style={[
                              TABULAR_NUMS,
                              {
                                fontSize: 11,
                                fontWeight: '700',
                                color:
                                  wins > 0 ? COLORS.warnText : COLORS.textMuted,
                              },
                            ]}
                          >
                            {wins} {wins > 1 ? 'victoires' : 'victoire'}
                          </Text>
                        </View>

                        <View
                          style={{
                            borderRadius: 6,
                            borderWidth: 1,
                            borderColor: COLORS.border,
                            backgroundColor: COLORS.surfaceInset,
                            paddingHorizontal: 7,
                            paddingVertical: 2,
                          }}
                        >
                          <Text
                            style={[
                              TABULAR_NUMS,
                              {
                                fontSize: 11,
                                fontWeight: '600',
                                color: COLORS.textSecondary,
                              },
                            ]}
                          >
                            {podiums} {podiums > 1 ? 'podiums' : 'podium'}
                          </Text>
                        </View>

                        <View
                          style={{
                            borderRadius: 6,
                            borderWidth: 1,
                            borderColor: COLORS.border,
                            backgroundColor: COLORS.surfaceInset,
                            paddingHorizontal: 7,
                            paddingVertical: 2,
                          }}
                        >
                          <Text
                            style={[
                              TABULAR_NUMS,
                              {
                                fontSize: 11,
                                fontWeight: '600',
                                color: COLORS.textSecondary,
                              },
                            ]}
                          >
                            {top10} Top 10
                          </Text>
                        </View>

                        {hasSeasonResults && (
                          <Text
                            style={[
                              TABULAR_NUMS,
                              {
                                fontSize: 11,
                                color: COLORS.textMuted,
                                marginLeft: 'auto',
                              },
                            ]}
                          >
                            {seasonRow.results.length}{' '}
                            {seasonRow.results.length > 1
                              ? 'résultats'
                              : 'résultat'}
                          </Text>
                        )}
                      </View>
                    </View>
                  );

                  return (
                    <View
                      key={`career-${seasonRow.season}`}
                      style={{
                        borderBottomWidth: isLastSeason ? 0 : 1,
                        borderBottomColor: COLORS.borderSubtle,
                      }}
                    >
                      {hasSeasonResults ? (
                        <Pressable
                          onPress={() => toggleSeasonExpanded(seasonRow.season)}
                          style={({ pressed }) => ({
                            backgroundColor: pressed
                              ? COLORS.surfaceHover
                              : 'transparent',
                          })}
                          accessibilityRole="button"
                          accessibilityLabel={`Saison ${seasonRow.season}`}
                        >
                          {headerContent}
                        </Pressable>
                      ) : (
                        headerContent
                      )}

                      {hasSeasonResults && isExpanded && (
                        <View
                          style={{
                            borderTopWidth: 1,
                            borderTopColor: COLORS.borderSubtle,
                            backgroundColor: COLORS.surfaceInset,
                          }}
                        >
                          {seasonRow.results.map((res, idx) => (
                            <ResultRowCard
                              key={`career-res-${seasonRow.season}-${res.race_id}-${res.stage_number ?? 'final'}-${idx}`}
                              result={res}
                              raceCatalog={profile.raceCatalog}
                              showDivider={idx < seasonRow.results.length - 1}
                              index={idx}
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
