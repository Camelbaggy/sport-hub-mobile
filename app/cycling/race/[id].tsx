import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Share,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Eye, EyeOff, Share2 } from 'lucide-react-native';

import {
  buildRaceDeepLink,
  buildRiderDeepLink,
  fetchRaceDetail,
  flagCodeToEmoji,
  formatGapSeconds,
  formatRank,
  formatStageChip,
  formatStageType,
  formatTimeSeconds,
  getCategoryMeta,
} from '@/portals/cycling/api';
import {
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

const ACCENT = '#6AA9FF';
const ACCENT_SOFT = 'rgba(106, 169, 255, 0.16)';
const SEG_BG = '#18202E';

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

const FRENCH_MONTHS_SHORT = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
] as const;

function paramStr(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0]?.trim() ?? '';
  return val?.trim() ?? '';
}

function parseIsoDate(
  iso?: string | null,
): { year: number; month: number; day: number } | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function formatShortChipDate(isoDate?: string | null): string {
  const p = parseIsoDate(isoDate);
  if (!p) return '';
  return `${p.day} ${FRENCH_MONTHS_SHORT[p.month - 1].replace(/\.$/, '')}`;
}

function formatFrenchDateLong(isoDate?: string | null): string {
  const p = parseIsoDate(isoDate);
  if (!p) return isoDate ?? '';
  return `${p.day} ${FRENCH_MONTHS_SHORT[p.month - 1]} ${p.year}`;
}

function formatDateRange(
  startDate?: string | null,
  endDate?: string | null,
): string {
  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);
  if (!start && !end) return startDate ?? endDate ?? '';
  if (
    start &&
    (!end ||
      (start.year === end.year &&
        start.month === end.month &&
        start.day === end.day))
  ) {
    return `${start.day} ${FRENCH_MONTHS_SHORT[start.month - 1]} ${start.year}`;
  }
  if (!start && end) {
    return `${end.day} ${FRENCH_MONTHS_SHORT[end.month - 1]} ${end.year}`;
  }
  if (start && end) {
    if (start.year === end.year && start.month === end.month) {
      return `${start.day}–${end.day} ${FRENCH_MONTHS_SHORT[start.month - 1]} ${start.year}`;
    }
    if (start.year === end.year) {
      return `${start.day} ${FRENCH_MONTHS_SHORT[start.month - 1]} – ${end.day} ${FRENCH_MONTHS_SHORT[end.month - 1]} ${start.year}`;
    }
    return `${start.day} ${FRENCH_MONTHS_SHORT[start.month - 1]} ${start.year} – ${end.day} ${FRENCH_MONTHS_SHORT[end.month - 1]} ${end.year}`;
  }
  return '';
}

function getClimbCategoryStyle(category?: string | null): {
  bg: string;
  text: string;
} {
  const cat = (category ?? '').toUpperCase().trim();
  if (cat === 'HC') return { bg: '#111827', text: '#FFFFFF' };
  if (cat === '1' || cat === 'CAT.1' || cat === '1ERE') {
    return { bg: '#EA580C', text: '#FFFFFF' };
  }
  if (cat === '2' || cat === 'CAT.2') return { bg: '#F59E0B', text: '#111827' };
  if (cat === '3' || cat === 'CAT.3') return { bg: '#0EA5E9', text: '#FFFFFF' };
  if (cat === '4' || cat === 'CAT.4') return { bg: '#64748B', text: '#FFFFFF' };
  return { bg: '#EF4444', text: '#FFFFFF' };
}

function findLeaderRow(rows?: CyclingResultRow[]): CyclingResultRow | undefined {
  if (!Array.isArray(rows) || rows.length === 0) return undefined;
  return rows.find((row) => row.rank === 1 && !row.status) ?? rows[0];
}

