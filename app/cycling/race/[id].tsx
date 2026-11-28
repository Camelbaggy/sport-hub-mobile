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
  Calendar,
  Eye,
  EyeOff,
  Flag,
  MapPin,
  Mountain,
  Route,
  Share2,
  Sparkles,
  TrendingUp,
} from 'lucide-react-native';

import {
  buildRaceDeepLink,
  buildRiderDeepLink,
  fetchRaceDetail,
  flagCodeToEmoji,
  formatGapSeconds,
  formatRank,
  formatStageChip,
  formatStageType,
  getCategoryMeta,
} from '@/portals/cycling/api';
import {
  CategoryBadge,
  FollowCyclingButton,
  JerseyBadge,
  type JerseyType,
  ResultsTable,
  type ResultsTableMode,
} from '@/portals/cycling/components';
import type {
  CyclingResultRow,
  CyclingRiderRef,
  CyclingSeasonSource,
  CyclingStage,
  CyclingTeamResultRow,
} from '@/portals/cycling/types';
import { useFavorites, usePreferences } from '@/store';
import {
  COLORS,
  Card,
  EmptyState,
  RADIUS,
  ScreenHeader,
  SectionHeader,
  TABULAR_NUMS,
  TabsBar,
} from '@/ui';

type StageSelection = 'final' | number;
type ClassificationTabKey = 'stage' | 'gc' | 'points' | 'mountain' | 'youth' | 'teams';

interface ClassificationTab {
  key: ClassificationTabKey;
  label: string;
  mode: ResultsTableMode;
  rows: CyclingResultRow[];
  teamRows?: CyclingTeamResultRow[];
}

interface JerseyLeaderItem {
  type: JerseyType;
  riderId: string;
  rider?: CyclingRiderRef;
}

const JERSEY_ORDER: readonly JerseyType[] = ['gc', 'points', 'mountain', 'youth'];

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

function formatDateRange(startDate?: string | null, endDate?: string | null): string {
  const start = formatDateShort(startDate);
  const end = formatDateShort(endDate);
  if (start && end && start !== end) {
    return `${start} – ${end}`;
  }
  return start || end || '';
}

function getStatusPillMeta(status?: string | null): {
  label: string;
  bg: string;
  text: string;
  border: string;
  isLive?: boolean;
} {
  const normalized = (status ?? '').toLowerCase();
  if (normalized === 'in_progress' || normalized === 'ongoing' || normalized === 'live') {
    return {
      label: 'En cours',
      bg: COLORS.liveSoft,
      text: COLORS.liveText,
      border: COLORS.liveBorder,
      isLive: true,
    };
  }
  if (normalized === 'finished') {
    return {
      label: 'Terminée',
      bg: COLORS.surfaceElevated,
      text: COLORS.textSecondary,
      border: COLORS.border,
    };
  }
  if (normalized === 'upcoming') {
    return {
      label: 'À venir',
      bg: COLORS.primarySoft,
      text: COLORS.primary,
      border: 'rgba(56, 189, 248, 0.35)',
    };
  }
  return {
    label: status || 'Course',
    bg: COLORS.surfaceElevated,
    text: COLORS.textSecondary,
    border: COLORS.border,
  };
}

function getClimbCategoryStyle(category?: string | null): {
  bg: string;
  text: string;
  border: string;
} {
  const cat = (category ?? '').toUpperCase().trim();
  if (cat === 'HC') {
    return {
      bg: COLORS.liveSoft,
      text: COLORS.liveText,
      border: COLORS.liveBorder,
    };
  }
  if (cat === '1' || cat === 'CAT.1' || cat === '1ERE') {
    return {
      bg: COLORS.warnSoft,
      text: COLORS.warnText,
      border: 'rgba(245, 158, 11, 0.42)',
    };
  }
  if (cat === '2' || cat === 'CAT.2') {
    return {
      bg: 'rgba(249, 115, 22, 0.16)',
      text: '#FDBA74',
      border: 'rgba(249, 115, 22, 0.42)',
    };
  }
  return {
    bg: COLORS.surfaceElevated,
    text: COLORS.textSecondary,
    border: COLORS.border,
  };
}

function findLeaderRow(rows?: CyclingResultRow[]): CyclingResultRow | undefined {
  if (!Array.isArray(rows) || rows.length === 0) return undefined;
  return rows.find((row) => row.rank === 1) ?? rows[0];
}

