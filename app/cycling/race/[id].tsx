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
  Trophy,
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
import { EmptyState } from '@/ui';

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
  bgClass: string;
  textClass: string;
  borderClass: string;
} {
  const normalized = (status ?? '').toLowerCase();
  if (normalized === 'in_progress' || normalized === 'ongoing') {
    return {
      label: 'En cours',
      bgClass: 'bg-emerald-500/20',
      textClass: 'text-emerald-300',
      borderClass: 'border-emerald-500/40',
    };
  }
  if (normalized === 'finished') {
    return {
      label: 'Terminée',
      bgClass: 'bg-slate-800',
      textClass: 'text-slate-300',
      borderClass: 'border-slate-700',
    };
  }
  if (normalized === 'upcoming') {
    return {
      label: 'À venir',
      bgClass: 'bg-sky-500/20',
      textClass: 'text-sky-300',
      borderClass: 'border-sky-500/40',
    };
  }
  return {
    label: status || 'Course',
    bgClass: 'bg-slate-800',
    textClass: 'text-slate-300',
    borderClass: 'border-slate-700',
  };
}

function getClimbCategoryStyle(category?: string | null): {
  bgClass: string;
  textClass: string;
  borderClass: string;
} {
  const cat = (category ?? '').toUpperCase().trim();
  if (cat === 'HC') {
    return {
      bgClass: 'bg-rose-500/20',
      textClass: 'text-rose-300',
      borderClass: 'border-rose-500/40',
    };
  }
  if (cat === '1' || cat === 'CAT.1' || cat === '1ERE') {
    return {
      bgClass: 'bg-amber-500/20',
      textClass: 'text-amber-300',
      borderClass: 'border-amber-500/40',
    };
  }
  if (cat === '2' || cat === 'CAT.2') {
    return {
      bgClass: 'bg-orange-500/20',
      textClass: 'text-orange-300',
      borderClass: 'border-orange-500/40',
    };
  }
  return {
    bgClass: 'bg-slate-800',
    textClass: 'text-slate-300',
    borderClass: 'border-slate-700',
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

  const flagEmoji = flagCodeToEmoji(race?.flag ?? race?.country);
  const statusPill = getStatusPillMeta(race?.status);
  const dateRangeLabel = formatDateRange(race?.start_date, race?.end_date);
  const raceTypeLabel =
    race?.race_type === 'stage_race' ? 'Course par étapes' : 'Classique';

  const frenchHighlights = activeStage?.french_highlights ?? [];
  const hasFrenchHighlights = frenchHighlights.length > 0;
  const fallbackBestFrench = race?.best_french ?? null;

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-950">
      {/* Top Bar */}
      <View className="flex-row items-center gap-2 px-3 py-2.5 border-b border-slate-800/80 bg-slate-950">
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
          className="flex-1 text-sm font-bold text-slate-100"
          numberOfLines={1}
        >
          {race?.name ?? 'Course cycliste'}
        </Text>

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
          style={({ pressed }) => (pressed ? { opacity: 0.7 } : undefined)}
          className="w-9 h-9 rounded-full bg-slate-900 border border-slate-800 items-center justify-center"
          accessibilityRole="button"
          accessibilityLabel="Partager"
        >
          <Share2 size={17} color="#F8FAFC" />
        </Pressable>
      </View>

      {raceQuery.isLoading ? (
        <View className="flex-1 items-center justify-center gap-3">
          <ActivityIndicator size="large" color="#F59E0B" />
          <Text className="text-sm text-slate-400">Chargement de la course…</Text>
        </View>
      ) : !race ? (
        <View className="flex-1 justify-center px-4">
          <EmptyState
            title="Course introuvable"
            description="Impossible de charger les données de cette course cycliste."
            actionLabel="Réessayer"
            onAction={() => void raceQuery.refetch()}
          />
        </View>
      ) : (
        <ScrollView
          className="flex-1"
          contentContainerClassName="px-4 py-4 pb-12 gap-4"
          refreshControl={
            <RefreshControl
              refreshing={raceQuery.isRefetching}
              onRefresh={() => void raceQuery.refetch()}
              tintColor="#F59E0B"
            />
          }
        >
          {/* Hero Card */}
          <View className="rounded-2xl border border-slate-800 bg-slate-900 p-4 gap-3">
            <View className="flex-row items-start justify-between gap-3">
              <View className="flex-1 flex-row items-center gap-2.5 min-w-0">
                <Text className="text-2xl">{flagEmoji}</Text>
                <View className="flex-1 min-w-0">
                  <Text className="text-lg font-bold text-slate-50 leading-tight">
                    {race.name}
                  </Text>
                  <Text className="mt-0.5 text-xs text-slate-400">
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

            <View className="flex-row flex-wrap items-center gap-2">
              <View
                className={`flex-row items-center gap-1.5 rounded-full border px-2.5 py-1 ${statusPill.bgClass} ${statusPill.borderClass}`}
              >
                <Text className={`text-xs font-semibold ${statusPill.textClass}`}>
                  {statusPill.label}
                </Text>
                {race.stages_total != null && race.stages_total > 0 ? (
                  <Text className={`text-xs font-mono ${statusPill.textClass}`}>
                    {race.stages_done ?? 0}/{race.stages_total}
                  </Text>
                ) : null}
              </View>

              {dateRangeLabel ? (
                <View className="flex-row items-center gap-1.5 rounded-full border border-slate-800 bg-slate-950/70 px-2.5 py-1">
                  <Calendar size={12} color="#94A3B8" />
                  <Text className="text-xs text-slate-300">{dateRangeLabel}</Text>
                </View>
              ) : null}
            </View>
          </View>

          {/* Spoiler-Free Banner */}
          {hideResults ? (
            <View className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 gap-3">
              <View className="flex-row items-center gap-2.5">
                <View className="w-9 h-9 rounded-full bg-amber-500/20 border border-amber-500/30 items-center justify-center">
                  <EyeOff size={18} color="#FBBF24" />
                </View>
                <View className="flex-1">
                  <Text className="text-sm font-bold text-amber-200">
                    Mode anti-spoiler activé
                  </Text>
                  <Text className="text-xs text-amber-200/80 mt-0.5">
                    Les maillots, résumés et classements sont masqués jusqu’à votre action.
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={() => setLocalReveal(true)}
                style={({ pressed }) => (pressed ? { opacity: 0.85 } : undefined)}
                className="flex-row items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 px-4"
                accessibilityRole="button"
                accessibilityLabel="Révéler les résultats"
              >
                <Eye size={16} color="#0F172A" />
                <Text className="text-sm font-bold text-slate-950">
                  Révéler les résultats
                </Text>
              </Pressable>
            </View>
          ) : null}

          {/* Stage Selector */}
          {showStageSelector && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="gap-2 py-0.5"
            >
              {hasFinal && (
                <Pressable
                  onPress={() =>
                    setSelectedStageOverride({
                      raceKey: raceInstanceKey,
                      value: 'final',
                    })
                  }
                  style={({ pressed }) => (pressed ? { opacity: 0.8 } : undefined)}
                  className={`rounded-full border px-3.5 py-2 ${
                    activeSelection === 'final'
                      ? 'bg-amber-500 border-amber-400'
                      : 'bg-slate-900 border-slate-800'
                  }`}
                  accessibilityRole="button"
                >
                  <Text
                    className={`text-xs font-bold ${
                      activeSelection === 'final'
                        ? 'text-slate-950'
                        : 'text-slate-300'
                    }`}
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
                    style={({ pressed }) => (pressed ? { opacity: 0.8 } : undefined)}
                    className={`rounded-full border px-3.5 py-2 ${
                      isSelected
                        ? 'bg-amber-500 border-amber-400'
                        : 'bg-slate-900 border-slate-800'
                    }`}
                    accessibilityRole="button"
                  >
                    <Text
                      className={`text-xs font-bold ${
                        isSelected ? 'text-slate-950' : 'text-slate-300'
                      }`}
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
            <View className="rounded-2xl border border-slate-800 bg-slate-900 p-4 gap-3">
              <View className="flex-row items-start justify-between gap-2">
                <View className="flex-1 min-w-0">
                  <Text className="text-base font-bold text-slate-100">
                    {activeStage.name ||
                      (activeStage.number != null
                        ? activeStage.number === 0
                          ? 'Prologue'
                          : `Étape ${activeStage.number}`
                        : 'Course')}
                  </Text>
                  {activeStage.date ? (
                    <Text className="text-xs text-slate-400 mt-0.5">
                      {formatDateShort(activeStage.date)}
                    </Text>
                  ) : null}
                </View>

                <View className="rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-1">
                  <Text className="text-[11px] font-semibold text-slate-200">
                    {formatStageType(activeStage.type)}
                  </Text>
                </View>
              </View>

              {(activeStage.start || activeStage.finish) && (
                <View className="flex-row items-center gap-2 rounded-xl bg-slate-950/60 border border-slate-800/80 px-3 py-2">
                  <MapPin size={14} color="#F59E0B" />
                  <Text className="flex-1 text-xs font-medium text-slate-200">
                    {activeStage.start ?? '—'} → {activeStage.finish ?? '—'}
                  </Text>
                </View>
              )}

              {activeStage.route && (
                <View className="gap-3">
                  {/* Route KPI pills */}
                  <View className="flex-row flex-wrap items-center gap-2">
                    {activeStage.route.distance_km != null && (
                      <View className="flex-row items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5">
                        <Route size={13} color="#38BDF8" />
                        <Text className="text-xs font-semibold text-slate-100">
                          {activeStage.route.distance_km} km
                        </Text>
                      </View>
                    )}

                    {activeStage.route.elevation_m != null && (
                      <View className="flex-row items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5">
                        <TrendingUp size={13} color="#F59E0B" />
                        <Text className="text-xs font-semibold text-slate-100">
                          {activeStage.route.elevation_m} m D+
                        </Text>
                      </View>
                    )}

                    {activeStage.route.profile ? (
                      <View className="rounded-lg border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-1.5">
                        <Text className="text-xs font-semibold text-indigo-300">
                          {activeStage.route.profile}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {/* Climbs */}
                  {Array.isArray(activeStage.route.climbs) &&
                    activeStage.route.climbs.length > 0 && (
                      <View className="gap-1.5">
                        <View className="flex-row items-center gap-1.5">
                          <Mountain size={13} color="#94A3B8" />
                          <Text className="text-xs font-bold uppercase tracking-wider text-slate-400">
                            Difficultés ({activeStage.route.climbs.length})
                          </Text>
                        </View>
                        <View className="rounded-xl border border-slate-800/80 bg-slate-950/50 overflow-hidden">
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
                                className={`flex-row items-center justify-between px-3 py-2 gap-2 ${
                                  idx < (activeStage.route?.climbs?.length ?? 0) - 1
                                    ? 'border-b border-slate-800/60'
                                    : ''
                                }`}
                              >
                                <View className="flex-row items-center gap-2 flex-1 min-w-0">
                                  {climb.category ? (
                                    <View
                                      className={`rounded border px-1.5 py-0.5 ${catStyle.bgClass} ${catStyle.borderClass}`}
                                    >
                                      <Text
                                        className={`text-[10px] font-bold ${catStyle.textClass}`}
                                      >
                                        {climb.category}
                                      </Text>
                                    </View>
                                  ) : null}
                                  <Text
                                    className="text-xs font-medium text-slate-200 flex-1"
                                    numberOfLines={1}
                                  >
                                    {climb.name}
                                  </Text>
                                </View>
                                {details.length > 0 && (
                                  <Text className="text-[11px] font-mono text-slate-400">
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
                      <View className="gap-1.5">
                        <Text className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          Secteurs pavés ({activeStage.route.cobbles.length})
                        </Text>
                        <View className="rounded-xl border border-slate-800/80 bg-slate-950/50 overflow-hidden">
                          {activeStage.route.cobbles.map((cobble, idx) => {
                            const details: string[] = [];
                            if (cobble.km != null) details.push(`km ${cobble.km}`);
                            if (cobble.length_km != null)
                              details.push(`${cobble.length_km} km`);
                            return (
                              <View
                                key={`cobble-${cobble.name}-${idx}`}
                                className={`flex-row items-center justify-between px-3 py-2 gap-2 ${
                                  idx < (activeStage.route?.cobbles?.length ?? 0) - 1
                                    ? 'border-b border-slate-800/60'
                                    : ''
                                }`}
                              >
                                <Text
                                  className="text-xs font-medium text-slate-200 flex-1"
                                  numberOfLines={1}
                                >
                                  {cobble.name}
                                </Text>
                                {details.length > 0 && (
                                  <Text className="text-[11px] font-mono text-slate-400">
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
            </View>
          )}

          {/* Distinctive Jerseys Card */}
          {!hideResults && jerseyLeaders.length > 0 && (
            <View className="gap-2">
              <View className="flex-row items-center gap-2 px-0.5">
                <Trophy size={14} color="#F59E0B" />
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Maillots distinctifs
                </Text>
              </View>
              <View className="flex-row flex-wrap -mx-1">
                {jerseyLeaders.map((item) => (
                  <View key={item.type} className="w-1/2 p-1">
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
            <View className="rounded-2xl border border-indigo-500/30 bg-indigo-950/25 p-4 gap-2.5">
              <View className="flex-row items-center gap-2">
                <Flag size={14} color="#818CF8" />
                <Text className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                  {hasFrenchHighlights ? 'Côté Français' : 'Meilleur Français'}
                </Text>
              </View>

              {hasFrenchHighlights ? (
                <View className="gap-2">
                  {frenchHighlights.map((highlight, idx) => (
                    <Pressable
                      key={`fr-${highlight.rider.id}-${idx}`}
                      onPress={() => handleOpenRider(highlight.rider.id)}
                      style={({ pressed }) =>
                        pressed ? { opacity: 0.75 } : undefined
                      }
                      className="flex-row items-center justify-between rounded-xl border border-indigo-500/20 bg-slate-900/80 px-3 py-2.5 gap-2"
                      accessibilityRole="button"
                    >
                      <View className="flex-1 flex-row items-center gap-2 min-w-0">
                        <Text className="text-sm">
                          {flagCodeToEmoji(
                            highlight.rider.flag ?? highlight.rider.nationality ?? 'FRA',
                          )}
                        </Text>
                        <View className="flex-1 min-w-0">
                          <Text
                            className="text-sm font-semibold text-slate-100"
                            numberOfLines={1}
                          >
                            {highlight.rider.name}
                          </Text>
                          {highlight.rider.team ? (
                            <Text
                              className="text-[11px] text-slate-400"
                              numberOfLines={1}
                            >
                              {highlight.rider.team}
                            </Text>
                          ) : null}
                        </View>
                      </View>

                      <View className="flex-row items-center gap-1.5">
                        {highlight.stage_rank != null && (
                          <View className="rounded-md bg-slate-800 border border-slate-700 px-2 py-0.5">
                            <Text className="text-[11px] font-bold text-slate-200">
                              Ét. {formatRank(highlight.stage_rank)}
                            </Text>
                          </View>
                        )}
                        {highlight.gc_rank != null && (
                          <View className="rounded-md bg-amber-500/15 border border-amber-500/30 px-2 py-0.5">
                            <Text className="text-[11px] font-bold text-amber-300">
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
                  style={({ pressed }) => (pressed ? { opacity: 0.75 } : undefined)}
                  className="flex-row items-center justify-between rounded-xl border border-indigo-500/20 bg-slate-900/80 px-3 py-2.5 gap-2"
                  accessibilityRole="button"
                >
                  <View className="flex-1 flex-row items-center gap-2 min-w-0">
                    <Text className="text-sm">
                      {flagCodeToEmoji(
                        fallbackBestFrench.rider.flag ??
                          fallbackBestFrench.rider.nationality ??
                          'FRA',
                      )}
                    </Text>
                    <View className="flex-1 min-w-0">
                      <Text
                        className="text-sm font-semibold text-slate-100"
                        numberOfLines={1}
                      >
                        {fallbackBestFrench.rider.name}
                      </Text>
                      {fallbackBestFrench.rider.team ? (
                        <Text
                          className="text-[11px] text-slate-400"
                          numberOfLines={1}
                        >
                          {fallbackBestFrench.rider.team}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  <View className="rounded-md bg-indigo-500/20 border border-indigo-400/40 px-2.5 py-1">
                    <Text className="text-xs font-bold text-indigo-200">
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
            </View>
          )}

          {/* AI Summary Card */}
          {!hideResults && activeStage?.ai_summary ? (
            <View className="rounded-2xl border border-violet-500/30 bg-violet-950/20 p-4 gap-2">
              <View className="flex-row items-center gap-2">
                <Sparkles size={15} color="#A78BFA" />
                <Text className="text-xs font-bold uppercase tracking-wider text-violet-300">
                  Résumé de l’étape
                </Text>
              </View>
              <Text className="text-sm text-slate-200 leading-relaxed">
                {activeStage.ai_summary}
              </Text>
            </View>
          ) : null}

          {/* Classifications Section */}
          {!hideResults && (
            <View className="gap-3">
              <Text className="text-xs font-bold uppercase tracking-wider text-slate-400 px-0.5">
                Classements
              </Text>

              {classificationTabs.length > 0 ? (
                <>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerClassName="gap-2"
                  >
                    {classificationTabs.map((tab) => {
                      const isActive = tab.key === activeClassificationKey;
                      return (
                        <Pressable
                          key={tab.key}
                          onPress={() =>
                            setSelectedClassOverride({
                              scopeKey: classificationScopeKey,
                              value: tab.key,
                            })
                          }
                          style={({ pressed }) =>
                            pressed ? { opacity: 0.8 } : undefined
                          }
                          className={`rounded-xl border px-3.5 py-2 ${
                            isActive
                              ? 'bg-slate-100 border-slate-100'
                              : 'bg-slate-900 border-slate-800'
                          }`}
                          accessibilityRole="button"
                        >
                          <Text
                            className={`text-xs font-bold ${
                              isActive ? 'text-slate-950' : 'text-slate-300'
                            }`}
                          >
                            {tab.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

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
                <View className="rounded-2xl border border-slate-800 bg-slate-900 p-5 items-center">
                  <Text className="text-sm text-slate-400">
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