function ToggleSwitch({
  label,
  value,
  onToggle,
}: {
  label: string;
  value: boolean;
  onToggle: () => void;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.78}
      onPress={onToggle}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
      }}
    >
      <View
        style={{
          width: 34,
          height: 20,
          borderRadius: 99,
          backgroundColor: value ? ACCENT : COLORS.border,
          padding: 2,
          justifyContent: 'center',
          alignItems: value ? 'flex-end' : 'flex-start',
        }}
      >
        <View
          style={{
            width: 16,
            height: 16,
            borderRadius: 8,
            backgroundColor: '#FFFFFF',
          }}
        />
      </View>
      <Text style={{ fontSize: 12.5, fontWeight: '600', color: COLORS.text }}>
        {label}
      </Text>
    </TouchableOpacity>
  );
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
    parsedSeason != null && Number.isFinite(parsedSeason)
      ? parsedSeason
      : undefined;
  const source: CyclingSeasonSource | undefined =
    sourceRaw === 'live' || sourceRaw === 'archive' ? sourceRaw : undefined;

  const { isSpoilerHidden } = usePreferences();
  const { getFavoritesBySport } = useFavorites();

  const spoilerHidden = isSpoilerHidden('cycling');
  const [localReveal, setLocalReveal] = useState(false);
  const hideResults = spoilerHidden && !localReveal;

  const [frenchOnlyResults, setFrenchOnlyResults] = useState(false);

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
  const isStageRace = race?.race_type === 'stage_race';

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
        if (matchedIndex >= 0) return matchedIndex;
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

  const showStageSelector = isStageRace || stages.length > 1 || hasFinal;

  const favoriteRiderIds = useMemo(() => {
    const cyclingFavs = getFavoritesBySport('cycling');
    const ids = new Set<string>();
    for (const fav of cyclingFavs) {
      if (fav.entityType === 'rider') ids.add(fav.entityId);
    }
    return ids;
  }, [getFavoritesBySport]);

  // 3-column Podium when finished (2nd | 1st | 3rd)
  const podiumRows = useMemo(() => {
    if (!race || race.status !== 'finished') return [];
    const generalRows: CyclingResultRow[] =
      race.final?.gc && race.final.gc.length > 0
        ? race.final.gc
        : stages[0]?.results?.stage ?? stages[0]?.results?.gc ?? [];

    const top3 = generalRows
      .filter(
        (r) =>
          r.rider_id &&
          r.rank != null &&
          !r.status &&
          r.rank >= 1 &&
          r.rank <= 3,
      )
      .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))
      .slice(0, 3);

    if (top3.length < 3) return top3;
    // Order: 2nd | 1st | 3rd
    return [top3[1], top3[0], top3[2]];
  }, [race, stages]);

  // Stage winner for Stage Head (.sc-win)
  const stageWinner = useMemo(() => {
    if (!race || !activeStage) return null;
    const rows = activeStage.results?.stage;
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const w = rows.find((r) => r.rank === 1 && !r.status && r.rider_id);
    if (!w) return null;
    const ref = race.riders?.[w.rider_id];
    if (!ref) return null;
    return { row: w, rider: ref };
  }, [race, activeStage]);

  const jerseyLeaders = useMemo<JerseyLeaderItem[]>(() => {
    if (!race || !isStageRace) return [];
    const sourceData =
      activeSelection === 'final' ? race.final : activeStage?.results;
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
  }, [activeSelection, activeStage?.results, isStageRace, race]);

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
          label: 'Jeunes',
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
        label: isStageRace ? 'Étape' : 'Classement',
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
        label: 'Jeunes',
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
  }, [activeSelection, activeStage?.results, isStageRace, race]);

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
    () =>
      classificationTabs.find((t) => t.key === activeClassificationKey) ?? null,
    [activeClassificationKey, classificationTabs],
  );

  // Filtered rows when "Français seulement" switch is toggled
  const displayedResultRows = useMemo(() => {
    if (!activeClassificationTab || activeClassificationTab.mode === 'teams') {
      return [];
    }
    if (!frenchOnlyResults) return activeClassificationTab.rows;
    return activeClassificationTab.rows.filter((r) => {
      const ref = race?.riders?.[r.rider_id];
      return Boolean(
        ref?.is_french || ref?.nationality?.toUpperCase() === 'FRA',
      );
    });
  }, [activeClassificationTab, frenchOnlyResults, race?.riders]);

  const displayedTeamRows = useMemo(() => {
    if (!activeClassificationTab || activeClassificationTab.mode !== 'teams') {
      return [];
    }
    const rows = activeClassificationTab.teamRows ?? [];
    if (!frenchOnlyResults) return rows;
    return rows.filter((t) => t.nationality?.toUpperCase() === 'FRA');
  }, [activeClassificationTab, frenchOnlyResults]);

  const activeRowsCount =
    activeClassificationTab?.mode === 'teams'
      ? displayedTeamRows.length
      : displayedResultRows.length;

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
    router.push(
      buildRiderDeepLink(riderId, { season: effectiveSeason }) as Href,
    );
  };

  const catMeta = getCategoryMeta(race?.category);
  const flagEmoji = flagCodeToEmoji(race?.flag ?? race?.country);
  const dateRangeLabel = formatDateRange(race?.start_date, race?.end_date);
  const isOngoing =
    (race?.status ?? '').toLowerCase() === 'in_progress' ||
    (race?.status ?? '').toLowerCase() === 'ongoing' ||
    (race?.status ?? '').toLowerCase() === 'live';

  const stagesDone = race?.stages_done ?? 0;
  const stagesTotal = race?.stages_total ?? 0;
  const progressPct =
    stagesTotal > 0
      ? Math.min(100, Math.round((stagesDone / stagesTotal) * 100))
      : 0;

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

  const summaryTag =
    activeStage?.summary_source === 'gemini'
      ? 'IA'
      : activeStage?.summary_source === 'fallback'
        ? 'automatique'
        : null;

  const stageRoute = activeStage?.route;
  const hasRouteContent = Boolean(
    stageRoute &&
      (stageRoute.distance_km != null ||
        stageRoute.elevation_m != null ||
        stageRoute.profile ||
        (stageRoute.climbs && stageRoute.climbs.length > 0) ||
        (stageRoute.cobbles && stageRoute.cobbles.length > 0)),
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
            <TouchableOpacity
              activeOpacity={0.78}
              onPress={() => void handleShare()}
              style={{
                width: 34,
                height: 34,
                borderRadius: RADIUS.md,
                backgroundColor: COLORS.surface,
                borderWidth: 1,
                borderColor: COLORS.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
              accessibilityRole="button"
              accessibilityLabel="Partager"
            >
              <Share2 size={16} color={COLORS.text} />
            </TouchableOpacity>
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
          <ActivityIndicator size="large" color={ACCENT} />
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
              tintColor={ACCENT}
            />
          }
        >
          {/* 1. Full Category-Colored Hero Banner (.une.ed-ban) */}
          <View
            style={{
              backgroundColor: catMeta.bgHex,
              borderRadius: 14,
              padding: 16,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}
            >
              {flagEmoji ? (
                <Text style={{ fontSize: 20 }}>{flagEmoji}</Text>
              ) : null}
              <Text
                style={{
                  flex: 1,
                  fontSize: 20,
                  fontWeight: '800',
                  color: '#FFFFFF',
                  lineHeight: 24,
                  letterSpacing: -0.3,
                }}
              >
                {race.name}
              </Text>
            </View>

            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 8,
                marginTop: 6,
              }}
            >
              {dateRangeLabel ? (
                <Text
                  style={[
                    TABULAR_NUMS,
                    {
                      fontSize: 13.5,
                      fontWeight: '600',
                      color: 'rgba(255, 255, 255, 0.92)',
                    },
                  ]}
                >
                  {dateRangeLabel}
                </Text>
              ) : null}

              {(race.uci_class || race.category) ? (
                <View
                  style={{
                    backgroundColor: 'rgba(0, 0, 0, 0.30)',
                    borderWidth: 1,
                    borderColor: 'rgba(255, 255, 255, 0.55)',
                    borderRadius: RADIUS.pill,
                    paddingHorizontal: 8,
                    paddingVertical: 1.5,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 10.5,
                      fontWeight: '700',
                      color: '#FFFFFF',
                    }}
                  >
                    {(race.uci_class && race.uci_class.trim()) ||
                      catMeta.shortLabel}
                  </Text>
                </View>
              ) : null}

              {isStageRace && (
                <View
                  style={{
                    backgroundColor: 'rgba(0, 0, 0, 0.30)',
                    borderWidth: 1,
                    borderColor: isOngoing
                      ? '#34D399'
                      : 'rgba(255, 255, 255, 0.55)',
                    borderRadius: RADIUS.pill,
                    paddingHorizontal: 8,
                    paddingVertical: 1.5,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 10.5,
                      fontWeight: '700',
                      color: isOngoing ? '#34D399' : '#FFFFFF',
                    }}
                  >
                    {isOngoing ? 'en cours' : 'terminée'}
                  </Text>
                </View>
              )}
            </View>

            {/* Stage progress bar if ongoing stage race */}
            {isStageRace && isOngoing && stagesTotal > 0 && (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  marginTop: 12,
                }}
              >
                <View
                  style={{
                    flex: 1,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: 'rgba(0, 0, 0, 0.30)',
                    overflow: 'hidden',
                  }}
                >
                  <View
                    style={{
                      width: `${progressPct}%`,
                      height: '100%',
                      backgroundColor: '#FFFFFF',
                      borderRadius: 3,
                    }}
                  />
                </View>
                <Text
                  style={[
                    TABULAR_NUMS,
                    { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
                  ]}
                >
                  {stagesDone} / {stagesTotal} étapes
                </Text>
              </View>
            )}
          </View>

          {/* Spoiler-Free Banner */}
          {hideResults ? (
            <View
              style={{
                borderRadius: RADIUS.card,
                borderWidth: 1,
                borderColor: ACCENT,
                backgroundColor: ACCENT_SOFT,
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
                    backgroundColor: 'rgba(106, 169, 255, 0.22)',
                    borderWidth: 1,
                    borderColor: ACCENT,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <EyeOff size={17} color={ACCENT} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: 13.5,
                      fontWeight: '700',
                      color: COLORS.text,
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
                    Les podiums, maillots, résumés et classements sont masqués.
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                activeOpacity={0.78}
                onPress={() => setLocalReveal(true)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 7,
                  borderRadius: RADIUS.md,
                  backgroundColor: ACCENT,
                  paddingVertical: 10,
                  paddingHorizontal: 14,
                }}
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
              </TouchableOpacity>
            </View>
          ) : null}

          {/* 2. 3-Column Podium (2nd | 1st elevated gold border | 3rd) when finished */}
          {!hideResults && podiumRows.length > 0 && (
            <View>
              <SectionHeader title="Podium" accentColor={ACCENT} />
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-end',
                  gap: 8,
                  paddingTop: 6,
                }}
              >
                {podiumRows.map((row) => {
                  const rank = row.rank ?? 1;
                  const isFirst = rank === 1;
                  const ref = race.riders?.[row.rider_id];
                  const rFlag = flagCodeToEmoji(ref?.flag ?? ref?.nationality);
                  const badgeBg =
                    rank === 1
                      ? COLORS.gold
                      : rank === 2
                        ? COLORS.silver
                        : COLORS.bronze;

                  return (
                    <TouchableOpacity
                      key={`pod-${rank}-${row.rider_id}`}
                      activeOpacity={0.78}
                      onPress={() => handleOpenRider(row.rider_id)}
                      accessibilityRole="button"
                      style={{
                        flex: 1,
                        backgroundColor: COLORS.surface,
                        borderWidth: isFirst ? 1.5 : 1,
                        borderColor: isFirst ? COLORS.gold : COLORS.border,
                        borderRadius: RADIUS.sm,
                        paddingVertical: isFirst ? 12 : 9,
                        paddingHorizontal: 6,
                        alignItems: 'center',
                        marginBottom: isFirst ? 6 : 0,
                      }}
                    >
                      <View
                        style={{
                          minWidth: 28,
                          height: 22,
                          borderRadius: 6,
                          backgroundColor: badgeBg,
                          alignItems: 'center',
                          justifyContent: 'center',
                          paddingHorizontal: 6,
                        }}
                      >
                        <Text
                          style={[
                            TABULAR_NUMS,
                            {
                              fontSize: 12.5,
                              fontWeight: '800',
                              color: COLORS.onBright,
                            },
                          ]}
                        >
                          {rank}
                        </Text>
                      </View>

                      {rFlag ? (
                        <Text style={{ fontSize: 15, marginTop: 6 }}>
                          {rFlag}
                        </Text>
                      ) : null}

                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: COLORS.text,
                          textAlign: 'center',
                          marginTop: 3,
                          lineHeight: 15,
                        }}
                        numberOfLines={2}
                      >
                        {ref?.name ?? row.rider_id}
                      </Text>

                      {ref?.team ? (
                        <Text
                          style={{
                            fontSize: 10.5,
                            color: COLORS.textMuted,
                            textAlign: 'center',
                            marginTop: 2,
                          }}
                          numberOfLines={1}
                        >
                          {ref.team}
                        </Text>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          {/* 3. Stage Picker: Stages FIRST, Final (général) LAST, active filled with category color */}
          {showStageSelector && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6, paddingVertical: 2 }}
            >
              {stages.map((stage, index) => {
                const isSelected = activeSelection === index;
                const shortDate = formatShortChipDate(stage.date);
                return (
                  <TouchableOpacity
                    activeOpacity={0.78}
                    key={`stage-${stage.number ?? index}-${index}`}
                    onPress={() =>
                      setSelectedStageOverride({
                        raceKey: raceInstanceKey,
                        value: index,
                      })
                    }
                    style={{
                      minWidth: 54,
                      borderRadius: RADIUS.md,
                      borderWidth: 1,
                      paddingHorizontal: 11,
                      paddingVertical: 6,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: isSelected
                        ? catMeta.bgHex
                        : COLORS.surface,
                      borderColor: isSelected ? catMeta.bgHex : COLORS.border,
                    }}
                    accessibilityRole="button"
                  >
                    <Text
                      style={[
                        TABULAR_NUMS,
                        {
                          fontSize: 12.5,
                          fontWeight: '700',
                          color: isSelected ? '#FFFFFF' : COLORS.text,
                        },
                      ]}
                    >
                      {formatStageChip(stage.number)}
                    </Text>
                    {shortDate ? (
                      <Text
                        style={[
                          TABULAR_NUMS,
                          {
                            fontSize: 10,
                            fontWeight: '500',
                            color: isSelected
                              ? 'rgba(255, 255, 255, 0.85)'
                              : COLORS.textMuted,
                            marginTop: 1,
                          },
                        ]}
                      >
                        {shortDate}
                      </Text>
                    ) : null}
                  </TouchableOpacity>
                );
              })}

              {hasFinal && (
                <TouchableOpacity
                  activeOpacity={0.78}
                  onPress={() =>
                    setSelectedStageOverride({
                      raceKey: raceInstanceKey,
                      value: 'final',
                    })
                  }
                  style={{
                    minWidth: 58,
                    borderRadius: RADIUS.md,
                    borderWidth: 1,
                    paddingHorizontal: 11,
                    paddingVertical: 6,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor:
                      activeSelection === 'final'
                        ? catMeta.bgHex
                        : COLORS.surface,
                    borderColor:
                      activeSelection === 'final'
                        ? catMeta.bgHex
                        : COLORS.border,
                  }}
                  accessibilityRole="button"
                >
                  <Text
                    style={{
                      fontSize: 12.5,
                      fontWeight: '700',
                      color:
                        activeSelection === 'final' ? '#FFFFFF' : COLORS.text,
                    }}
                  >
                    Final
                  </Text>
                  <Text
                    style={{
                      fontSize: 10,
                      fontWeight: '500',
                      color:
                        activeSelection === 'final'
                          ? 'rgba(255, 255, 255, 0.85)'
                          : COLORS.textMuted,
                      marginTop: 1,
                    }}
                  >
                    général
                  </Text>
                </TouchableOpacity>
              )}
            </ScrollView>
          )}

          {/* 4. Stage Head (with stage winner strip .sc-win) */}
          {isStageRace && (activeStage || activeSelection === 'final') && (
            <Card compact style={{ gap: 8 }}>
              {activeSelection === 'final' ? (
                <View>
                  <Text
                    style={{
                      fontSize: 15.5,
                      fontWeight: '700',
                      color: COLORS.text,
                    }}
                  >
                    Classements finaux
                  </Text>
                  {race.stages_done ? (
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 12.5, color: COLORS.textMuted, marginTop: 2 },
                      ]}
                    >
                      Après {race.stages_done} étape
                      {race.stages_done > 1 ? 's' : ''}
                    </Text>
                  ) : null}
                </View>
              ) : activeStage ? (
                <>
                  <View>
                    <Text
                      style={{
                        fontSize: 15.5,
                        fontWeight: '700',
                        color: COLORS.text,
                        lineHeight: 20,
                      }}
                    >
                      {activeStage.name ||
                        (activeStage.number === 0
                          ? 'Prologue'
                          : activeStage.number != null
                            ? `Étape ${activeStage.number}`
                            : 'Étape')}
                      {activeStage.start || activeStage.finish
                        ? ` · ${activeStage.start ?? ''}${
                            activeStage.start &&
                            activeStage.finish &&
                            activeStage.start !== activeStage.finish
                              ? ` → ${activeStage.finish}`
                              : !activeStage.start
                                ? (activeStage.finish ?? '')
                                : ''
                          }`
                        : ''}
                    </Text>
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
                      ]}
                    >
                      {[
                        activeStage.date
                          ? formatFrenchDateLong(activeStage.date)
                          : null,
                        activeStage.type
                          ? formatStageType(activeStage.type)
                          : null,
                        activeStage.route?.distance_km != null
                          ? `${activeStage.route.distance_km} km`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>

                  {/* Stage winner strip */}
                  {!hideResults && stageWinner && (
                    <TouchableOpacity
                      activeOpacity={0.78}
                      onPress={() => handleOpenRider(stageWinner.row.rider_id)}
                      accessibilityRole="button"
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        paddingTop: 8,
                        borderTopWidth: 1,
                        borderTopColor: COLORS.borderSubtle,
                      }}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text
                          style={{
                            fontSize: 10,
                            fontWeight: '700',
                            textTransform: 'uppercase',
                            letterSpacing: 0.5,
                            color: COLORS.textMuted,
                          }}
                        >
                          Vainqueur de l’étape
                        </Text>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 5,
                            marginTop: 2,
                          }}
                        >
                          <Text style={{ fontSize: 13 }}>
                            {flagCodeToEmoji(
                              stageWinner.rider.flag ??
                                stageWinner.rider.nationality,
                            )}
                          </Text>
                          <Text
                            style={{
                              fontSize: 13.5,
                              fontWeight: '700',
                              color: COLORS.text,
                              flexShrink: 1,
                            }}
                            numberOfLines={1}
                          >
                            {stageWinner.rider.name}
                          </Text>
                          {stageWinner.rider.is_french ? (
                            <View
                              style={{
                                borderRadius: RADIUS.pill,
                                backgroundColor: ACCENT_SOFT,
                                borderWidth: 1,
                                borderColor: ACCENT,
                                paddingHorizontal: 5,
                                paddingVertical: 0.5,
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 9.5,
                                  fontWeight: '700',
                                  color: ACCENT,
                                }}
                              >
                                FR
                              </Text>
                            </View>
                          ) : null}
                        </View>
                        {stageWinner.rider.team ? (
                          <Text
                            style={{
                              fontSize: 11.5,
                              color: COLORS.textMuted,
                              marginTop: 1,
                            }}
                            numberOfLines={1}
                          >
                            {stageWinner.rider.team}
                          </Text>
                        ) : null}
                      </View>
                      {stageWinner.row.time_s != null ? (
                        <Text
                          style={[
                            TABULAR_NUMS,
                            {
                              fontSize: 13,
                              fontWeight: '700',
                              color: COLORS.text,
                            },
                          ]}
                        >
                          {formatTimeSeconds(stageWinner.row.time_s)}
                        </Text>
                      ) : null}
                    </TouchableOpacity>
                  )}
                </>
              ) : null}
            </Card>
          )}

          {/* 5. Jerseys (2-col grid for stage races) */}
          {!hideResults && jerseyLeaders.length > 0 && (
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
          )}

          {/* 6. Open AI Summary Card */}
          {!hideResults && activeStage?.ai_summary ? (
            <Card compact style={{ gap: 8 }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  borderBottomWidth: 1,
                  borderBottomColor: COLORS.borderSubtle,
                  paddingBottom: 6,
                }}
              >
                <View
                  style={{
                    width: 4,
                    height: 14,
                    borderRadius: 2,
                    backgroundColor: ACCENT,
                    marginRight: 8,
                  }}
                />
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight: '700',
                    color: COLORS.text,
                  }}
                >
                  Résumé
                </Text>
                {summaryTag ? (
                  <View
                    style={{
                      marginLeft: 7,
                      borderRadius: RADIUS.pill,
                      backgroundColor: ACCENT_SOFT,
                      paddingHorizontal: 7,
                      paddingVertical: 1.5,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 10.5,
                        fontWeight: '700',
                        color: ACCENT,
                      }}
                    >
                      {summaryTag}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text
                style={{
                  fontSize: 13.5,
                  color: COLORS.textSecondary,
                  lineHeight: 20,
                }}
              >
                {activeStage.ai_summary}
              </Text>
            </Card>
          ) : null}

          {/* 7. French Highlights Card */}
          {!hideResults && (hasFrenchHighlights || fallbackBestFrench) && (
            <Card compact style={{ gap: 6 }}>
              <SectionHeader
                title={hasFrenchHighlights ? 'Les Français' : 'Meilleur Français'}
                accentColor={ACCENT}
                style={{ marginBottom: 2 }}
              />

              {hasFrenchHighlights ? (
                <View>
                  {frenchHighlights.map((highlight, idx) => (
                    <TouchableOpacity
                      activeOpacity={0.78}
                      key={`fr-${highlight.rider.id}-${idx}`}
                      onPress={() => handleOpenRider(highlight.rider.id)}
                      accessibilityRole="button"
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        paddingVertical: 7,
                        borderTopWidth: idx === 0 ? 0 : 1,
                        borderTopColor: COLORS.borderSubtle,
                      }}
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
                        <Text
                          style={{
                            fontSize: 13,
                            fontWeight: '700',
                            color: COLORS.text,
                            flex: 1,
                          }}
                          numberOfLines={1}
                        >
                          {highlight.rider.name}
                        </Text>
                      </View>
                      <Text
                        style={[
                          TABULAR_NUMS,
                          { fontSize: 11.5, color: COLORS.textMuted },
                        ]}
                      >
                        {highlight.stage_rank != null
                          ? formatRank(highlight.stage_rank)
                          : ''}
                        {highlight.gc_rank != null
                          ? `${highlight.stage_rank != null ? ' · ' : ''}${formatRank(highlight.gc_rank)} au gén.${
                              highlight.gc_gap_s
                                ? ` ${formatGapSeconds(highlight.gc_gap_s)}`
                                : ''
                            }`
                          : ''}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : fallbackBestFrench ? (
                <TouchableOpacity
                  activeOpacity={0.78}
                  onPress={() => handleOpenRider(fallbackBestFrench.rider.id)}
                  accessibilityRole="button"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    paddingVertical: 6,
                  }}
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
                    <Text style={{ fontSize: 13.5 }}>🇫🇷</Text>
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: '700',
                        color: COLORS.text,
                        flex: 1,
                      }}
                      numberOfLines={1}
                    >
                      {fallbackBestFrench.rider.name}
                    </Text>
                  </View>
                  <Text
                    style={[
                      TABULAR_NUMS,
                      { fontSize: 12, fontWeight: '700', color: ACCENT },
                    ]}
                  >
                    {formatRank(fallbackBestFrench.rank)}
                    {fallbackBestFrench.classification === 'gc'
                      ? ' au gén.'
                      : ''}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </Card>
          )}

          {/* 8. Route Card */}
          {hasRouteContent && stageRoute && (
            <Card compact style={{ gap: 10 }}>
              <SectionHeader
                title="Parcours"
                accentColor={ACCENT}
                style={{ marginBottom: 0 }}
              />

              {/* Stats row (.stats) */}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {stageRoute.distance_km != null && (
                  <View
                    style={{
                      flex: 1,
                      minWidth: 80,
                      backgroundColor: SEG_BG,
                      borderRadius: RADIUS.sm,
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                    }}
                  >
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 15, fontWeight: '800', color: COLORS.text },
                      ]}
                    >
                      {stageRoute.distance_km} km
                    </Text>
                    <Text
                      style={{
                        fontSize: 10,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.4,
                        color: COLORS.textMuted,
                        marginTop: 1,
                      }}
                    >
                      Distance
                    </Text>
                  </View>
                )}

                {stageRoute.elevation_m != null && (
                  <View
                    style={{
                      flex: 1,
                      minWidth: 80,
                      backgroundColor: SEG_BG,
                      borderRadius: RADIUS.sm,
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                    }}
                  >
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 15, fontWeight: '800', color: COLORS.text },
                      ]}
                    >
                      {stageRoute.elevation_m} m
                    </Text>
                    <Text
                      style={{
                        fontSize: 10,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.4,
                        color: COLORS.textMuted,
                        marginTop: 1,
                      }}
                    >
                      Dénivelé +
                    </Text>
                  </View>
                )}

                {stageRoute.profile ? (
                  <View
                    style={{
                      flex: 1,
                      minWidth: 80,
                      backgroundColor: SEG_BG,
                      borderRadius: RADIUS.sm,
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: '800',
                        color: ACCENT,
                      }}
                      numberOfLines={1}
                    >
                      {stageRoute.profile}
                    </Text>
                    <Text
                      style={{
                        fontSize: 10,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.4,
                        color: COLORS.textMuted,
                        marginTop: 1,
                      }}
                    >
                      Profil
                    </Text>
                  </View>
                ) : null}
              </View>

              {/* Climbs (.poi) */}
              {Array.isArray(stageRoute.climbs) &&
                stageRoute.climbs.length > 0 && (
                  <View>
                    <Text
                      style={{
                        fontSize: 10.5,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.6,
                        color: COLORS.textMuted,
                        marginBottom: 4,
                      }}
                    >
                      Difficultés ({stageRoute.climbs.length})
                    </Text>
                    {stageRoute.climbs.map((climb, idx) => {
                      const cStyle = getClimbCategoryStyle(climb.category);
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
                            gap: 8,
                            paddingVertical: 6,
                            borderTopWidth: 1,
                            borderTopColor: COLORS.borderSubtle,
                          }}
                        >
                          <View
                            style={{
                              flex: 1,
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 6,
                              minWidth: 0,
                            }}
                          >
                            {climb.category ? (
                              <View
                                style={{
                                  borderRadius: 4,
                                  paddingHorizontal: 5,
                                  paddingVertical: 1,
                                  backgroundColor: cStyle.bg,
                                }}
                              >
                                <Text
                                  style={{
                                    fontSize: 10,
                                    fontWeight: '800',
                                    color: cStyle.text,
                                  }}
                                >
                                  {climb.category}
                                </Text>
                              </View>
                            ) : null}
                            <Text
                              style={{
                                fontSize: 12.5,
                                fontWeight: '600',
                                color: COLORS.text,
                                flex: 1,
                              }}
                              numberOfLines={1}
                            >
                              {climb.name}
                            </Text>
                          </View>
                          {details.length > 0 ? (
                            <Text
                              style={[
                                TABULAR_NUMS,
                                { fontSize: 11.5, color: COLORS.textMuted },
                              ]}
                            >
                              {details.join(' · ')}
                            </Text>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                )}

              {/* Cobbles */}
              {Array.isArray(stageRoute.cobbles) &&
                stageRoute.cobbles.length > 0 && (
                  <View>
                    <Text
                      style={{
                        fontSize: 10.5,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.6,
                        color: COLORS.textMuted,
                        marginBottom: 4,
                      }}
                    >
                      Secteurs pavés ({stageRoute.cobbles.length})
                    </Text>
                    {stageRoute.cobbles.map((cobble, idx) => {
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
                            gap: 8,
                            paddingVertical: 6,
                            borderTopWidth: 1,
                            borderTopColor: COLORS.borderSubtle,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12.5,
                              fontWeight: '600',
                              color: COLORS.text,
                              flex: 1,
                            }}
                            numberOfLines={1}
                          >
                            {cobble.name}
                          </Text>
                          {details.length > 0 ? (
                            <Text
                              style={[
                                TABULAR_NUMS,
                                { fontSize: 11.5, color: COLORS.textMuted },
                              ]}
                            >
                              {details.join(' · ')}
                            </Text>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                )}
            </Card>
          )}

          {/* 9. Results Card (subtabs + Français seulement switch + rows) */}
          {!hideResults && (
            <View
              style={{
                borderRadius: RADIUS.card,
                borderWidth: 1,
                borderColor: COLORS.border,
                backgroundColor: COLORS.surface,
                overflow: 'hidden',
              }}
            >
              {classificationTabs.length > 0 && activeClassificationKey ? (
                <>
                  <TabsBar
                    tabs={standingsTabItems}
                    activeKey={activeClassificationKey}
                    onChange={(key) =>
                      setSelectedClassOverride({
                        scopeKey: classificationScopeKey,
                        value: key,
                      })
                    }
                    accentColor={ACCENT}
                  />

                  {/* Table Tools: Français seulement switch + count */}
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 12,
                      paddingVertical: 9,
                      borderBottomWidth: 1,
                      borderBottomColor: COLORS.border,
                    }}
                  >
                    <ToggleSwitch
                      label="Français seulement"
                      value={frenchOnlyResults}
                      onToggle={() => setFrenchOnlyResults((prev) => !prev)}
                    />
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 12, color: COLORS.textMuted },
                      ]}
                    >
                      {activeRowsCount}
                    </Text>
                  </View>

                  {activeClassificationTab && (
                    <ResultsTable
                      key={`${classificationScopeKey}:${activeClassificationTab.key}:${frenchOnlyResults ? 'fr' : 'all'}`}
                      rows={displayedResultRows}
                      teamRows={displayedTeamRows}
                      ridersMap={race.riders}
                      mode={activeClassificationTab.mode}
                      favoriteRiderIds={favoriteRiderIds}
                      onPressRider={handleOpenRider}
                    />
                  )}
                </>
              ) : (
                <View style={{ padding: 24, alignItems: 'center' }}>
                  <Text style={{ fontSize: 13, color: COLORS.textMuted }}>
                    Classement non publié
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
