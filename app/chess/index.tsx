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
  ChevronRight,
  EyeOff,
  Radio,
  Search,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react-native';

import {
  buildGameDeepLink,
  buildPlayerDeepLink,
  buildTournamentDeepLink,
  fetchFideClassement,
  fetchLiveBroadcastsTop,
  fetchMergedTournaments,
  fetchTournoisIndex,
  flagCodeToEmoji,
  formatDisplayName,
} from '@/portals/chess/api';
import {
  ChessCategoryBadge,
  TitleBadge,
  TournamentCard,
} from '@/portals/chess/components';
import type {
  ChessCategory,
  ChessFrenchRecentGame,
  ChessGameResult,
  ChessMergedTournamentItem,
  ChessPlayerInGame,
  FidePlayerEntry,
  FideRankingGroup,
  FideTimeControl,
  LichessBroadcastItem,
} from '@/portals/chess/types';
import { normalizeText } from '@/portals/http';
import { usePreferences } from '@/store';
import { Card, EmptyState, PortalIcon, SpoilerText } from '@/ui';

const ACCENT = '#8B5CF6';
const ARCHIVES_PAGE_SIZE = 24;

type ChessTabKey = 'circuit' | 'fide' | 'france';
type CategoryFilter = 'all' | 'en_cours' | ChessCategory;
type YearFilter = 'all' | number;

const MAIN_TABS: readonly { key: ChessTabKey; label: string }[] = [
  { key: 'circuit', label: 'Circuit OTB' },
  { key: 'fide', label: 'Classement FIDE' },
  { key: 'france', label: 'Français' },
];

const CATEGORY_FILTERS: readonly { key: CategoryFilter; label: string }[] = [
  { key: 'all', label: 'Tous' },
  { key: 'en_cours', label: 'En cours' },
  { key: 'fide', label: 'Cycles FIDE' },
  { key: 'super', label: 'Super-tournois' },
  { key: 'europe', label: 'Europe' },
  { key: 'france', label: 'France' },
];

const FIDE_GROUPS: readonly { key: FideRankingGroup; label: string }[] = [
  { key: 'monde', label: 'Monde' },
  { key: 'france', label: 'France' },
  { key: 'femmes', label: 'Femmes' },
  { key: 'juniors', label: 'Juniors' },
];

