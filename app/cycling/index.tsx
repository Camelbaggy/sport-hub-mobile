import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowLeft,
  Calendar,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  EyeOff,
  Flame,
  Search,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react-native';

import {
  CYCLING_CATEGORIES,
  buildRaceDeepLink,
  buildRiderDeepLink,
  fetchAllAvailableSeasons,
  fetchRanking,
  fetchSeasonIndex,
  flagCodeToEmoji,
  formatRank,
  formatStageChip,
  getCategoryMeta,
} from '@/portals/cycling/api';
import { CategoryBadge, RaceCard } from '@/portals/cycling/components';
import type {
  CyclingCategory,
  CyclingFrenchWin,
  CyclingLatestItem,
  CyclingRaceSummary,
  CyclingRankingRow,
  CyclingSeasonOption,
  CyclingUpcomingRace,
  FdjUnitedSeriesPayload,
} from '@/portals/cycling/types';
import { normalizeText } from '@/portals/http';
import { usePreferences } from '@/store';
import { Badge, Card, EmptyState, PortalIcon, SpoilerText } from '@/ui';

const ACCENT = '#F59E0B';
const CALENDAR_PAGE_SIZE = 40;
const RANKING_PAGE_SIZE = 50;

type CyclingTabKey = 'latest' | 'calendar' | 'french_wins' | 'ranking';
type CategoryFilter = 'all' | CyclingCategory;
type StatusFilter = 'all' | 'ongoing' | 'finished' | 'upcoming';

const MAIN_TABS: readonly { key: CyclingTabKey; label: string }[] = [
  { key: 'latest', label: 'Dernières' },
  { key: 'calendar', label: 'Calendrier' },
  { key: 'french_wins', label: 'Victoires FR' },
  { key: 'ranking', label: 'UCI' },
];

const STATUS_FILTERS: readonly { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'Toutes' },
  { key: 'ongoing', label: 'En cours' },
  { key: 'finished', label: 'Terminées' },
  { key: 'upcoming', label: 'À venir' },
];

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

const DEFAULT_SEASON_OPTION: CyclingSeasonOption = {
  season: 2026,
  source: 'live',
  isCurrent: true,
};

function readSingleParam(value: string | string[] | undefined): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (Array.isArray(value) && typeof value[0] === 'string') {
    const trimmed = value[0].trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return undefined;
}

function parseTabParam(value?: string): CyclingTabKey | null {
  if (
    value === 'latest' ||
    value === 'calendar' ||
    value === 'french_wins' ||
    value === 'ranking'
  ) {
    return value;
  }
  return null;
}

function parseCategoryParam(value?: string): CategoryFilter | null {
  if (!value) {
    return null;
  }
  if (value.toLowerCase() === 'all') {
    return 'all';
  }
  const exact = CYCLING_CATEGORIES.find(
    (cat) => cat.toLowerCase() === value.toLowerCase(),
  );
  return exact ?? null;
}

function parseIsoDate(iso?: string): { year: number; month: number; day: number } | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function formatFrenchDate(iso?: string): string | null {
  const parsed = parseIsoDate(iso);
  if (!parsed) {
    return iso ?? null;
  }
  return `${parsed.day} ${FRENCH_MONTHS_SHORT[parsed.month - 1]} ${parsed.year}`;
}

function formatDateRange(startDate?: string, endDate?: string): string | null {
  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);

  if (!start && !end) {
    return startDate ?? endDate ?? null;
  }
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
  return null;
}

function isRaceOngoingStatus(status?: string): boolean {
  const normalized = (status ?? '').toLowerCase();
  return (
    normalized === 'in_progress' ||
    normalized === 'ongoing' ||
    normalized === 'live'
  );
}

function isRaceUpcomingStatus(status?: string): boolean {
  return (status ?? '').toLowerCase() === 'upcoming';
}

function matchesCategoryFilter(
  category: string | undefined,
  filter: CategoryFilter,
  raceId?: string,
  fdjRaceIds?: ReadonlySet<string>,
): boolean {
  if (filter === 'all') {
    return true;
  }
  if (filter === 'FDJ' && raceId && fdjRaceIds?.has(raceId)) {
    return true;
  }
  if (!category) {
    return false;
  }
  if (category === filter) {
    return true;
  }
  const meta = getCategoryMeta(category);
  return meta.key === filter;
}

function formatPoints(points: number): string {
  if (!Number.isFinite(points)) {
    return '—';
  }
  const rounded = Math.round(points);
  if (Math.abs(points - rounded) < 0.05) {
    return String(rounded);
  }
  return points.toFixed(1);
}

interface SearchInputBarProps {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
}

function SearchInputBar({
  value,
  onChangeText,
  placeholder,
}: SearchInputBarProps) {
  return (
    <View className="flex-row items-center bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5">
      <Search size={16} color="#94A3B8" style={{ marginRight: 8 }} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#64748B"
        autoCapitalize="none"
        autoCorrect={false}
        className="flex-1 text-sm text-slate-100 p-0"
      />
      {value.length > 0 && (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel="Effacer la recherche"
          hitSlop={8}
          className="ml-2 p-1 rounded-full bg-slate-800"
        >
          <X size={13} color="#CBD5E1" />
        </Pressable>
      )}
    </View>
  );
}

interface FdjStandingsCardProps {
  data: FdjUnitedSeriesPayload;
  expanded: boolean;
  collapsible: boolean;
  onToggle?: () => void;
}