export default function CyclingRaceScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    id: string;
    season?: string;
    source?: string;
    stage?: string;
  }>();

  const raceId = paramStr(params.id);
  const seasonRaw = paramStr(params.season);
  const sourceRaw = paramStr(params.source);
  const stageParam = paramStr(params.stage);

  const parsedSeason = seasonRaw ? Number(seasonRaw) : undefined;
  const season =
    parsedSeason != null && Number.isFinite(parsedSeason) ? parsedSeason : undefined;
  const source: CyclingSeasonSource | undefined =
    sourceRaw === 'live' || sourceRaw === 'archive' ? sourceRaw : undefined;

  const { isSpoilerHidden } = usePreferences();
  const { getFavoritesBySport } = useFavorites();

  const spoilerHidden = isSpoilerHidden('cycling');
  const [localReveal, setLocalReveal] = useState(false);
  const hideResults = spoilerHidden && !localReveal;

  const [selectedStageOverride, setSelectedStageOverride] = useState<{
    raceKey: string;
    value: StageSelection;
  } | null>(null);
  const [selectedClassOverride, setSelectedClassOverride] = useState<{
    scopeKey: string;
    value: ClassificationTabKey;
  } | null>(null);

  const raceQuery = useQuery({
    queryKey: ['cycling', 'race', raceId, season ?? 'current', source ?? 'auto'],
    queryFn: () => fetchRaceDetail(raceId, { season, source }),
    enabled: raceId.length > 0,
    staleTime: 5 * 60 * 1000,
  });

  const race = raceQuery.data;
  const stages: CyclingStage[] = useMemo(
    () => (Array.isArray(race?.stages) ? race.stages : []),
    [race?.stages],
  );
  const hasFinal = Boolean(race?.final);
  const effectiveSeason = race?.season ?? season;

  const raceInstanceKey = `${raceId}:${effectiveSeason ?? 'live'}:${source ?? 'auto'}`;

  const defaultStageSelection: StageSelection | null = useMemo(() => {
    if (!race) return null;

    if (stageParam.toLowerCase() === 'final' && hasFinal) {
      return 'final';
    }

    if (stageParam.length > 0) {
      const stageNum = Number(stageParam);
      if (Number.isFinite(stageNum)) {
        const matchedIndex = stages.findIndex((s) => s.number === stageNum);
        if (matchedIndex >= 0) {
          return matchedIndex;
        }
      }
    }

    if (race.status === 'finished' && hasFinal) {
      return 'final';
    }

    if (stages.length > 0) {
      return stages.length - 1;
    }

    if (hasFinal) {
      return 'final';
    }

    return null;
  }, [hasFinal, race, stageParam, stages]);

  const activeSelection: StageSelection | null =
    selectedStageOverride?.raceKey === raceInstanceKey
      ? selectedStageOverride.value
      : defaultStageSelection;

  const activeStage: CyclingStage | null =
    typeof activeSelection === 'number' ? (stages[activeSelection] ?? null) : null;

  const showStageSelector =
    race?.race_type === 'stage_race' || stages.length > 1 || hasFinal;

  const favoriteRiderIds = useMemo(() => {
    const cyclingFavs = getFavoritesBySport('cycling');
    const ids = new Set<string>();
    for (const fav of cyclingFavs) {
      if (fav.entityType === 'rider') {
        ids.add(fav.entityId);
      }
    }
    return ids;
  }, [getFavoritesBySport]);

  const jerseyLeaders = useMemo<JerseyLeaderItem[]>(() => {
    if (!race) return [];
    const sourceData = activeSelection === 'final' ? race.final : activeStage?.results;
    if (!sourceData) return [];

    const leaders: JerseyLeaderItem[] = [];
    for (const jerseyType of JERSEY_ORDER) {
      const rows = sourceData[jerseyType];
      const leaderRow = findLeaderRow(rows);
      if (leaderRow?.rider_id) {
        leaders.push({
          type: jerseyType,
          riderId: leaderRow.rider_id,
          rider: race.riders?.[leaderRow.rider_id],
        });
      }
    }
    return leaders;
  }, [activeSelection, activeStage?.results, race]);

  const classificationTabs = useMemo<ClassificationTab[]>(() => {
    if (!race) return [];
    const tabs: ClassificationTab[] = [];

    if (activeSelection === 'final' && race.final) {
      if (race.final.gc && race.final.gc.length > 0) {
        tabs.push({ key: 'gc', label: 'Général', mode: 'time', rows: race.final.gc });
      }
      if (race.final.points && race.final.points.length > 0) {
        tabs.push({
          key: 'points',
          label: 'Points',
          mode: 'points',
          rows: race.final.points,
        });
      }
      if (race.final.mountain && race.final.mountain.length > 0) {
        tabs.push({
          key: 'mountain',
          label: 'Montagne',
          mode: 'points',
          rows: race.final.mountain,
        });
      }
      if (race.final.youth && race.final.youth.length > 0) {
        tabs.push({
          key: 'youth',
          label: 'Jeune',
          mode: 'time',
          rows: race.final.youth,
        });
      }
      if (race.final.teams && race.final.teams.length > 0) {
        tabs.push({
          key: 'teams',
          label: 'Équipes',
          mode: 'teams',
          rows: [],
          teamRows: race.final.teams,
        });
      }
      return tabs;
    }

    const stageResults = activeStage?.results;
    if (!stageResults) return tabs;

    if (stageResults.stage && stageResults.stage.length > 0) {
      tabs.push({
        key: 'stage',
        label: 'Étape',
        mode: 'time',
        rows: stageResults.stage,
      });
    }
    if (stageResults.gc && stageResults.gc.length > 0) {
      tabs.push({
        key: 'gc',
        label: 'Général',
        mode: 'time',
        rows: stageResults.gc,
      });
    }
    if (stageResults.points && stageResults.points.length > 0) {
      tabs.push({
        key: 'points',
        label: 'Points',
        mode: 'points',
        rows: stageResults.points,
      });
    }
    if (stageResults.mountain && stageResults.mountain.length > 0) {
      tabs.push({
        key: 'mountain',
        label: 'Montagne',
        mode: 'points',
        rows: stageResults.mountain,
      });
    }
    if (stageResults.youth && stageResults.youth.length > 0) {
      tabs.push({
        key: 'youth',
        label: 'Jeune',
        mode: 'time',
        rows: stageResults.youth,
      });
    }
    if (stageResults.teams && stageResults.teams.length > 0) {
      tabs.push({
        key: 'teams',
        label: 'Équipes',
        mode: 'teams',
        rows: [],
        teamRows: stageResults.teams,
      });
    }

    return tabs;
  }, [activeSelection, activeStage?.results, race]);

  const classificationScopeKey = `${raceInstanceKey}:${String(activeSelection ?? 'none')}`;
  const activeClassificationKey: ClassificationTabKey | null = useMemo(() => {
    if (classificationTabs.length === 0) return null;
    if (
      selectedClassOverride?.scopeKey === classificationScopeKey &&
      classificationTabs.some((t) => t.key === selectedClassOverride.value)
    ) {
      return selectedClassOverride.value;
    }
    return classificationTabs[0].key;
  }, [classificationScopeKey, classificationTabs, selectedClassOverride]);

  const activeClassificationTab = useMemo(
    () => classificationTabs.find((t) => t.key === activeClassificationKey) ?? null,
    [activeClassificationKey, classificationTabs],
  );

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/cycling' as Href);
    }
  };

  const handleShare = async () => {
    if (!raceId) return;
    const stageOpt: number | 'final' | undefined =
      activeSelection === 'final'
        ? 'final'
        : activeStage?.number != null
          ? activeStage.number
          : undefined;
    const relativeLink = buildRaceDeepLink(raceId, {
      season: effectiveSeason,
      source,
      stage: stageOpt,
    });
    const deepLink = `sporthub://${relativeLink.replace(/^\//, '')}`;
    const title = race?.name ?? 'Course cycliste';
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

  const handleOpenRider = (riderId: string) => {
    router.push(buildRiderDeepLink(riderId, { season: effectiveSeason }) as Href);
  };

  const catMeta = getCategoryMeta(race?.category);
  const flagEmoji = flagCodeToEmoji(race?.flag ?? race?.country);
  const statusPill = getStatusPillMeta(race?.status);
  const dateRangeLabel = formatDateRange(race?.start_date, race?.end_date);
  const raceTypeLabel =
    race?.race_type === 'stage_race' ? 'Course par étapes' : 'Classique';

  const frenchHighlights = activeStage?.french_highlights ?? [];
  const hasFrenchHighlights = frenchHighlights.length > 0;
  const fallbackBestFrench = race?.best_french ?? null;

  const standingsTabItems = useMemo(
    () =>
      classificationTabs.map((t) => ({
        key: t.key,
        label: t.label,
      })),
    [classificationTabs],
  );

  return (
    <SafeAreaView
      edges={['top']}
      style={{ flex: 1, backgroundColor: COLORS.bg }}
    >
      {/* Compact Header with Follow & Share */}
      <ScreenHeader
        title={race?.name ?? 'Course cycliste'}
        onBack={handleBack}
        accentColor={catMeta.bgHex}
        rightSlot={
          <>
            {race ? (
              <FollowCyclingButton
                entityType="race"
                entityId={race.id}
                entityName={race.name}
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

      {raceQuery.isLoading ? (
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
            Chargement de la course…
          </Text>
        </View>
      ) : !race ? (
        <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 14 }}>
          <EmptyState
            title="Course introuvable"
            description="Impossible de charger les données de cette course cycliste."
            actionLabel="Réessayer"
            onAction={() => void raceQuery.refetch()}
          />
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 14, paddingBottom: 42, gap: 14 }}
          refreshControl={
            <RefreshControl
              refreshing={raceQuery.isRefetching}
              onRefresh={() => void raceQuery.refetch()}
              tintColor={COLORS.cycling}
            />
          }
        >
          {/* Category-Colored Hero Header Card (.une style) */}
          <Card
            accentColor={catMeta.bgHex}
            style={{
              gap: 10,
              borderColor: `${catMeta.bgHex}55`,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <View
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  minWidth: 0,
                }}
              >
                <View
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: RADIUS.tile,
                    backgroundColor: COLORS.surfaceInset,
                    borderWidth: 1,
                    borderColor: COLORS.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontSize: 22 }}>{flagEmoji}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={{
                      fontSize: 17,
                      fontWeight: '800',
                      color: COLORS.text,
                      letterSpacing: -0.3,
                      lineHeight: 22,
                    }}
                  >
                    {race.name}
                  </Text>
                  <Text
                    style={[
                      TABULAR_NUMS,
                      { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
                    ]}
                  >
                    {raceTypeLabel}
                    {effectiveSeason ? ` • Saison ${effectiveSeason}` : ''}
                  </Text>
                </View>
              </View>

              <CategoryBadge
                category={race.category}
                uciClass={race.uci_class}
                size="md"
              />
            </View>

            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 7,
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  borderRadius: RADIUS.pill,
                  borderWidth: 1,
                  paddingHorizontal: 9,
                  paddingVertical: 3.5,
                  backgroundColor: statusPill.bg,
                  borderColor: statusPill.border,
                }}
              >
                {statusPill.isLive ? (
                  <View
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: COLORS.live,
                    }}
                  />
                ) : null}
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: '700',
                    color: statusPill.text,
                  }}
                >
                  {statusPill.label}
                </Text>
                {race.stages_total != null && race.stages_total > 0 ? (
                  <Text
                    style={[
                      TABULAR_NUMS,
                      {
                        fontSize: 11.5,
                        fontWeight: '700',
                        color: statusPill.text,
                      },
                    ]}
                  >
                    {race.stages_done ?? 0}/{race.stages_total}
                  </Text>
                ) : null}
              </View>

              {dateRangeLabel ? (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    borderRadius: RADIUS.pill,
                    borderWidth: 1,
                    borderColor: COLORS.border,
                    backgroundColor: COLORS.surfaceInset,
                    paddingHorizontal: 9,
                    paddingVertical: 3.5,
                  }}
                >
                  <Calendar size={12} color={COLORS.textMuted} />
                  <Text
                    style={[
                      TABULAR_NUMS,
                      { fontSize: 11.5, color: COLORS.textSecondary },
                    ]}
                  >
                    {dateRangeLabel}
                  </Text>
                </View>
              ) : null}
            </View>
          </Card>

          {/* Spoiler-Free Banner */}
          {hideResults ? (
            <View
              style={{
                borderRadius: RADIUS.card,
                borderWidth: 1,
                borderColor: 'rgba(245, 158, 11, 0.38)',
                backgroundColor: COLORS.warnSoft,
                padding: 14,
                gap: 10,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    backgroundColor: 'rgba(245, 158, 11, 0.22)',
                    borderWidth: 1,
                    borderColor: 'rgba(245, 158, 11, 0.40)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <EyeOff size={17} color={COLORS.warnText} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: 13.5,
                      fontWeight: '700',
                      color: COLORS.warnText,
                    }}
                  >
                    Mode anti-spoiler activé
                  </Text>
                  <Text
                    style={{
                      fontSize: 12,
                      color: COLORS.textSecondary,
                      marginTop: 2,
                    }}
                  >
                    Les maillots, résumés et classements sont masqués jusqu’à votre action.
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={() => setLocalReveal(true)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 7,
                  borderRadius: RADIUS.md,
                  backgroundColor: COLORS.cycling,
                  paddingVertical: 10,
                  paddingHorizontal: 14,
                  opacity: pressed ? 0.85 : 1,
                })}
                accessibilityRole="button"
                accessibilityLabel="Révéler les résultats"
              >
                <Eye size={16} color={COLORS.onBright} />
                <Text
                  style={{
                    fontSize: 13.5,
                    fontWeight: '800',
                    color: COLORS.onBright,
                  }}
                >
                  Révéler les résultats
                </Text>
              </Pressable>
            </View>
          ) : null}

          {/* Compact Stage Selector Chips (minWidth: 52, rounded-[10px]) */}
          {showStageSelector && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6, paddingVertical: 2 }}
            >
              {hasFinal && (
                <Pressable
                  onPress={() =>
                    setSelectedStageOverride({
                      raceKey: raceInstanceKey,
                      value: 'final',
                    })
                  }
                  style={({ pressed }) => ({
                    minWidth: 52,
                    borderRadius: RADIUS.md,
                    borderWidth: 1,
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor:
                      activeSelection === 'final'
                        ? COLORS.cycling
                        : pressed
                          ? COLORS.surfaceHover
                          : COLORS.surface,
                    borderColor:
                      activeSelection === 'final'
                        ? COLORS.cycling
                        : COLORS.border,
                  })}
                  accessibilityRole="button"
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color:
                        activeSelection === 'final'
                          ? COLORS.onBright
                          : COLORS.textSecondary,
                    }}
                  >
                    Général final
                  </Text>
                </Pressable>
              )}

              {stages.map((stage, index) => {
                const isSelected = activeSelection === index;
                return (
                  <Pressable
                    key={`stage-${stage.number ?? index}-${index}`}
                    onPress={() =>
                      setSelectedStageOverride({
                        raceKey: raceInstanceKey,
                        value: index,
                      })
                    }
                    style={({ pressed }) => ({
                      minWidth: 52,
                      borderRadius: RADIUS.md,
                      borderWidth: 1,
                      paddingHorizontal: 11,
                      paddingVertical: 7,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: isSelected
                        ? COLORS.cycling
                        : pressed
                          ? COLORS.surfaceHover
                          : COLORS.surface,
                      borderColor: isSelected ? COLORS.cycling : COLORS.border,
                    })}
                    accessibilityRole="button"
                  >
                    <Text
                      style={[
                        TABULAR_NUMS,
                        {
                          fontSize: 12,
                          fontWeight: '700',
                          color: isSelected
                            ? COLORS.onBright
                            : COLORS.textSecondary,
                        },
                      ]}
                    >
                      {formatStageChip(stage.number)}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {/* Stage Info & Route Card */}
          {activeStage && (
            <Card compact style={{ gap: 10 }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={{
                      fontSize: 15,
                      fontWeight: '700',
                      color: COLORS.text,
                    }}
                  >
                    {activeStage.name ||
                      (activeStage.number != null
                        ? activeStage.number === 0
                          ? 'Prologue'
                          : `Étape ${activeStage.number}`
                        : 'Course')}
                  </Text>
                  {activeStage.date ? (
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
                      ]}
                    >
                      {formatDateShort(activeStage.date)}
                    </Text>
                  ) : null}
                </View>

                <View
                  style={{
                    borderRadius: RADIUS.pill,
                    borderWidth: 1,
                    borderColor: COLORS.border,
                    backgroundColor: COLORS.surfaceElevated,
                    paddingHorizontal: 9,
                    paddingVertical: 3.5,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '700',
                      color: COLORS.textSecondary,
                    }}
                  >
                    {formatStageType(activeStage.type)}
                  </Text>
                </View>
              </View>

              {(activeStage.start || activeStage.finish) && (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 7,
                    borderRadius: RADIUS.md,
                    backgroundColor: COLORS.surfaceInset,
                    borderWidth: 1,
                    borderColor: COLORS.border,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                  }}
                >
                  <MapPin size={14} color={COLORS.cycling} />
                  <Text
                    style={{
                      flex: 1,
                      fontSize: 12.5,
                      fontWeight: '600',
                      color: COLORS.text,
                    }}
                  >
                    {activeStage.start ?? '—'} → {activeStage.finish ?? '—'}
                  </Text>
                </View>
              )}

              {activeStage.route && (
                <View style={{ gap: 10 }}>
                  {/* Route KPI pills */}
                  <View
                    style={{
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 7,
                    }}
                  >
                    {activeStage.route.distance_km != null && (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                          borderRadius: RADIUS.sm,
                          borderWidth: 1,
                          borderColor: COLORS.border,
                          backgroundColor: COLORS.surfaceInset,
                          paddingHorizontal: 9,
                          paddingVertical: 5,
                        }}
                      >
                        <Route size={13} color={COLORS.primary} />
                        <Text
                          style={[
                            TABULAR_NUMS,
                            {
                              fontSize: 12,
                              fontWeight: '700',
                              color: COLORS.text,
                            },
                          ]}
                        >
                          {activeStage.route.distance_km} km
                        </Text>
                      </View>
                    )}

                    {activeStage.route.elevation_m != null && (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                          borderRadius: RADIUS.sm,
                          borderWidth: 1,
                          borderColor: COLORS.border,
                          backgroundColor: COLORS.surfaceInset,
                          paddingHorizontal: 9,
                          paddingVertical: 5,
                        }}
                      >
                        <TrendingUp size={13} color={COLORS.cycling} />
                        <Text
                          style={[
                            TABULAR_NUMS,
                            {
                              fontSize: 12,
                              fontWeight: '700',
                              color: COLORS.text,
                            },
                          ]}
                        >
                          {activeStage.route.elevation_m} m D+
                        </Text>
                      </View>
                    )}

                    {activeStage.route.profile ? (
                      <View
                        style={{
                          borderRadius: RADIUS.sm,
                          borderWidth: 1,
                          borderColor: 'rgba(96, 165, 250, 0.35)',
                          backgroundColor: COLORS.frenchSoft,
                          paddingHorizontal: 9,
                          paddingVertical: 5,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '700',
                            color: COLORS.french,
                          }}
                        >
                          {activeStage.route.profile}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {/* Climbs */}
                  {Array.isArray(activeStage.route.climbs) &&
                    activeStage.route.climbs.length > 0 && (
                      <View style={{ gap: 6 }}>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 5,
                          }}
                        >
                          <Mountain size={13} color={COLORS.textMuted} />
                          <Text
                            style={[
                              TABULAR_NUMS,
                              {
                                fontSize: 11,
                                fontWeight: '700',
                                textTransform: 'uppercase',
                                letterSpacing: 0.6,
                                color: COLORS.textMuted,
                              },
                            ]}
                          >
                            Difficultés ({activeStage.route.climbs.length})
                          </Text>
                        </View>
                        <View
                          style={{
                            borderRadius: RADIUS.md,
                            borderWidth: 1,
                            borderColor: COLORS.border,
                            backgroundColor: COLORS.surfaceInset,
                            overflow: 'hidden',
                          }}
                        >
                          {activeStage.route.climbs.map((climb, idx) => {
                            const catStyle = getClimbCategoryStyle(climb.category);
                            const details: string[] = [];
                            if (climb.km != null) details.push(`km ${climb.km}`);
                            if (climb.length_km != null)
                              details.push(`${climb.length_km} km`);
                            if (climb.gradient_pct != null)
                              details.push(`${climb.gradient_pct}%`);

                            return (
                              <View
                                key={`climb-${climb.name}-${idx}`}
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  paddingHorizontal: 10,
                                  paddingVertical: 7,
                                  gap: 8,
                                  borderBottomWidth:
                                    idx < (activeStage.route?.climbs?.length ?? 0) - 1
                                      ? 1
                                      : 0,
                                  borderBottomColor: COLORS.borderSubtle,
                                }}
                              >
                                <View
                                  style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: 7,
                                    flex: 1,
                                    minWidth: 0,
                                  }}
                                >
                                  {climb.category ? (
                                    <View
                                      style={{
                                        borderRadius: 4,
                                        borderWidth: 1,
                                        paddingHorizontal: 5,
                                        paddingVertical: 1,
                                        backgroundColor: catStyle.bg,
                                        borderColor: catStyle.border,
                                      }}
                                    >
                                      <Text
                                        style={{
                                          fontSize: 10,
                                          fontWeight: '800',
                                          color: catStyle.text,
                                        }}
                                      >
                                        {climb.category}
                                      </Text>
                                    </View>
                                  ) : null}
                                  <Text
                                    style={{
                                      fontSize: 12,
                                      fontWeight: '600',
                                      color: COLORS.text,
                                      flex: 1,
                                    }}
                                    numberOfLines={1}
                                  >
                                    {climb.name}
                                  </Text>
                                </View>
                                {details.length > 0 && (
                                  <Text
                                    style={[
                                      TABULAR_NUMS,
                                      {
                                        fontSize: 11,
                                        color: COLORS.textMuted,
                                      },
                                    ]}
                                  >
                                    {details.join(' · ')}
                                  </Text>
                                )}
                              </View>
                            );
                          })}
                        </View>
                      </View>
                    )}

                  {/* Cobbles */}
                  {Array.isArray(activeStage.route.cobbles) &&
                    activeStage.route.cobbles.length > 0 && (
                      <View style={{ gap: 6 }}>
                        <Text
                          style={[
                            TABULAR_NUMS,
                            {
                              fontSize: 11,
                              fontWeight: '700',
                              textTransform: 'uppercase',
                              letterSpacing: 0.6,
                              color: COLORS.textMuted,
                            },
                          ]}
                        >
                          Secteurs pavés ({activeStage.route.cobbles.length})
                        </Text>
                        <View
                          style={{
                            borderRadius: RADIUS.md,
                            borderWidth: 1,
                            borderColor: COLORS.border,
                            backgroundColor: COLORS.surfaceInset,
                            overflow: 'hidden',
                          }}
                        >
                          {activeStage.route.cobbles.map((cobble, idx) => {
                            const details: string[] = [];
                            if (cobble.km != null) details.push(`km ${cobble.km}`);
                            if (cobble.length_km != null)
                              details.push(`${cobble.length_km} km`);
                            return (
                              <View
                                key={`cobble-${cobble.name}-${idx}`}
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  paddingHorizontal: 10,
                                  paddingVertical: 7,
                                  gap: 8,
                                  borderBottomWidth:
                                    idx < (activeStage.route?.cobbles?.length ?? 0) - 1
                                      ? 1
                                      : 0,
                                  borderBottomColor: COLORS.borderSubtle,
                                }}
                              >
                                <Text
                                  style={{
                                    fontSize: 12,
                                    fontWeight: '600',
                                    color: COLORS.text,
                                    flex: 1,
                                  }}
                                  numberOfLines={1}
                                >
                                  {cobble.name}
                                </Text>
                                {details.length > 0 && (
                                  <Text
                                    style={[
                                      TABULAR_NUMS,
                                      {
                                        fontSize: 11,
                                        color: COLORS.textMuted,
                                      },
                                    ]}
                                  >
                                    {details.join(' · ')}
                                  </Text>
                                )}
                              </View>
                            );
                          })}
                        </View>
                      </View>
                    )}
                </View>
              )}
            </Card>
          )}

          {/* Distinctive Jerseys Card */}
          {!hideResults && jerseyLeaders.length > 0 && (
            <View>
              <SectionHeader
                title="Maillots distinctifs"
                accentColor={COLORS.gold}
              />
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  marginHorizontal: -4,
                }}
              >
                {jerseyLeaders.map((item) => (
                  <View key={item.type} style={{ width: '50%', padding: 4 }}>
                    <JerseyBadge
                      type={item.type}
                      riderName={item.rider?.name ?? item.riderId}
                      flag={item.rider?.flag}
                      nationality={item.rider?.nationality}
                      onPress={() => handleOpenRider(item.riderId)}
                    />
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Best French / French Highlights Card */}
          {!hideResults && (hasFrenchHighlights || fallbackBestFrench) && (
            <Card
              accentColor={COLORS.french}
              highlightFrench
              compact
              style={{ gap: 9 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Flag size={13} color={COLORS.french} />
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: '700',
                    textTransform: 'uppercase',
                    letterSpacing: 0.7,
                    color: COLORS.french,
                  }}
                >
                  {hasFrenchHighlights ? 'Côté Français' : 'Meilleur Français'}
                </Text>
              </View>

              {hasFrenchHighlights ? (
                <View style={{ gap: 6 }}>
                  {frenchHighlights.map((highlight, idx) => (
                    <Pressable
                      key={`fr-${highlight.rider.id}-${idx}`}
                      onPress={() => handleOpenRider(highlight.rider.id)}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        borderRadius: RADIUS.md,
                        borderWidth: 1,
                        borderColor: COLORS.borderFrench,
                        backgroundColor: pressed
                          ? COLORS.surfaceHover
                          : COLORS.surface,
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        gap: 8,
                      })}
                      accessibilityRole="button"
                    >
                      <View
                        style={{
                          flex: 1,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 7,
                          minWidth: 0,
                        }}
                      >
                        <Text style={{ fontSize: 13.5 }}>
                          {flagCodeToEmoji(
                            highlight.rider.flag ??
                              highlight.rider.nationality ??
                              'FRA',
                          )}
                        </Text>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text
                            style={{
                              fontSize: 13,
                              fontWeight: '700',
                              color: COLORS.text,
                            }}
                            numberOfLines={1}
                          >
                            {highlight.rider.name}
                          </Text>
                          {highlight.rider.team ? (
                            <Text
                              style={{ fontSize: 11, color: COLORS.textMuted }}
                              numberOfLines={1}
                            >
                              {highlight.rider.team}
                            </Text>
                          ) : null}
                        </View>
                      </View>

                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                        }}
                      >
                        {highlight.stage_rank != null && (
                          <View
                            style={{
                              borderRadius: 6,
                              backgroundColor: COLORS.surfaceElevated,
                              borderWidth: 1,
                              borderColor: COLORS.border,
                              paddingHorizontal: 7,
                              paddingVertical: 2,
                            }}
                          >
                            <Text
                              style={[
                                TABULAR_NUMS,
                                {
                                  fontSize: 11,
                                  fontWeight: '700',
                                  color: COLORS.text,
                                },
                              ]}
                            >
                              Ét. {formatRank(highlight.stage_rank)}
                            </Text>
                          </View>
                        )}
                        {highlight.gc_rank != null && (
                          <View
                            style={{
                              borderRadius: 6,
                              backgroundColor: COLORS.warnSoft,
                              borderWidth: 1,
                              borderColor: 'rgba(245, 158, 11, 0.35)',
                              paddingHorizontal: 7,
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
                              CG {formatRank(highlight.gc_rank)}
                              {highlight.gc_gap_s != null
                                ? ` (${formatGapSeconds(highlight.gc_gap_s)})`
                                : ''}
                            </Text>
                          </View>
                        )}
                      </View>
                    </Pressable>
                  ))}
                </View>
              ) : fallbackBestFrench ? (
                <Pressable
                  onPress={() => handleOpenRider(fallbackBestFrench.rider.id)}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderRadius: RADIUS.md,
                    borderWidth: 1,
                    borderColor: COLORS.borderFrench,
                    backgroundColor: pressed
                      ? COLORS.surfaceHover
                      : COLORS.surface,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    gap: 8,
                  })}
                  accessibilityRole="button"
                >
                  <View
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 7,
                      minWidth: 0,
                    }}
                  >
                    <Text style={{ fontSize: 13.5 }}>
                      {flagCodeToEmoji(
                        fallbackBestFrench.rider.flag ??
                          fallbackBestFrench.rider.nationality ??
                          'FRA',
                      )}
                    </Text>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: '700',
                          color: COLORS.text,
                        }}
                        numberOfLines={1}
                      >
                        {fallbackBestFrench.rider.name}
                      </Text>
                      {fallbackBestFrench.rider.team ? (
                        <Text
                          style={{ fontSize: 11, color: COLORS.textMuted }}
                          numberOfLines={1}
                        >
                          {fallbackBestFrench.rider.team}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  <View
                    style={{
                      borderRadius: 6,
                      backgroundColor: COLORS.frenchSoft,
                      borderWidth: 1,
                      borderColor: 'rgba(96, 165, 250, 0.38)',
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                    }}
                  >
                    <Text
                      style={[
                        TABULAR_NUMS,
                        {
                          fontSize: 11.5,
                          fontWeight: '700',
                          color: COLORS.french,
                        },
                      ]}
                    >
                      {formatRank(fallbackBestFrench.rank)}
                      {fallbackBestFrench.classification
                        ? ` · ${
                            fallbackBestFrench.classification === 'gc'
                              ? 'CG'
                              : fallbackBestFrench.classification === 'stage'
                                ? 'Étape'
                                : fallbackBestFrench.classification
                          }`
                        : ''}
                    </Text>
                  </View>
                </Pressable>
              ) : null}
            </Card>
          )}

          {/* AI Summary Card */}
          {!hideResults && activeStage?.ai_summary ? (
            <Card accentColor={COLORS.chess} compact style={{ gap: 7 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Sparkles size={14} color={COLORS.chess} />
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: '700',
                    textTransform: 'uppercase',
                    letterSpacing: 0.7,
                    color: COLORS.chess,
                  }}
                >
                  Résumé de l’étape
                </Text>
              </View>
              <Text
                style={{
                  fontSize: 13,
                  color: COLORS.textSecondary,
                  lineHeight: 19,
                }}
              >
                {activeStage.ai_summary}
              </Text>
            </Card>
          ) : null}

          {/* Classifications Section with Underline TabsBar */}
          {!hideResults && (
            <View style={{ gap: 10 }}>
              <SectionHeader
                title="Classements"
                accentColor={catMeta.bgHex}
                style={{ marginBottom: 0 }}
              />

              {classificationTabs.length > 0 && activeClassificationKey ? (
                <>
                  <View style={{ marginHorizontal: -14 }}>
                    <TabsBar
                      tabs={standingsTabItems}
                      activeKey={activeClassificationKey}
                      onChange={(key) =>
                        setSelectedClassOverride({
                          scopeKey: classificationScopeKey,
                          value: key,
                        })
                      }
                      accentColor={COLORS.cycling}
                      scrollable
                    />
                  </View>

                  {activeClassificationTab && (
                    <ResultsTable
                      key={`${classificationScopeKey}-${activeClassificationTab.key}`}
                      rows={activeClassificationTab.rows}
                      teamRows={activeClassificationTab.teamRows}
                      ridersMap={race.riders}
                      mode={activeClassificationTab.mode}
                      favoriteRiderIds={favoriteRiderIds}
                      onPressRider={handleOpenRider}
                    />
                  )}
                </>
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
                    Aucun classement disponible pour cette sélection.
                  </Text>
                </View>
              )}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