const FIDE_TIME_CONTROLS: readonly { key: FideTimeControl; label: string }[] = [
  { key: 'standard', label: 'Classique' },
  { key: 'rapid', label: 'Rapide' },
  { key: 'blitz', label: 'Blitz' },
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

interface AggregatedFrenchGame {
  tournamentId: string;
  tournamentName: string;
  tournamentCategory: ChessCategory;
  game: ChessFrenchRecentGame;
}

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

function parseTabParam(value?: string): ChessTabKey | null {
  if (value === 'circuit' || value === 'fide' || value === 'france') {
    return value;
  }
  return null;
}

function parseCategoryParam(value?: string): CategoryFilter | null {
  if (!value) {
    return null;
  }
  const normalized = value.toLowerCase();
  if (
    normalized === 'all' ||
    normalized === 'en_cours' ||
    normalized === 'fide' ||
    normalized === 'super' ||
    normalized === 'europe' ||
    normalized === 'france'
  ) {
    return normalized;
  }
  return null;
}

function parseYearParam(value?: string): YearFilter | null {
  if (!value) {
    return null;
  }
  if (value.toLowerCase() === 'all') {
    return 'all';
  }
  if (/^\d{4}$/.test(value)) {
    const parsed = Number.parseInt(value, 10);
    if (Number.isFinite(parsed) && parsed > 1900) {
      return parsed;
    }
  }
  return null;
}

function formatFrenchDate(iso?: string | null): string | null {
  if (!iso) {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) {
    return iso;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return iso;
  }
  return `${day} ${FRENCH_MONTHS_SHORT[month - 1]} ${year}`;
}

function formatResultLabel(result: ChessGameResult): string {
  if (result === '1/2-1/2') return '½-½';
  if (result === '*') return 'En cours';
  return result;
}

function formatPrecision(value: number): string {
  if (!Number.isFinite(value)) {
    return '—';
  }
  return `${value.toFixed(1)}%`;
}

function compareDateDesc(a?: string, b?: string): number {
  return (b ?? '').localeCompare(a ?? '');
}

function compareDateAsc(a?: string, b?: string): number {
  return (a || '9999-99-99').localeCompare(b || '9999-99-99');
}

interface SearchInputBarProps {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
}

function SearchInputBar({ value, onChangeText, placeholder }: SearchInputBarProps) {
  return (
    <View className="flex-row items-center rounded-xl border border-slate-800 bg-slate-900 px-3 py-2.5">
      <Search size={16} color="#94A3B8" style={{ marginRight: 8 }} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#64748B"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        className="flex-1 text-sm text-slate-100"
      />
      {value.length > 0 && (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel="Effacer la recherche"
          hitSlop={8}
          className="ml-2 rounded-full bg-slate-800 p-1"
        >
          <X size={13} color="#CBD5E1" />
        </Pressable>
      )}
    </View>
  );
}

interface SectionHeaderProps {
  title: string;
  count: number;
  accentDotColor?: string;
}

function SectionHeader({ title, count, accentDotColor }: SectionHeaderProps) {
  return (
    <View className="mb-2.5 flex-row items-center justify-between">
      <View className="flex-row items-center gap-2">
        {accentDotColor ? (
          <View
            style={{ backgroundColor: accentDotColor }}
            className="h-2 w-2 rounded-full"
          />
        ) : null}
        <Text className="text-sm font-bold uppercase tracking-wider text-slate-200">
          {title}
        </Text>
      </View>
      <View className="rounded-full border border-slate-800 bg-slate-900 px-2.5 py-0.5">
        <Text className="text-xs font-semibold text-slate-400">{count}</Text>
      </View>
    </View>
  );
}

interface LiveBroadcastBannerProps {
  broadcasts: LichessBroadcastItem[];
  onPressBroadcast: (item: LichessBroadcastItem) => void;
}

function LiveBroadcastBanner({
  broadcasts,
  onPressBroadcast,
}: LiveBroadcastBannerProps) {
  if (broadcasts.length === 0) {
    return null;
  }

  return (
    <View className="rounded-2xl border border-red-500/35 bg-red-950/25 p-3.5">
      <View className="mb-2.5 flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <View className="flex-row items-center rounded-full border border-red-500/45 bg-red-500/20 px-2 py-0.5">
            <View className="mr-1.5 h-1.5 w-1.5 rounded-full bg-red-500" />
            <Text className="text-[10px] font-bold uppercase tracking-wider text-red-400">
              En direct
            </Text>
          </View>
          <Text className="text-xs font-semibold text-slate-200">
            Broadcasts Lichess ({broadcasts.length})
          </Text>
        </View>
        <Radio size={14} color="#F87171" />
      </View>

      <View className="gap-2">
        {broadcasts.map((item) => {
          const roundName = item.round?.name?.trim();
          const location = item.tour.info?.location?.trim();

          return (
            <Pressable
              key={`${item.tour.id}-${item.round?.id ?? 'live'}`}
              onPress={() => onPressBroadcast(item)}
              style={({ pressed }) => [pressed ? { opacity: 0.8 } : undefined]}
              className="flex-row items-center justify-between rounded-xl border border-red-500/25 bg-slate-900/90 px-3 py-2.5"
            >
              <View className="mr-2 flex-1 min-w-0">
                <Text
                  className="text-sm font-bold text-slate-50"
                  numberOfLines={1}
                >
                  {item.tour.name}
                </Text>
                {(roundName || location) && (
                  <Text
                    className="mt-0.5 text-xs text-slate-400"
                    numberOfLines={1}
                  >
                    {[roundName, location].filter(Boolean).join(' · ')}
                  </Text>
                )}
              </View>
              <ChevronRight size={16} color="#F87171" />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

interface FidePlayerRowProps {
  entry: FidePlayerEntry;
  compact?: boolean;
  onPress: () => void;
}

function FidePlayerRow({ entry, compact = false, onPress }: FidePlayerRowProps) {
  const flag = flagCodeToEmoji(entry.drapeau || entry.fed);
  const displayName = formatDisplayName(entry.nom);
  const rankColor =
    entry.rang === 1
      ? 'text-amber-300'
      : entry.rang === 2
        ? 'text-slate-200'
        : entry.rang === 3
          ? 'text-orange-300'
          : 'text-slate-400';

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [pressed ? { opacity: 0.8 } : undefined]}
      className={`flex-row items-center rounded-xl border px-3 ${
        compact ? 'py-2.5' : 'py-3'
      } ${
        entry.francais
          ? 'border-blue-400/40 bg-blue-500/10'
          : 'border-slate-800/90 bg-slate-900'
      }`}
    >
      <Text
        className={`w-10 text-xs font-bold tabular-nums ${rankColor}`}
        numberOfLines={1}
      >
        #{entry.rang}
      </Text>

      <View className="flex-1 min-w-0 pr-2">
        <View className="flex-row items-center gap-1.5">
          {flag ? <Text className="text-sm">{flag}</Text> : null}
          <TitleBadge title={entry.titre} compact />
          <Text
            className={`flex-1 text-sm font-semibold ${
              entry.francais ? 'text-blue-100' : 'text-slate-100'
            }`}
            numberOfLines={1}
          >
            {displayName}
          </Text>
        </View>

        <View className="mt-0.5 flex-row items-center gap-2">
          {entry.fed ? (
            <Text className="text-[11px] font-medium text-slate-400">
              {entry.fed}
            </Text>
          ) : null}
          {entry.naissance > 0 ? (
            <Text className="text-[11px] text-slate-500">
              Né {entry.naissance}
            </Text>
          ) : null}
        </View>
      </View>

      <View className="flex-row items-center gap-2">
        <View
          style={{
            backgroundColor: 'rgba(139, 92, 246, 0.16)',
            borderColor: 'rgba(139, 92, 246, 0.35)',
          }}
          className="rounded-lg border px-2.5 py-1"
        >
          <Text className="text-xs font-bold tabular-nums text-violet-300">
            {entry.elo}
          </Text>
        </View>
        <ChevronRight size={15} color="#64748B" />
      </View>
    </Pressable>
  );
}

function FrenchGamePlayerLine({
  player,
  side,
  isWinner,
}: {
  player: ChessPlayerInGame;
  side: 'white' | 'black';
  isWinner: boolean;
}) {
  const flag = flagCodeToEmoji(player.drapeau || player.fed);
  const displayName = formatDisplayName(player.nom);

  return (
    <View className="flex-row items-center gap-1.5">
      <View
        className={`h-2.5 w-2.5 rounded-sm border ${
          side === 'white'
            ? 'border-slate-400 bg-slate-100'
            : 'border-slate-500 bg-slate-800'
        }`}
      />
      {flag ? <Text className="text-xs">{flag}</Text> : null}
      <TitleBadge title={player.titre} compact />
      <Text
        className={`flex-1 text-sm ${
          player.francais
            ? 'font-bold text-blue-200'
            : isWinner
              ? 'font-bold text-slate-50'
              : 'font-medium text-slate-200'
        }`}
        numberOfLines={1}
      >
        {displayName}
      </Text>
      {player.elo != null ? (
        <Text className="text-xs font-mono text-slate-400">{player.elo}</Text>
      ) : null}
    </View>
  );
}

interface FrenchRecentGameCardProps {
  item: AggregatedFrenchGame;
  spoilerHidden: boolean;
  onPress: () => void;
}

function FrenchRecentGameCard({
  item,
  spoilerHidden,
  onPress,
}: FrenchRecentGameCardProps) {
  const { game, tournamentName, tournamentCategory } = item;
  const dateLabel = formatFrenchDate(game.date);
  const resultLabel = formatResultLabel(game.resultat);
  const shouldMaskResult = spoilerHidden && game.resultat !== '*';

  const whiteWon = !shouldMaskResult && game.resultat === '1-0';
  const blackWon = !shouldMaskResult && game.resultat === '0-1';
  const openingLabel = [game.eco, game.ouverture].filter(Boolean).join(' · ');

  return (
    <Card onPress={onPress} accentColor="#60A5FA" className="border-blue-400/35">
      {/* Tournament + Round + Date */}
      <View className="mb-2.5 flex-row items-start justify-between gap-2">
        <View className="flex-1 min-w-0">
          <Text
            className="text-xs font-bold text-slate-200"
            numberOfLines={1}
          >
            {tournamentName}
          </Text>
          <View className="mt-0.5 flex-row flex-wrap items-center gap-x-2 gap-y-0.5">
            {game.ronde ? (
              <Text className="text-[11px] text-slate-400">{game.ronde}</Text>
            ) : null}
            {dateLabel ? (
              <View className="flex-row items-center gap-1">
                <Calendar size={10} color="#64748B" />
                <Text className="text-[11px] text-slate-500">{dateLabel}</Text>
              </View>
            ) : null}
          </View>
        </View>
        <ChessCategoryBadge category={tournamentCategory} compact />
      </View>

      {/* Players & Result */}
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1 gap-1.5">
          <FrenchGamePlayerLine
            player={game.blancs}
            side="white"
            isWinner={whiteWon}
          />
          <FrenchGamePlayerLine
            player={game.noirs}
            side="black"
            isWinner={blackWon}
          />
        </View>

        <View className="shrink-0 items-end justify-center">
          {shouldMaskResult ? (
            <SpoilerText
              text={resultLabel}
              hidden={true}
              placeholder="Masqué"
              className="px-2 py-1 text-xs"
            />
          ) : (
            <View className="rounded-lg border border-slate-700/80 bg-slate-800/90 px-2.5 py-1.5">
              <Text
                className={`text-xs font-bold ${
                  game.resultat === '*' ? 'text-red-400' : 'text-slate-100'
                }`}
              >
                {resultLabel}
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Deterministic summary snippet */}
      {!spoilerHidden && game.resume ? (
        <View className="mt-2.5 flex-row items-start gap-1.5 border-t border-slate-800/80 pt-2">
          <Sparkles
            size={12}
            color={ACCENT}
            style={{ marginTop: 2 }}
          />
          <Text
            className="flex-1 text-xs leading-relaxed text-slate-300"
            numberOfLines={3}
          >
            {game.resume}
          </Text>
        </View>
      ) : null}

      {/* Footer: Opening + Precision chips */}
      {(openingLabel || game.precision) && (
        <View className="mt-2.5 flex-row flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2">
          <Text
            className="flex-1 text-[11px] text-slate-400"
            numberOfLines={1}
          >
            {openingLabel || `${game.nb_coups} coups`}
          </Text>

          {game.precision && (
            <View className="flex-row items-center gap-1.5">
              <View className="flex-row items-center gap-1 rounded-md border border-slate-700 bg-slate-800/90 px-1.5 py-0.5">
                <View className="h-2 w-2 rounded-sm border border-slate-400 bg-slate-100" />
                <Text className="text-[10px] font-semibold tabular-nums text-slate-200">
                  {formatPrecision(game.precision.blancs)}
                </Text>
              </View>
              <View className="flex-row items-center gap-1 rounded-md border border-slate-700 bg-slate-800/90 px-1.5 py-0.5">
                <View className="h-2 w-2 rounded-sm border border-slate-500 bg-slate-900" />
                <Text className="text-[10px] font-semibold tabular-nums text-slate-300">
                  {formatPrecision(game.precision.noirs)}
                </Text>
              </View>
            </View>
          )}
        </View>
      )}
    </Card>
  );
}

export default function ChessHubScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    tab?: string | string[];
    category?: string | string[];
    year?: string | string[];
  }>();
  const { isSpoilerHidden } = usePreferences();
  const spoilerHidden = isSpoilerHidden('chess');

  const tabParam = readSingleParam(params.tab);
  const categoryParam = readSingleParam(params.category);
  const yearParam = readSingleParam(params.year);

  const [activeTab, setActiveTab] = useState<ChessTabKey>(
    () => parseTabParam(tabParam) ?? 'circuit',
  );
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>(
    () => parseCategoryParam(categoryParam) ?? 'all',
  );
  const [selectedYear, setSelectedYear] = useState<YearFilter>(
    () => parseYearParam(yearParam) ?? 'all',
  );
  const [circuitSearch, setCircuitSearch] = useState('');
  const [archivesLimit, setArchivesLimit] = useState(ARCHIVES_PAGE_SIZE);

  // FIDE tab state
  const [fideGroup, setFideGroup] = useState<FideRankingGroup>('monde');
  const [fideTimeControl, setFideTimeControl] =
    useState<FideTimeControl>('standard');
  const [fideSearch, setFideSearch] = useState('');

  // Pull-to-refresh state
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Sync URL params if changed dynamically
  useEffect(() => {
    const parsedTab = parseTabParam(tabParam);
    if (parsedTab) {
      setActiveTab(parsedTab);
    }
  }, [tabParam]);

  useEffect(() => {
    const parsedCat = parseCategoryParam(categoryParam);
    if (parsedCat) {
      setSelectedCategory(parsedCat);
    }
  }, [categoryParam]);

  useEffect(() => {
    const parsedYear = parseYearParam(yearParam);
    if (parsedYear !== null) {
      setSelectedYear(parsedYear);
    }
  }, [yearParam]);

  // Reset archives pagination when filters change
  useEffect(() => {
    setArchivesLimit(ARCHIVES_PAGE_SIZE);
  }, [selectedCategory, selectedYear, circuitSearch]);

  // Force standard time control when Juniors group is active
  const handleSelectFideGroup = useCallback((group: FideRankingGroup) => {
    setFideGroup(group);
    if (group === 'juniors') {
      setFideTimeControl('standard');
    }
  }, []);

  // Queries
  const mergedQuery = useQuery({
    queryKey: ['chess', 'merged-tournaments'],
    queryFn: fetchMergedTournaments,
    staleTime: 1000 * 60 * 5,
  });

  const liveBroadcastsQuery = useQuery({
    queryKey: ['chess', 'live-broadcasts'],
    queryFn: fetchLiveBroadcastsTop,
    refetchInterval: 60_000,
    staleTime: 1000 * 30,
  });

  const fideQuery = useQuery({
    queryKey: ['chess', 'fide-classement'],
    queryFn: fetchFideClassement,
    staleTime: 1000 * 60 * 30,
  });

  const tournoisIndexQuery = useQuery({
    queryKey: ['chess', 'tournois-index'],
    queryFn: fetchTournoisIndex,
    staleTime: 1000 * 60 * 5,
  });

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([
        mergedQuery.refetch(),
        liveBroadcastsQuery.refetch(),
        fideQuery.refetch(),
        tournoisIndexQuery.refetch(),
      ]);
    } finally {
      setIsRefreshing(false);
    }
  }, [mergedQuery, liveBroadcastsQuery, fideQuery, tournoisIndexQuery]);

  const liveBroadcasts = liveBroadcastsQuery.data ?? [];
  const allTournaments = mergedQuery.data?.tournaments ?? [];
  const availableYears = mergedQuery.data?.years ?? [];

  // Filtered & grouped tournaments for Circuit OTB
  const { ongoingTournaments, upcomingTournaments, archiveTournaments } =
    useMemo(() => {
      const query = normalizeText(circuitSearch);
      const ongoing: ChessMergedTournamentItem[] = [];
      const upcoming: ChessMergedTournamentItem[] = [];
      const archives: ChessMergedTournamentItem[] = [];

      for (const t of allTournaments) {
        if (selectedCategory === 'en_cours') {
          if (t.statut !== 'en_cours') continue;
        } else if (selectedCategory !== 'all') {
          if (t.categorie !== selectedCategory) continue;
        }

        if (selectedYear !== 'all' && t.annee !== selectedYear) {
          continue;
        }

        if (query) {
          const haystack = normalizeText(`${t.nom} ${t.lieu ?? ''}`);
          if (!haystack.includes(query)) {
            continue;
          }
        }

        if (t.statut === 'en_cours') {
          ongoing.push(t);
        } else if (t.statut === 'a_venir') {
          upcoming.push(t);
        } else {
          archives.push(t);
        }
      }

      ongoing.sort((a, b) => {
        if (b.tier !== a.tier) return b.tier - a.tier;
        return compareDateDesc(a.debut, b.debut);
      });

      upcoming.sort((a, b) => compareDateAsc(a.debut, b.debut));

      archives.sort((a, b) => {
        const dateCmp = compareDateDesc(a.debut, b.debut);
        if (dateCmp !== 0) return dateCmp;
        return b.tier - a.tier;
      });

      return {
        ongoingTournaments: ongoing,
        upcomingTournaments: upcoming,
        archiveTournaments: archives,
      };
    }, [allTournaments, selectedCategory, selectedYear, circuitSearch]);

  const visibleArchives = useMemo(
    () => archiveTournaments.slice(0, archivesLimit),
    [archiveTournaments, archivesLimit],
  );
  const remainingArchivesCount = Math.max(
    0,
    archiveTournaments.length - visibleArchives.length,
  );
  const totalFilteredTournaments =
    ongoingTournaments.length +
    upcomingTournaments.length +
    archiveTournaments.length;

  const hasActiveCircuitFilters =
    selectedCategory !== 'all' ||
    selectedYear !== 'all' ||
    circuitSearch.trim().length > 0;

  const resetCircuitFilters = useCallback(() => {
    setSelectedCategory('all');
    setSelectedYear('all');
    setCircuitSearch('');
  }, []);

  // FIDE Ranking rows
  const effectiveTimeControl: FideTimeControl =
    fideGroup === 'juniors' ? 'standard' : fideTimeControl;

  const fideEntries = useMemo<FidePlayerEntry[]>(() => {
    const data = fideQuery.data;
    if (!data) {
      return [];
    }

    let list: FidePlayerEntry[];
    if (fideGroup === 'juniors') {
      list = data.juniors?.standard ?? [];
    } else {
      list = data[fideGroup]?.[effectiveTimeControl] ?? [];
    }

    const query = normalizeText(fideSearch);
    if (!query) {
      return list;
    }

    return list.filter((entry) => {
      const haystack = normalizeText(
        `${entry.nom} ${formatDisplayName(entry.nom)} ${entry.fed} ${entry.titre}`,
      );
      return haystack.includes(query);
    });
  }, [fideQuery.data, fideGroup, effectiveTimeControl, fideSearch]);

  // Français tab: aggregated recent French games sorted by date desc
  const frenchRecentGames = useMemo<AggregatedFrenchGame[]>(() => {
    const tournois = tournoisIndexQuery.data?.tournois ?? [];
    const seen = new Set<string>();
    const aggregated: AggregatedFrenchGame[] = [];

    for (const t of tournois) {
      if (!Array.isArray(t.francais_recents)) continue;
      for (const game of t.francais_recents) {
        if (!game.partie_id || seen.has(game.partie_id)) continue;
        seen.add(game.partie_id);
        aggregated.push({
          tournamentId: t.id,
          tournamentName: t.nom,
          tournamentCategory: t.categorie,
          game,
        });
      }
    }

    aggregated.sort((a, b) => compareDateDesc(a.game.date, b.game.date));
    return aggregated;
  }, [tournoisIndexQuery.data]);

  const top10France = useMemo<FidePlayerEntry[]>(
    () => (fideQuery.data?.france?.standard ?? []).slice(0, 10),
    [fideQuery.data],
  );

  // Header subtitle
  const updatedDateLabel = formatFrenchDate(
    mergedQuery.data?.updatedAt ?? tournoisIndexQuery.data?.maj ?? null,
  );
  const headerSubtitle = useMemo(() => {
    const parts: string[] = [];
    if (liveBroadcasts.length > 0) {
      parts.push(
        `${liveBroadcasts.length} en direct`,
      );
    }
    if (spoilerHidden) {
      parts.push('Résultats masqués');
    } else if (updatedDateLabel) {
      parts.push(`Màj ${updatedDateLabel}`);
    } else if (allTournaments.length > 0) {
      parts.push(`${allTournaments.length} tournois`);
    } else {
      parts.push('Circuit OTB & FIDE');
    }
    return parts.join(' • ');
  }, [liveBroadcasts.length, spoilerHidden, updatedDateLabel, allTournaments.length]);

  const navigateTo = useCallback(
    (href: string) => {
      router.push(href as Href);
    },
    [router],
  );

  return (
    <SafeAreaView
      className="flex-1 bg-slate-950"
      edges={['top', 'left', 'right']}
    >
      {/* Top Header */}
      <View className="flex-row items-center justify-between border-b border-slate-800 px-4 py-3">
        <View className="mr-2 flex-1 flex-row items-center">
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Retour"
            style={({ pressed }) => [pressed ? { opacity: 0.8 } : undefined]}
            className="mr-3 h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-900"
          >
            <ArrowLeft size={20} color="#F8FAFC" />
          </Pressable>

          <View
            style={{ backgroundColor: `${ACCENT}20` }}
            className="mr-3 h-10 w-10 items-center justify-center rounded-xl"
          >
            <PortalIcon icon="chess" color={ACCENT} size={22} />
          </View>

          <View className="flex-1 min-w-0">
            <Text
              className="text-lg font-bold text-slate-50"
              numberOfLines={1}
            >
              Échecs
            </Text>
            <Text
              className="mt-0.5 text-xs text-slate-400"
              numberOfLines={1}
            >
              {headerSubtitle}
            </Text>
          </View>
        </View>

        {spoilerHidden && (
          <View
            style={{
              backgroundColor: 'rgba(139, 92, 246, 0.16)',
              borderColor: 'rgba(139, 92, 246, 0.4)',
            }}
            className="flex-row items-center rounded-full border px-2.5 py-1"
          >
            <EyeOff size={12} color={ACCENT} style={{ marginRight: 5 }} />
            <Text className="text-[11px] font-semibold text-violet-300">
              Anti-spoiler
            </Text>
          </View>
        )}
      </View>

      {/* 3 Main Tabs */}
      <View className="border-b border-slate-800/80 bg-slate-950 px-4 py-2.5">
        <View className="flex-row gap-2">
          {MAIN_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                style={({ pressed }) => [
                  pressed ? { opacity: 0.85 } : undefined,
                  isActive
                    ? {
                        backgroundColor: 'rgba(139, 92, 246, 0.2)',
                        borderColor: 'rgba(139, 92, 246, 0.5)',
                      }
                    : undefined,
                ]}
                className={`flex-1 items-center justify-center rounded-xl border px-2 py-2 ${
                  isActive ? '' : 'border-slate-800 bg-slate-900'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    isActive ? 'text-violet-300' : 'text-slate-400'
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

      {/* Main Scrollable Content */}
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={ACCENT}
          />
        }
      >
        {/* TAB 1: CIRCUIT OTB */}
        {activeTab === 'circuit' && (
          <View className="gap-4">
            {/* Live Lichess Broadcasts Banner */}
            <LiveBroadcastBanner
              broadcasts={liveBroadcasts}
              onPressBroadcast={(item) =>
                navigateTo(
                  buildTournamentDeepLink(item.tour.id, {
                    roundId: item.round?.id,
                    live: true,
                  }),
                )
              }
            />

            {/* Search Input */}
            <SearchInputBar
              value={circuitSearch}
              onChangeText={setCircuitSearch}
              placeholder="Rechercher un tournoi ou un lieu..."
            />

            {/* Category Filter Pills */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {CATEGORY_FILTERS.map((cat) => {
                const isActive = selectedCategory === cat.key;
                return (
                  <Pressable
                    key={cat.key}
                    onPress={() => setSelectedCategory(cat.key)}
                    style={({ pressed }) => [
                      pressed ? { opacity: 0.85 } : undefined,
                      isActive
                        ? {
                            backgroundColor: 'rgba(139, 92, 246, 0.2)',
                            borderColor: 'rgba(139, 92, 246, 0.55)',
                          }
                        : undefined,
                    ]}
                    className={`rounded-full border px-3.5 py-1.5 ${
                      isActive ? '' : 'border-slate-800 bg-slate-900'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        isActive ? 'text-violet-300' : 'text-slate-300'
                      }`}
                    >
                      {cat.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Year Filter Pills */}
            {availableYears.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
              >
                <Pressable
                  onPress={() => setSelectedYear('all')}
                  style={({ pressed }) => [
                    pressed ? { opacity: 0.85 } : undefined,
                    selectedYear === 'all'
                      ? {
                          backgroundColor: 'rgba(139, 92, 246, 0.18)',
                          borderColor: 'rgba(139, 92, 246, 0.5)',
                        }
                      : undefined,
                  ]}
                  className={`rounded-full border px-3 py-1 ${
                    selectedYear === 'all'
                      ? ''
                      : 'border-slate-800 bg-slate-900/80'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      selectedYear === 'all'
                        ? 'text-violet-300'
                        : 'text-slate-400'
                    }`}
                  >
                    Toutes
                  </Text>
                </Pressable>

                {availableYears.map((year) => {
                  const isActive = selectedYear === year;
                  return (
                    <Pressable
                      key={year}
                      onPress={() => setSelectedYear(year)}
                      style={({ pressed }) => [
                        pressed ? { opacity: 0.85 } : undefined,
                        isActive
                          ? {
                              backgroundColor: 'rgba(139, 92, 246, 0.18)',
                              borderColor: 'rgba(139, 92, 246, 0.5)',
                            }
                          : undefined,
                      ]}
                      className={`rounded-full border px-3 py-1 ${
                        isActive ? '' : 'border-slate-800 bg-slate-900/80'
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold tabular-nums ${
                          isActive ? 'text-violet-300' : 'text-slate-400'
                        }`}
                      >
                        {year}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            {/* Loading / Error / Content */}
            {mergedQuery.isLoading ? (
              <View className="items-center py-12">
                <ActivityIndicator size="large" color={ACCENT} />
                <Text className="mt-3 text-xs text-slate-400">
                  Chargement des tournois OTB...
                </Text>
              </View>
            ) : totalFilteredTournaments === 0 ? (
              <View className="items-center">
                <EmptyState
                  title="Aucun tournoi trouvé"
                  description={
                    hasActiveCircuitFilters
                      ? 'Essayez de modifier vos filtres ou votre recherche.'
                      : 'Les données du circuit OTB sont indisponibles pour le moment.'
                  }
                />
                {hasActiveCircuitFilters && (
                  <Pressable
                    onPress={resetCircuitFilters}
                    style={({ pressed }) => [
                      pressed ? { opacity: 0.8 } : undefined,
                    ]}
                    className="mt-2 rounded-xl border border-violet-500/40 bg-violet-500/15 px-4 py-2"
                  >
                    <Text className="text-xs font-semibold text-violet-300">
                      Réinitialiser les filtres
                    </Text>
                  </Pressable>
                )}
              </View>
            ) : (
              <View className="gap-6">
                {/* En cours */}
                {ongoingTournaments.length > 0 && (
                  <View>
                    <SectionHeader
                      title="En cours"
                      count={ongoingTournaments.length}
                      accentDotColor="#EF4444"
                    />
                    <View className="gap-3">
                      {ongoingTournaments.map((t) => (
                        <TournamentCard
                          key={t.id}
                          tournament={t}
                          spoilerHidden={spoilerHidden}
                          onPress={() =>
                            navigateTo(buildTournamentDeepLink(t.id))
                          }
                        />
                      ))}
                    </View>
                  </View>
                )}

                {/* À venir */}
                {upcomingTournaments.length > 0 && (
                  <View>
                    <SectionHeader
                      title="À venir"
                      count={upcomingTournaments.length}
                      accentDotColor="#60A5FA"
                    />
                    <View className="gap-3">
                      {upcomingTournaments.map((t) => (
                        <TournamentCard
                          key={t.id}
                          tournament={t}
                          spoilerHidden={spoilerHidden}
                          onPress={() =>
                            navigateTo(buildTournamentDeepLink(t.id))
                          }
                        />
                      ))}
                    </View>
                  </View>
                )}

                {/* Terminés & archives */}
                {archiveTournaments.length > 0 && (
                  <View>
                    <SectionHeader
                      title="Terminés & archives"
                      count={archiveTournaments.length}
                      accentDotColor="#94A3B8"
                    />
                    <View className="gap-3">
                      {visibleArchives.map((t) => (
                        <TournamentCard
                          key={t.id}
                          tournament={t}
                          spoilerHidden={spoilerHidden}
                          onPress={() =>
                            navigateTo(buildTournamentDeepLink(t.id))
                          }
                        />
                      ))}
                    </View>

                    {remainingArchivesCount > 0 && (
                      <Pressable
                        onPress={() =>
                          setArchivesLimit((prev) => prev + ARCHIVES_PAGE_SIZE)
                        }
                        style={({ pressed }) => [
                          pressed ? { opacity: 0.8 } : undefined,
                          {
                            backgroundColor: 'rgba(139, 92, 246, 0.14)',
                            borderColor: 'rgba(139, 92, 246, 0.35)',
                          },
                        ]}
                        className="mt-4 items-center justify-center rounded-xl border py-3"
                      >
                        <Text className="text-xs font-bold text-violet-300">
                          Afficher les {remainingArchivesCount} autres éditions
                        </Text>
                      </Pressable>
                    )}
                  </View>
                )}
              </View>
            )}
          </View>
        )}

        {/* TAB 2: CLASSEMENT FIDE */}
        {activeTab === 'fide' && (
          <View className="gap-4">
            {/* Period & Source Metadata */}
            {fideQuery.data && (
              <View className="flex-row flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3.5 py-2.5">
                <View className="flex-row items-center gap-2">
                  <Trophy size={14} color={ACCENT} />
                  <Text className="text-xs font-semibold text-slate-200">
                    {fideQuery.data.periode || 'Classement officiel FIDE'}
                  </Text>
                </View>
                {fideQuery.data.source ? (
                  <Text className="text-[11px] text-slate-400">
                    Source : {fideQuery.data.source}
                  </Text>
                ) : null}
              </View>
            )}

            {/* Group Selector Pills */}
            <View className="flex-row gap-2">
              {FIDE_GROUPS.map((group) => {
                const isActive = fideGroup === group.key;
                return (
                  <Pressable
                    key={group.key}
                    onPress={() => handleSelectFideGroup(group.key)}
                    style={({ pressed }) => [
                      pressed ? { opacity: 0.85 } : undefined,
                      isActive
                        ? {
                            backgroundColor: 'rgba(139, 92, 246, 0.2)',
                            borderColor: 'rgba(139, 92, 246, 0.55)',
                          }
                        : undefined,
                    ]}
                    className={`flex-1 items-center rounded-xl border py-2 ${
                      isActive ? '' : 'border-slate-800 bg-slate-900'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        isActive ? 'text-violet-300' : 'text-slate-300'
                      }`}
                    >
                      {group.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Time Control Selector Pills */}
            <View className="flex-row gap-2">
              {FIDE_TIME_CONTROLS.map((tc) => {
                const isDisabled =
                  fideGroup === 'juniors' && tc.key !== 'standard';
                const isActive = effectiveTimeControl === tc.key;
                return (
                  <Pressable
                    key={tc.key}
                    disabled={isDisabled}
                    onPress={() => setFideTimeControl(tc.key)}
                    style={({ pressed }) => [
                      pressed && !isDisabled ? { opacity: 0.85 } : undefined,
                      isActive
                        ? {
                            backgroundColor: 'rgba(139, 92, 246, 0.16)',
                            borderColor: 'rgba(139, 92, 246, 0.45)',
                          }
                        : undefined,
                    ]}
                    className={`flex-1 items-center rounded-full border py-1.5 ${
                      isDisabled
                        ? 'border-slate-800/60 bg-slate-900/40 opacity-35'
                        : isActive
                          ? ''
                          : 'border-slate-800 bg-slate-900'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        isActive
                          ? 'text-violet-300'
                          : isDisabled
                            ? 'text-slate-600'
                            : 'text-slate-400'
                      }`}
                    >
                      {tc.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Search Filter */}
            <SearchInputBar
              value={fideSearch}
              onChangeText={setFideSearch}
              placeholder="Rechercher un joueur ou une fédération (FRA, NOR...)"
            />

            {/* FIDE List */}
            {fideQuery.isLoading ? (
              <View className="items-center py-12">
                <ActivityIndicator size="large" color={ACCENT} />
                <Text className="mt-3 text-xs text-slate-400">
                  Chargement du classement FIDE...
                </Text>
              </View>
            ) : fideEntries.length === 0 ? (
              <EmptyState
                title="Aucun joueur trouvé"
                description={
                  fideSearch.trim().length > 0
                    ? 'Aucun joueur ne correspond à cette recherche.'
                    : 'Classement FIDE indisponible pour le moment.'
                }
              />
            ) : (
              <View className="gap-2">
                {fideEntries.map((entry) => (
                  <FidePlayerRow
                    key={`${fideGroup}-${effectiveTimeControl}-${entry.id}-${entry.rang}`}
                    entry={entry}
                    onPress={() => navigateTo(buildPlayerDeepLink(entry.id))}
                  />
                ))}
              </View>
            )}
          </View>
        )}

        {/* TAB 3: FRANÇAIS */}
        {activeTab === 'france' && (
          <View className="gap-6">
            {/* Recent French Games */}
            <View>
              <SectionHeader
                title="Parties récentes des Français"
                count={frenchRecentGames.length}
                accentDotColor="#60A5FA"
              />

              {tournoisIndexQuery.isLoading ? (
                <View className="items-center py-10">
                  <ActivityIndicator size="large" color={ACCENT} />
                  <Text className="mt-3 text-xs text-slate-400">
                    Chargement des parties françaises...
                  </Text>
                </View>
              ) : frenchRecentGames.length === 0 ? (
                <EmptyState
                  title="Aucune partie récente"
                  description="Les parties récentes des joueurs français apparaîtront ici."
                />
              ) : (
                <View className="gap-3">
                  {frenchRecentGames.map((item) => (
                    <FrenchRecentGameCard
                      key={item.game.partie_id}
                      item={item}
                      spoilerHidden={spoilerHidden}
                      onPress={() =>
                        navigateTo(
                          buildGameDeepLink(item.game.partie_id, {
                            tournamentId: item.tournamentId,
                            roundId: item.game.ronde_id,
                          }),
                        )
                      }
                    />
                  ))}
                </View>
              )}
            </View>

            {/* Compact Top 10 France (FIDE Classique) */}
            <View>
              <View className="mb-2.5 flex-row items-center justify-between">
                <View className="flex-row items-center gap-2">
                  <Text className="text-sm">🇫🇷</Text>
                  <Text className="text-sm font-bold uppercase tracking-wider text-slate-200">
                    Top 10 France (FIDE Classique)
                  </Text>
                </View>

                <Pressable
                  onPress={() => {
                    setFideGroup('france');
                    setFideTimeControl('standard');
                    setActiveTab('fide');
                  }}
                  hitSlop={8}
                  style={({ pressed }) => [
                    pressed ? { opacity: 0.75 } : undefined,
                  ]}
                  className="flex-row items-center gap-0.5"
                >
                  <Text className="text-xs font-semibold text-violet-400">
                    Tout voir
                  </Text>
                  <ChevronRight size={13} color={ACCENT} />
                </Pressable>
              </View>

              {fideQuery.isLoading ? (
                <View className="items-center py-8">
                  <ActivityIndicator size="small" color={ACCENT} />
                </View>
              ) : top10France.length === 0 ? (
                <EmptyState
                  title="Top 10 indisponible"
                  description="Le classement FIDE France n'a pas pu être chargé."
                />
              ) : (
                <View className="gap-2">
                  {top10France.map((player) => (
                    <FidePlayerRow
                      key={`top10-fr-${player.id}-${player.rang}`}
                      entry={player}
                      compact
                      onPress={() => navigateTo(buildPlayerDeepLink(player.id))}
                    />
                  ))}
                </View>
              )}
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