function FdjStandingsCard({
  data,
  expanded,
  collapsible,
  onToggle,
}: FdjStandingsCardProps) {
  const rows = (data.individual ?? []).slice(0, 5);
  if (rows.length === 0) {
    return null;
  }

  return (
    <Card accentColor="#2563EB" className="border-blue-500/35">
      <Pressable
        onPress={collapsible ? onToggle : undefined}
        disabled={!collapsible}
        className="flex-row items-center justify-between"
      >
        <View className="flex-1 mr-2">
          <View className="flex-row items-center gap-2">
            <CategoryBadge category="FDJ" size="sm" />
            <Text className="text-sm font-bold text-slate-50">
              FDJ United Series
            </Text>
          </View>
          <Text className="text-xs text-slate-400 mt-1">
            Classement individuel — Top {rows.length}
            {data.updated ? ` • MAJ ${formatFrenchDate(data.updated) ?? data.updated}` : ''}
          </Text>
        </View>
        {collapsible && (
          <View className="w-8 h-8 rounded-lg bg-slate-800 items-center justify-center">
            {expanded ? (
              <ChevronUp size={16} color="#93C5FD" />
            ) : (
              <ChevronDown size={16} color="#93C5FD" />
            )}
          </View>
        )}
      </Pressable>

      {expanded && (
        <View className="mt-3 pt-2.5 border-t border-slate-800/80 gap-2">
          {rows.map((row) => (
            <View
              key={`${row.rank}-${row.rider}`}
              className="flex-row items-center justify-between"
            >
              <View className="flex-row items-center flex-1 mr-3 min-w-0">
                <View className="w-6 h-6 rounded-full bg-blue-500/15 border border-blue-500/30 items-center justify-center mr-2.5">
                  <Text className="text-[11px] font-bold text-blue-300">
                    {row.rank}
                  </Text>
                </View>
                <View className="flex-1 min-w-0">
                  <Text
                    className="text-xs font-semibold text-slate-100"
                    numberOfLines={1}
                  >
                    {row.rider}
                  </Text>
                  {row.team ? (
                    <Text
                      className="text-[11px] text-slate-400"
                      numberOfLines={1}
                    >
                      {row.team}
                    </Text>
                  ) : null}
                </View>
              </View>
              <View className="rounded-md bg-slate-800 px-2 py-0.5">
                <Text className="text-xs font-bold text-blue-300">
                  {formatPoints(row.points)} pts
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

interface UpcomingRaceCardProps {
  race: CyclingUpcomingRace;
}

function UpcomingRaceCard({ race }: UpcomingRaceCardProps) {
  const flagEmoji = flagCodeToEmoji(race.flag ?? race.country);
  const dateLabel = formatDateRange(race.start_date, race.end_date);

  return (
    <Card className="opacity-90">
      <View className="flex-row items-start justify-between gap-2">
        <View className="flex-row items-center gap-2 flex-1 min-w-0">
          <Text className="text-lg">{flagEmoji}</Text>
          <Text
            className="text-base font-bold text-slate-100 flex-1"
            numberOfLines={2}
          >
            {race.name}
          </Text>
        </View>
        <View className="flex-row items-center gap-1.5 shrink-0">
          <CategoryBadge
            category={race.category}
            uciClass={race.uci_class}
            size="sm"
          />
          <Badge variant="upcoming" label="À venir" />
        </View>
      </View>

      {dateLabel ? (
        <View className="mt-2 flex-row items-center gap-1.5">
          <Calendar size={12} color="#94A3B8" />
          <Text className="text-xs text-slate-400">{dateLabel}</Text>
        </View>
      ) : null}
    </Card>
  );
}

interface LatestResultCardProps {
  item: CyclingLatestItem;
  spoilerHidden: boolean;
  onPress: () => void;
}

function LatestResultCard({
  item,
  spoilerHidden,
  onPress,
}: LatestResultCardProps) {
  const dateLabel = formatFrenchDate(item.date);
  const stageLabel =
    item.label?.trim() ||
    (item.stage_number != null ? formatStageChip(item.stage_number) : null);

  const winner = item.winner;
  const winnerFlag = winner
    ? flagCodeToEmoji(winner.flag ?? winner.nationality)
    : '';
  const bestFrench = item.best_french;

  const spoilerResultText = (() => {
    const parts: string[] = [];
    if (winner?.name) {
      parts.push(
        `Vainqueur : ${winnerFlag ? `${winnerFlag} ` : ''}${winner.name}`,
      );
    }
    if (bestFrench?.rider?.name) {
      parts.push(
        `Meilleur FR : ${bestFrench.rider.name} (${formatRank(bestFrench.rank)})`,
      );
    }
    return parts.join(' • ');
  })();

  return (
    <Card onPress={onPress}>
      <View className="flex-row items-start justify-between gap-2">
        <View className="flex-1 min-w-0">
          <Text
            className="text-base font-bold text-slate-50"
            numberOfLines={2}
          >
            {item.race_name}
          </Text>
          <View className="mt-1 flex-row flex-wrap items-center gap-2">
            {stageLabel ? (
              <View className="rounded-md bg-amber-500/15 border border-amber-500/35 px-2 py-0.5">
                <Text className="text-[11px] font-semibold text-amber-300">
                  {stageLabel}
                </Text>
              </View>
            ) : null}
            {dateLabel ? (
              <View className="flex-row items-center gap-1">
                <Calendar size={12} color="#94A3B8" />
                <Text className="text-xs text-slate-400">{dateLabel}</Text>
              </View>
            ) : null}
          </View>
        </View>
        <ChevronRight size={18} color="#64748B" />
      </View>

      {(winner?.name || bestFrench?.rider?.name) && (
        <View className="mt-3 pt-2.5 border-t border-slate-800/80">
          {spoilerHidden ? (
            <SpoilerText
              text={spoilerResultText}
              hidden={true}
              placeholder="Résultat masqué — toucher pour révéler"
              className="text-xs"
            />
          ) : (
            <View className="gap-1.5">
              {winner?.name ? (
                <View className="flex-row items-center gap-1.5">
                  <Trophy size={13} color={ACCENT} />
                  <Text className="text-xs text-slate-400">Vainqueur :</Text>
                  {winnerFlag ? (
                    <Text className="text-xs">{winnerFlag}</Text>
                  ) : null}
                  <Text
                    className="text-xs font-semibold text-slate-100 flex-1"
                    numberOfLines={1}
                  >
                    {winner.name}
                  </Text>
                </View>
              ) : null}

              {bestFrench?.rider?.name ? (
                <View className="flex-row items-center gap-1.5">
                  <View className="rounded bg-indigo-500/20 border border-indigo-400/40 px-1.5 py-0.5">
                    <Text className="text-[10px] font-bold text-indigo-300">
                      FR
                    </Text>
                  </View>
                  <Text
                    className="text-xs text-slate-300 flex-1"
                    numberOfLines={1}
                  >
                    Meilleur FR :{' '}
                    <Text className="font-semibold text-slate-100">
                      {bestFrench.rider.name}
                    </Text>{' '}
                    ({formatRank(bestFrench.rank)})
                  </Text>
                </View>
              ) : null}
            </View>
          )}
        </View>
      )}

      {!spoilerHidden && item.ai_summary ? (
        <View className="mt-2.5 pt-2 border-t border-slate-800/60 flex-row items-start gap-1.5">
          <Sparkles
            size={12}
            color="#FBBF24"
            style={{ marginTop: 2 }}
          />
          <Text
            className="text-xs text-slate-400 leading-relaxed flex-1"
            numberOfLines={2}
          >
            {item.ai_summary}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

interface FrenchWinCardProps {
  win: CyclingFrenchWin;
  spoilerHidden: boolean;
  onPressRider?: () => void;
  onPressRace: () => void;
}

function FrenchWinCard({
  win,
  spoilerHidden,
  onPressRider,
  onPressRace,
}: FrenchWinCardProps) {
  const dateLabel = formatFrenchDate(win.date);
  const stageLabel =
    win.label?.trim() ||
    (win.stage_number != null ? formatStageChip(win.stage_number) : null);

  return (
    <Card>
      <View className="flex-row items-center justify-between gap-2 mb-2">
        <View className="flex-row items-center gap-1.5">
          <Text className="text-base">🇫🇷</Text>
          {dateLabel ? (
            <Text className="text-xs text-slate-400">{dateLabel}</Text>
          ) : null}
        </View>
        {stageLabel ? (
          <View className="rounded-md bg-amber-500/15 border border-amber-500/35 px-2 py-0.5">
            <Text className="text-[11px] font-semibold text-amber-300">
              {stageLabel}
            </Text>
          </View>
        ) : null}
      </View>

      {spoilerHidden ? (
        <View className="mb-2.5">
          <SpoilerText
            text={`Vainqueur : ${win.rider}`}
            hidden={true}
            placeholder="Vainqueur masqué — toucher pour révéler"
            className="text-xs"
          />
        </View>
      ) : onPressRider ? (
        <Pressable
          onPress={onPressRider}
          style={({ pressed }) => [pressed ? { opacity: 0.75 } : undefined]}
          className="flex-row items-center justify-between py-1 mb-1.5"
        >
          <View className="flex-row items-center gap-2 flex-1 min-w-0">
            <Trophy size={15} color={ACCENT} />
            <Text
              className="text-base font-bold text-amber-300 flex-1"
              numberOfLines={1}
            >
              {win.rider}
            </Text>
          </View>
          <ChevronRight size={15} color="#F59E0B" />
        </Pressable>
      ) : (
        <View className="flex-row items-center gap-2 py-1 mb-1.5">
          <Trophy size={15} color={ACCENT} />
          <Text
            className="text-base font-bold text-slate-100 flex-1"
            numberOfLines={1}
          >
            {win.rider}
          </Text>
        </View>
      )}

      <Pressable
        onPress={onPressRace}
        style={({ pressed }) => [pressed ? { opacity: 0.75 } : undefined]}
        className="flex-row items-center justify-between pt-2 border-t border-slate-800/80"
      >
        <Text
          className="text-xs font-semibold text-slate-300 flex-1 mr-2"
          numberOfLines={2}
        >
          {win.race_name}
        </Text>
        <View className="flex-row items-center gap-0.5">
          <Text className="text-[11px] font-medium text-slate-400">Course</Text>
          <ChevronRight size={14} color="#94A3B8" />
        </View>
      </Pressable>
    </Card>
  );
}

interface RankingRowItemProps {
  row: CyclingRankingRow;
  onPress: () => void;
}

function RankingRowItem({ row, onPress }: RankingRowItemProps) {
  const flag = flagCodeToEmoji(row.nationality);
  const displayName = row.name || row.rider;
  const isFrench = row.nationality?.toUpperCase() === 'FRA';

  const delta =
    row.previous_rank != null && row.previous_rank > 0
      ? row.previous_rank - row.rank
      : null;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [pressed ? { opacity: 0.8 } : undefined]}
      className={`flex-row items-center px-3 py-3 border-b border-slate-800/70 ${
        isFrench ? 'bg-indigo-500/10' : 'bg-slate-900'
      }`}
    >
      {/* Rank + Delta */}
      <View className="w-12 items-center mr-2">
        <Text
          className={`text-sm font-bold ${
            row.rank <= 3 ? 'text-amber-400' : 'text-slate-100'
          }`}
        >
          {row.rank}
        </Text>
        {delta !== null ? (
          delta > 0 ? (
            <Text className="text-[10px] font-semibold text-emerald-400">
              ▲{delta}
            </Text>
          ) : delta < 0 ? (
            <Text className="text-[10px] font-semibold text-rose-400">
              ▼{Math.abs(delta)}
            </Text>
          ) : (
            <Text className="text-[10px] text-slate-500">—</Text>
          )
        ) : (
          <Text className="text-[10px] text-slate-600">—</Text>
        )}
      </View>

      {/* Flag */}
      <Text className="text-base mr-2.5">{flag}</Text>

      {/* Rider + Team */}
      <View className="flex-1 min-w-0 mr-2">
        <Text
          className="text-sm font-semibold text-slate-100"
          numberOfLines={1}
        >
          {displayName}
        </Text>
        {row.team ? (
          <Text className="text-xs text-slate-400 mt-0.5" numberOfLines={1}>
            {row.team}
          </Text>
        ) : null}
      </View>

      {/* Points */}
      <View className="items-end shrink-0">
        <Text className="text-sm font-bold text-amber-400">
          {formatPoints(row.points)}
        </Text>
        <Text className="text-[10px] text-slate-500">pts</Text>
      </View>
    </Pressable>
  );
}

type CalendarDisplayItem =
  | { kind: 'race'; key: string; race: CyclingRaceSummary }
  | { kind: 'upcoming'; key: string; upcoming: CyclingUpcomingRace };

export default function CyclingHubScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    tab?: string;
    season?: string;
    category?: string;
  }>();

  const { isSpoilerHidden } = usePreferences();
  const spoilerHidden = isSpoilerHidden('cycling');

  const tabParam = readSingleParam(params.tab);
  const seasonParam = readSingleParam(params.season);
  const categoryParam = readSingleParam(params.category);

  const [activeTab, setActiveTab] = useState<CyclingTabKey>(
    () => parseTabParam(tabParam) ?? 'latest',
  );
  const [selectedSeason, setSelectedSeason] = useState<number | null>(() => {
    if (!seasonParam) return null;
    const parsed = Number.parseInt(seasonParam, 10);
    return Number.isFinite(parsed) ? parsed : null;
  });

  // Calendar filters & pagination
  const [calendarSearch, setCalendarSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>(
    () => parseCategoryParam(categoryParam) ?? 'all',
  );
  const [selectedStatus, setSelectedStatus] = useState<StatusFilter>('all');
  const [fdjExpanded, setFdjExpanded] = useState(false);
  const [calendarLimit, setCalendarLimit] = useState(CALENDAR_PAGE_SIZE);

  // French wins filter
  const [frenchWinsSearch, setFrenchWinsSearch] = useState('');

  // UCI ranking filters & pagination
  const [rankingSearch, setRankingSearch] = useState('');
  const [frenchOnlyRanking, setFrenchOnlyRanking] = useState(false);
  const [rankingLimit, setRankingLimit] = useState(RANKING_PAGE_SIZE);

  // Sync URL search params when navigated via deep links
  useEffect(() => {
    const nextTab = parseTabParam(tabParam);
    if (nextTab) {
      setActiveTab(nextTab);
    }
  }, [tabParam]);

  useEffect(() => {
    const nextCategory = parseCategoryParam(categoryParam);
    if (nextCategory) {
      setSelectedCategory(nextCategory);
    }
  }, [categoryParam]);

  useEffect(() => {
    if (!seasonParam) return;
    const parsed = Number.parseInt(seasonParam, 10);
    if (Number.isFinite(parsed)) {
      setSelectedSeason(parsed);
    }
  }, [seasonParam]);

  // 1. Load available seasons
  const {
    data: availableSeasons,
    isLoading: isSeasonsLoading,
    refetch: refetchSeasons,
  } = useQuery({
    queryKey: ['cycling-seasons'],
    queryFn: fetchAllAvailableSeasons,
  });

  const seasonsList = useMemo<CyclingSeasonOption[]>(() => {
    if (availableSeasons && availableSeasons.length > 0) {
      return availableSeasons;
    }
    return [DEFAULT_SEASON_OPTION];
  }, [availableSeasons]);

  const selectedSeasonOption = useMemo<CyclingSeasonOption>(() => {
    if (selectedSeason !== null) {
      const matched = seasonsList.find((opt) => opt.season === selectedSeason);
      if (matched) {
        return matched;
      }
    }
    const currentOpt = seasonsList.find((opt) => opt.isCurrent);
    return currentOpt ?? seasonsList[0] ?? DEFAULT_SEASON_OPTION;
  }, [seasonsList, selectedSeason]);

  // Reset pagination when season or filters change
  useEffect(() => {
    setCalendarLimit(CALENDAR_PAGE_SIZE);
    setRankingLimit(RANKING_PAGE_SIZE);
  }, [selectedSeasonOption.season, selectedSeasonOption.source]);

  useEffect(() => {
    setCalendarLimit(CALENDAR_PAGE_SIZE);
  }, [calendarSearch, selectedCategory, selectedStatus]);

  useEffect(() => {
    setRankingLimit(RANKING_PAGE_SIZE);
  }, [rankingSearch, frenchOnlyRanking]);

  // 2. Load season index
  const {
    data: seasonIndex,
    isLoading: isIndexLoading,
    isRefetching: isIndexRefetching,
    refetch: refetchIndex,
  } = useQuery({
    queryKey: [
      'cycling-index',
      selectedSeasonOption.season,
      selectedSeasonOption.source,
    ],
    queryFn: () =>
      fetchSeasonIndex(
        selectedSeasonOption.season,
        selectedSeasonOption.source,
      ),
  });

  // 3. Load UCI ranking (enabled when on UCI tab)
  const {
    data: rankingData,
    isLoading: isRankingLoading,
    isRefetching: isRankingRefetching,
    refetch: refetchRanking,
  } = useQuery({
    queryKey: [
      'cycling-ranking',
      selectedSeasonOption.season,
      selectedSeasonOption.source,
    ],
    queryFn: () =>
      fetchRanking({
        season: selectedSeasonOption.season,
        source: selectedSeasonOption.source,
      }),
    enabled: activeTab === 'ranking',
  });

  const handleRefresh = useCallback(() => {
    void refetchSeasons();
    void refetchIndex();
    if (activeTab === 'ranking') {
      void refetchRanking();
    }
  }, [activeTab, refetchIndex, refetchRanking, refetchSeasons]);

  const isRefreshing =
    isIndexRefetching || (activeTab === 'ranking' && isRankingRefetching);

  // Derived data from seasonIndex
  const allRaces = useMemo<CyclingRaceSummary[]>(
    () => (Array.isArray(seasonIndex?.races) ? seasonIndex.races : []),
    [seasonIndex],
  );

  const allUpcoming = useMemo<CyclingUpcomingRace[]>(
    () => (Array.isArray(seasonIndex?.upcoming) ? seasonIndex.upcoming : []),
    [seasonIndex],
  );

  const latestItems = useMemo<CyclingLatestItem[]>(
    () => (Array.isArray(seasonIndex?.latest) ? seasonIndex.latest : []),
    [seasonIndex],
  );

  const frenchWins = useMemo<CyclingFrenchWin[]>(
    () =>
      Array.isArray(seasonIndex?.french_wins) ? seasonIndex.french_wins : [],
    [seasonIndex],
  );

  const ongoingRaces = useMemo<CyclingRaceSummary[]>(
    () => allRaces.filter((race) => isRaceOngoingStatus(race.status)),
    [allRaces],
  );

  const fdjRaceIds = useMemo<Set<string>>(() => {
    const ids = new Set<string>();
    const refs = seasonIndex?.fdj_united_series?.races;
    if (Array.isArray(refs)) {
      for (const ref of refs) {
        if (ref.race_id) {
          ids.add(ref.race_id);
        }
      }
    }
    return ids;
  }, [seasonIndex]);

  // Filtered calendar items
  const filteredCalendarItems = useMemo<CalendarDisplayItem[]>(() => {
    const query = normalizeText(calendarSearch);
    const items: CalendarDisplayItem[] = [];

    const includeRaces = selectedStatus !== 'upcoming';
    const includeUpcomingRacesFromRaces =
      selectedStatus === 'all' || selectedStatus === 'upcoming';

    for (const race of allRaces) {
      const ongoing = isRaceOngoingStatus(race.status);
      const upcoming = isRaceUpcomingStatus(race.status);

      if (selectedStatus === 'ongoing' && !ongoing) continue;
      if (selectedStatus === 'finished' && (ongoing || upcoming)) continue;
      if (selectedStatus === 'upcoming' && !upcoming) continue;
      if (!includeRaces && !includeUpcomingRacesFromRaces) continue;

      if (
        !matchesCategoryFilter(
          race.category,
          selectedCategory,
          race.id,
          fdjRaceIds,
        )
      ) {
        continue;
      }

      if (query) {
        const haystack = normalizeText(
          `${race.name} ${race.country ?? ''} ${race.uci_class ?? ''} ${race.winner?.name ?? ''} ${race.leader?.name ?? ''}`,
        );
        if (!haystack.includes(query)) {
          continue;
        }
      }

      items.push({ kind: 'race', key: `race-${race.id}`, race });
    }

    if (selectedStatus === 'all' || selectedStatus === 'upcoming') {
      allUpcoming.forEach((upcoming, idx) => {
        if (
          !matchesCategoryFilter(
            upcoming.category,
            selectedCategory,
            upcoming.id,
            fdjRaceIds,
          )
        ) {
          return;
        }

        if (query) {
          const haystack = normalizeText(
            `${upcoming.name} ${upcoming.country ?? ''} ${upcoming.uci_class ?? ''}`,
          );
          if (!haystack.includes(query)) {
            return;
          }
        }

        items.push({
          kind: 'upcoming',
          key: `upcoming-${upcoming.id ?? upcoming.name}-${idx}`,
          upcoming,
        });
      });
    }

    return items;
  }, [
    allRaces,
    allUpcoming,
    calendarSearch,
    fdjRaceIds,
    selectedCategory,
    selectedStatus,
  ]);

  const visibleCalendarItems = useMemo(
    () => filteredCalendarItems.slice(0, calendarLimit),
    [filteredCalendarItems, calendarLimit],
  );

  // Filtered French wins
  const filteredFrenchWins = useMemo<CyclingFrenchWin[]>(() => {
    const query = normalizeText(frenchWinsSearch);
    if (!query) {
      return frenchWins;
    }
    return frenchWins.filter((win) => {
      const haystack = normalizeText(
        `${win.rider} ${win.race_name} ${win.label ?? ''}`,
      );
      return haystack.includes(query);
    });
  }, [frenchWins, frenchWinsSearch]);

  // Filtered UCI ranking rows
  const filteredRankingRows = useMemo<CyclingRankingRow[]>(() => {
    const rows = Array.isArray(rankingData?.rows) ? rankingData.rows : [];
    const query = normalizeText(rankingSearch);

    return rows.filter((row) => {
      if (frenchOnlyRanking && row.nationality?.toUpperCase() !== 'FRA') {
        return false;
      }
      if (!query) {
        return true;
      }
      const haystack = normalizeText(
        `${row.name} ${row.rider} ${row.team ?? ''} ${row.nationality ?? ''}`,
      );
      return haystack.includes(query);
    });
  }, [rankingData, rankingSearch, frenchOnlyRanking]);

  const visibleRankingRows = useMemo(
    () => filteredRankingRows.slice(0, rankingLimit),
    [filteredRankingRows, rankingLimit],
  );

  // Header subtitle
  const totalSeasonRaces =
    allRaces.length + allUpcoming.length ||
    selectedSeasonOption.racesCount ||
    0;

  const headerSubtitle = spoilerHidden
    ? `Saison ${selectedSeasonOption.season} • Résultats masqués`
    : totalSeasonRaces > 0
      ? `Saison ${selectedSeasonOption.season} • ${totalSeasonRaces} course${totalSeasonRaces > 1 ? 's' : ''}`
      : `Saison ${selectedSeasonOption.season}`;

  const hasFdjStandings = Boolean(
    seasonIndex?.fdj_united_series?.individual &&
      seasonIndex.fdj_united_series.individual.length > 0,
  );

  return (
    <SafeAreaView
      className="flex-1 bg-slate-950"
      edges={['top', 'left', 'right']}
    >
      {/* Header */}
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-slate-800">
        <View className="flex-row items-center flex-1 mr-2">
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
            style={{ backgroundColor: `${ACCENT}20` }}
            className="w-10 h-10 rounded-xl items-center justify-center mr-3"
          >
            <PortalIcon icon="cycling" color={ACCENT} size={22} />
          </View>

          <View className="flex-1 min-w-0">
            <Text
              className="text-lg font-bold text-slate-50"
              numberOfLines={1}
            >
              Cyclisme
            </Text>
            <Text
              className="text-xs text-slate-400 mt-0.5"
              numberOfLines={1}
            >
              {headerSubtitle}
            </Text>
          </View>
        </View>

        {spoilerHidden && (
          <View className="flex-row items-center rounded-full bg-amber-500/15 border border-amber-500/40 px-2.5 py-1">
            <EyeOff size={12} color={ACCENT} style={{ marginRight: 5 }} />
            <Text className="text-[11px] font-semibold text-amber-300">
              Anti-spoiler
            </Text>
          </View>
        )}
      </View>

      {/* Season Selector Strip */}
      <View className="border-b border-slate-800/80 bg-slate-950">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingVertical: 10,
            gap: 8,
          }}
        >
          {seasonsList.map((option) => {
            const isActive = option.season === selectedSeasonOption.season;
            return (
              <Pressable
                key={`${option.season}-${option.source}`}
                onPress={() => setSelectedSeason(option.season)}
                style={({ pressed }) => [pressed ? { opacity: 0.8 } : undefined]}
                className={`flex-row items-center rounded-full border px-3.5 py-1.5 ${
                  isActive
                    ? 'bg-amber-500/20 border-amber-500/50'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                <Text
                  className={`text-xs font-bold ${
                    isActive ? 'text-amber-300' : 'text-slate-300'
                  }`}
                >
                  {option.season}
                </Text>
                {option.source === 'archive' && (
                  <View
                    className={`ml-1.5 rounded px-1 py-0.5 ${
                      isActive ? 'bg-amber-500/25' : 'bg-slate-800'
                    }`}
                  >
                    <Text
                      className={`text-[9px] font-semibold uppercase ${
                        isActive ? 'text-amber-200' : 'text-slate-400'
                      }`}
                    >
                      Arch.
                    </Text>
                  </View>
                )}
              </Pressable>
            );
          })}
          {isSeasonsLoading && (
            <View className="justify-center px-2">
              <ActivityIndicator size="small" color={ACCENT} />
            </View>
          )}
        </ScrollView>
      </View>

      {/* 4 Main Tabs */}
      <View className="px-4 py-2.5 border-b border-slate-800/80 bg-slate-950">
        <View className="flex-row gap-2">
          {MAIN_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                style={({ pressed }) => [pressed ? { opacity: 0.85 } : undefined]}
                className={`flex-1 items-center justify-center rounded-xl border py-2 px-1 ${
                  isActive
                    ? 'bg-amber-500/20 border-amber-500/50'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    isActive ? 'text-amber-300' : 'text-slate-400'
                  }`}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Main Content */}
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 36 }}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={ACCENT}
          />
        }
      >
        {/* TAB 1: DERNIÈRES */}
        {activeTab === 'latest' && (
          <View className="gap-5">
            {isIndexLoading && !seasonIndex ? (
              <Card className="items-center py-10">
                <ActivityIndicator size="small" color={ACCENT} />
                <Text className="text-xs text-slate-400 mt-3">
                  Chargement des résultats {selectedSeasonOption.season}...
                </Text>
              </Card>
            ) : (
              <>
                {/* Ongoing Races Highlight */}
                {ongoingRaces.length > 0 && (
                  <View className="gap-3">
                    <View className="flex-row items-center justify-between">
                      <View className="flex-row items-center gap-2">
                        <Flame size={16} color={ACCENT} />
                        <Text className="text-base font-bold text-slate-100">
                          En cours
                        </Text>
                      </View>
                      <Badge
                        variant="live"
                        label={`${ongoingRaces.length} en cours`}
                      />
                    </View>

                    {ongoingRaces.map((race) => (
                      <RaceCard
                        key={`ongoing-${race.id}`}
                        race={race}
                        spoilerHidden={spoilerHidden}
                        highlighted={true}
                        onPress={() =>
                          router.push(
                            buildRaceDeepLink(race.id, {
                              season: selectedSeasonOption.season,
                              source: selectedSeasonOption.source,
                            }) as Href,
                          )
                        }
                      />
                    ))}
                  </View>
                )}

                {/* Latest Results */}
                <View className="gap-3">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-base font-bold text-slate-100">
                      Derniers résultats
                    </Text>
                    <Badge
                      variant="neutral"
                      color={ACCENT}
                      label={String(latestItems.length)}
                    />
                  </View>

                  {latestItems.length === 0 ? (
                    <EmptyState
                      title="Aucun résultat récent"
                      description={`Aucun résultat disponible pour la saison ${selectedSeasonOption.season}.`}
                    />
                  ) : (
                    latestItems.map((item, idx) => (
                      <LatestResultCard
                        key={`${item.race_id}-${item.stage_number ?? 'final'}-${idx}`}
                        item={item}
                        spoilerHidden={spoilerHidden}
                        onPress={() =>
                          router.push(
                            buildRaceDeepLink(item.race_id, {
                              season: selectedSeasonOption.season,
                              source: selectedSeasonOption.source,
                              stage: item.stage_number ?? 'final',
                            }) as Href,
                          )
                        }
                      />
                    ))
                  )}
                </View>
              </>
            )}
          </View>
        )}

        {/* TAB 2: CALENDRIER */}
        {activeTab === 'calendar' && (
          <View className="gap-3.5">
            <SearchInputBar
              value={calendarSearch}
              onChangeText={setCalendarSearch}
              placeholder="Rechercher une course, un pays, un vainqueur..."
            />

            {/* Category Filter Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              <Pressable
                onPress={() => setSelectedCategory('all')}
                className={`rounded-full border px-3 py-1.5 ${
                  selectedCategory === 'all'
                    ? 'bg-amber-500/20 border-amber-500/50'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    selectedCategory === 'all'
                      ? 'text-amber-300'
                      : 'text-slate-300'
                  }`}
                >
                  Tous
                </Text>
              </Pressable>

              {CYCLING_CATEGORIES.map((category) => {
                const isActive = selectedCategory === category;
                return (
                  <Pressable
                    key={category}
                    onPress={() => setSelectedCategory(category)}
                    className={`rounded-full border px-3 py-1.5 ${
                      isActive
                        ? 'bg-amber-500/20 border-amber-500/50'
                        : 'bg-slate-900 border-slate-800'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        isActive ? 'text-amber-300' : 'text-slate-300'
                      }`}
                    >
                      {category}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Status Filter Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {STATUS_FILTERS.map((statusOpt) => {
                const isActive = selectedStatus === statusOpt.key;
                return (
                  <Pressable
                    key={statusOpt.key}
                    onPress={() => setSelectedStatus(statusOpt.key)}
                    className={`rounded-full border px-3 py-1.5 ${
                      isActive
                        ? 'bg-amber-500/20 border-amber-500/50'
                        : 'bg-slate-900 border-slate-800'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        isActive ? 'text-amber-300' : 'text-slate-400'
                      }`}
                    >
                      {statusOpt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* FDJ United Series Standings Card */}
            {hasFdjStandings &&
              seasonIndex?.fdj_united_series &&
              (selectedCategory === 'FDJ' || selectedCategory === 'all') && (
                <FdjStandingsCard
                  data={seasonIndex.fdj_united_series}
                  expanded={selectedCategory === 'FDJ' ? true : fdjExpanded}
                  collapsible={selectedCategory === 'all'}
                  onToggle={() => setFdjExpanded((prev) => !prev)}
                />
              )}

            {/* Results Count */}
            <View className="flex-row items-center justify-between pt-1">
              <Text className="text-xs font-medium text-slate-400">
                {filteredCalendarItems.length} course
                {filteredCalendarItems.length > 1 ? 's' : ''}
              </Text>
              {(calendarSearch.length > 0 ||
                selectedCategory !== 'all' ||
                selectedStatus !== 'all') && (
                <Pressable
                  onPress={() => {
                    setCalendarSearch('');
                    setSelectedCategory('all');
                    setSelectedStatus('all');
                  }}
                >
                  <Text className="text-xs font-semibold text-amber-400">
                    Réinitialiser
                  </Text>
                </Pressable>
              )}
            </View>

            {/* Race List */}
            {isIndexLoading && !seasonIndex ? (
              <Card className="items-center py-10">
                <ActivityIndicator size="small" color={ACCENT} />
                <Text className="text-xs text-slate-400 mt-3">
                  Chargement du calendrier {selectedSeasonOption.season}...
                </Text>
              </Card>
            ) : visibleCalendarItems.length === 0 ? (
              <EmptyState
                title="Aucune course trouvée"
                description="Essayez d’élargir vos filtres ou votre recherche."
              />
            ) : (
              <View className="gap-3">
                {visibleCalendarItems.map((entry) =>
                  entry.kind === 'race' ? (
                    <RaceCard
                      key={entry.key}
                      race={entry.race}
                      spoilerHidden={spoilerHidden}
                      highlighted={isRaceOngoingStatus(entry.race.status)}
                      onPress={() =>
                        router.push(
                          buildRaceDeepLink(entry.race.id, {
                            season: selectedSeasonOption.season,
                            source: selectedSeasonOption.source,
                          }) as Href,
                        )
                      }
                    />
                  ) : (
                    <UpcomingRaceCard
                      key={entry.key}
                      race={entry.upcoming}
                    />
                  ),
                )}

                {filteredCalendarItems.length > visibleCalendarItems.length && (
                  <Pressable
                    onPress={() =>
                      setCalendarLimit((prev) => prev + CALENDAR_PAGE_SIZE)
                    }
                    style={({ pressed }) => [
                      pressed ? { opacity: 0.85 } : undefined,
                    ]}
                    className="items-center justify-center rounded-xl bg-slate-900 border border-amber-500/40 py-3 mt-1"
                  >
                    <Text className="text-sm font-semibold text-amber-300">
                      Voir plus (
                      {filteredCalendarItems.length -
                        visibleCalendarItems.length}{' '}
                      restantes)
                    </Text>
                  </Pressable>
                )}
              </View>
            )}
          </View>
        )}

        {/* TAB 3: VICTOIRES FR */}
        {activeTab === 'french_wins' && (
          <View className="gap-3.5">
            {/* Summary Card */}
            <Card accentColor={ACCENT} className="border-amber-500/35">
              <View className="flex-row items-center justify-between">
                <View className="flex-1 mr-3">
                  <Text className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                    Bilan tricolore {selectedSeasonOption.season}
                  </Text>
                  {spoilerHidden ? (
                    <View className="mt-2">
                      <SpoilerText
                        text={`${frenchWins.length} victoire${frenchWins.length > 1 ? 's' : ''} française${frenchWins.length > 1 ? 's' : ''}`}
                        hidden={true}
                        placeholder="Total masqué — toucher pour révéler"
                        className="text-sm font-bold"
                      />
                    </View>
                  ) : (
                    <Text className="text-2xl font-bold text-slate-50 mt-1">
                      {frenchWins.length} victoire
                      {frenchWins.length > 1 ? 's' : ''} 🇫🇷
                    </Text>
                  )}
                </View>
                <View className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/35 items-center justify-center">
                  <Trophy size={22} color={ACCENT} />
                </View>
              </View>
            </Card>

            <SearchInputBar
              value={frenchWinsSearch}
              onChangeText={setFrenchWinsSearch}
              placeholder="Filtrer par coureur ou course..."
            />

            {isIndexLoading && !seasonIndex ? (
              <Card className="items-center py-10">
                <ActivityIndicator size="small" color={ACCENT} />
                <Text className="text-xs text-slate-400 mt-3">
                  Chargement des victoires françaises...
                </Text>
              </Card>
            ) : filteredFrenchWins.length === 0 ? (
              <EmptyState
                title="Aucune victoire française"
                description={
                  frenchWinsSearch
                    ? 'Aucun résultat ne correspond à votre recherche.'
                    : `Aucune victoire française enregistrée pour la saison ${selectedSeasonOption.season}.`
                }
              />
            ) : (
              <View className="gap-3">
                {filteredFrenchWins.map((win, idx) => (
                  <FrenchWinCard
                    key={`${win.race_id}-${win.stage_number ?? 'final'}-${win.rider}-${idx}`}
                    win={win}
                    spoilerHidden={spoilerHidden}
                    onPressRider={
                      win.rider_id
                        ? () =>
                            router.push(
                              buildRiderDeepLink(win.rider_id!, {
                                season: selectedSeasonOption.season,
                              }) as Href,
                            )
                        : undefined
                    }
                    onPressRace={() =>
                      router.push(
                        buildRaceDeepLink(win.race_id, {
                          season: selectedSeasonOption.season,
                          source: selectedSeasonOption.source,
                          stage: win.stage_number ?? 'final',
                        }) as Href,
                      )
                    }
                  />
                ))}
              </View>
            )}
          </View>
        )}

        {/* TAB 4: CLASSEMENT UCI */}
        {activeTab === 'ranking' && (
          <View className="gap-3.5">
            {/* Ranking Header Meta */}
            <Card accentColor={ACCENT}>
              <Text className="text-base font-bold text-slate-50">
                {rankingData?.name || `Classement UCI ${selectedSeasonOption.season}`}
              </Text>
              <View className="flex-row items-center justify-between mt-1">
                <Text className="text-xs text-slate-400">
                  {rankingData?.date
                    ? `Mis à jour le ${formatFrenchDate(rankingData.date) ?? rankingData.date}`
                    : `Saison ${selectedSeasonOption.season}`}
                </Text>
                <Text className="text-xs font-semibold text-amber-400">
                  {filteredRankingRows.length} coureur
                  {filteredRankingRows.length > 1 ? 's' : ''}
                </Text>
              </View>
            </Card>

            <SearchInputBar
              value={rankingSearch}
              onChangeText={setRankingSearch}
              placeholder="Rechercher un coureur, une équipe, un pays..."
            />

            {/* French Only Toggle */}
            <View className="flex-row items-center">
              <Pressable
                onPress={() => setFrenchOnlyRanking((prev) => !prev)}
                style={({ pressed }) => [pressed ? { opacity: 0.85 } : undefined]}
                className={`flex-row items-center rounded-full border px-3.5 py-1.5 ${
                  frenchOnlyRanking
                    ? 'bg-amber-500/20 border-amber-500/50'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                <Text className="text-sm mr-1.5">🇫🇷</Text>
                <Text
                  className={`text-xs font-semibold ${
                    frenchOnlyRanking ? 'text-amber-300' : 'text-slate-300'
                  }`}
                >
                  Français uniquement
                </Text>
              </Pressable>
            </View>

            {isRankingLoading && !rankingData ? (
              <Card className="items-center py-10">
                <ActivityIndicator size="small" color={ACCENT} />
                <Text className="text-xs text-slate-400 mt-3">
                  Chargement du classement UCI...
                </Text>
              </Card>
            ) : visibleRankingRows.length === 0 ? (
              <EmptyState
                title="Classement indisponible"
                description={
                  rankingSearch || frenchOnlyRanking
                    ? 'Aucun coureur ne correspond à vos filtres.'
                    : `Aucun classement UCI disponible pour la saison ${selectedSeasonOption.season}.`
                }
              />
            ) : (
              <View>
                <View className="rounded-2xl overflow-hidden border border-slate-800 bg-slate-900">
                  {/* Table Header */}
                  <View className="flex-row items-center px-3 py-2 bg-slate-900/90 border-b border-slate-800">
                    <Text className="w-12 text-center text-[10px] font-bold uppercase tracking-wider text-slate-500 mr-2">
                      Rang
                    </Text>
                    <Text className="flex-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Coureur / Équipe
                    </Text>
                    <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Points
                    </Text>
                  </View>

                  {visibleRankingRows.map((row) => (
                    <RankingRowItem
                      key={`${row.rider_id}-${row.rank}`}
                      row={row}
                      onPress={() =>
                        router.push(
                          buildRiderDeepLink(row.rider_id, {
                            season: selectedSeasonOption.season,
                          }) as Href,
                        )
                      }
                    />
                  ))}
                </View>

                {filteredRankingRows.length > visibleRankingRows.length && (
                  <Pressable
                    onPress={() =>
                      setRankingLimit((prev) => prev + RANKING_PAGE_SIZE)
                    }
                    style={({ pressed }) => [
                      pressed ? { opacity: 0.85 } : undefined,
                    ]}
                    className="items-center justify-center rounded-xl bg-slate-900 border border-amber-500/40 py-3 mt-3"
                  >
                    <Text className="text-sm font-semibold text-amber-300">
                      Afficher plus (
                      {filteredRankingRows.length - visibleRankingRows.length}{' '}
                      restants)
                    </Text>
                  </Pressable>
                )}
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
