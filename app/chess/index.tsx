import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { Search, X } from 'lucide-react-native';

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
import { TitleBadge, TournamentCard } from '@/portals/chess/components';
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
import {
  Badge,
  COLORS,
  EmptyState,
  RADIUS,
  ScorePill,
  ScreenHeader,
  SpoilerText,
  TabsBar,
  type TabBarItem,
  TABULAR_NUMS,
} from '@/ui';

const ACCENT = COLORS.primary;
const ARCHIVES_PAGE_SIZE = 24;

type ChessTabKey = 'accueil' | 'fide';
type CategoryFilter = 'all' | 'en_cours' | ChessCategory;
type YearFilter = 'all' | number;

const MAIN_TABS: TabBarItem<ChessTabKey>[] = [
  { key: 'accueil', label: 'Accueil' },
  { key: 'fide', label: 'Classement FIDE' },
];

interface SegOption<T extends string> {
  key: T;
  label: string;
}

const CATEGORY_OPTIONS: SegOption<CategoryFilter>[] = [
  { key: 'all', label: 'Tous' },
  { key: 'en_cours', label: 'En cours' },
  { key: 'fide', label: 'Cycles FIDE' },
  { key: 'super', label: 'Super-tournois' },
  { key: 'europe', label: 'Europe' },
  { key: 'france', label: 'France' },
];

const FIDE_GROUP_OPTIONS: SegOption<FideRankingGroup>[] = [
  { key: 'monde', label: 'Monde' },
  { key: 'france', label: 'France' },
  { key: 'femmes', label: 'Femmes' },
  { key: 'juniors', label: 'Juniors' },
];

const FIDE_CADENCE_OPTIONS: SegOption<FideTimeControl>[] = [
  { key: 'standard', label: 'Classique' },
  { key: 'rapid', label: 'Rapide' },
  { key: 'blitz', label: 'Blitz' },
];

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
  if (!value) return null;
  const normalized = value.toLowerCase();
  if (normalized === 'fide') return 'fide';
  if (
    normalized === 'accueil' ||
    normalized === 'circuit' ||
    normalized === 'french' ||
    normalized === 'france'
  ) {
    return 'accueil';
  }
  return null;
}

function parseCategoryParam(value?: string): CategoryFilter | null {
  if (!value) return null;
  const normalized = value.toLowerCase();
  if (
    normalized === 'all' ||
    normalized === 'tous' ||
    normalized === 'en_cours' ||
    normalized === 'fide' ||
    normalized === 'super' ||
    normalized === 'europe' ||
    normalized === 'france'
  ) {
    return normalized === 'tous' ? 'all' : normalized;
  }
  return null;
}

function parseYearParam(value?: string): YearFilter | null {
  if (!value) return null;
  if (value.toLowerCase() === 'all' || value.toLowerCase() === 'toutes') {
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

function formatResultLabel(result: ChessGameResult): string {
  if (result === '1/2-1/2') return '½-½';
  if (result === '*') return 'LIVE';
  return result;
}

function compareDateDesc(a?: string, b?: string): number {
  return (b ?? '').localeCompare(a ?? '');
}

function compareDateAsc(a?: string, b?: string): number {
  return (a || '9999-99-99').localeCompare(b || '9999-99-99');
}

const MINI_PILL_STYLE: ViewStyle = {
  borderRadius: 6,
  backgroundColor: '#202B3D',
  paddingHorizontal: 7,
  paddingVertical: 2.5,
};

function LiveRedPill({ label }: { label: string }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: RADIUS.pill,
        backgroundColor: 'rgba(220, 38, 38, 0.18)',
        borderWidth: 1,
        borderColor: 'rgba(220, 38, 38, 0.4)',
      }}
    >
      <View
        style={{
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: '#EF4444',
        }}
      />
      <Text
        style={[
          TABULAR_NUMS,
          { fontSize: 11, fontWeight: '700', color: '#FCA5A5' },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

function SecHead({
  title,
  actionLabel,
  onAction,
  first = false,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  first?: boolean;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        marginTop: first ? 2 : 18,
        marginBottom: 10,
      }}
    >
      <Text
        style={{
          fontSize: 13.5,
          fontWeight: '700',
          textTransform: 'uppercase',
          letterSpacing: 0.55,
          color: COLORS.textMuted,
          flex: 1,
        }}
        numberOfLines={1}
      >
        {title}
      </Text>
      {actionLabel && onAction ? (
        <TouchableOpacity
          onPress={onAction}
          activeOpacity={0.78}
          hitSlop={8}
        >
          <Text
            style={{
              fontSize: 12.5,
              fontWeight: '600',
              color: '#38BDF8',
            }}
          >
            {actionLabel}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function GoldSegBar<T extends string>({
  options,
  activeKey,
  onChange,
  stretch = false,
}: {
  options: SegOption<T>[];
  activeKey: T;
  onChange: (key: T) => void;
  stretch?: boolean;
}) {
  if (stretch) {
    return (
      <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
        {options.map((opt) => {
          const active = opt.key === activeKey;
          return (
            <TouchableOpacity
              key={opt.key}
              onPress={() => onChange(opt.key)}
              activeOpacity={0.78}
              style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: active ? '#202B3D' : '#151C28',
                borderWidth: 1,
                borderColor: active ? 'rgba(251, 191, 36, 0.45)' : '#263248',
                borderRadius: 10,
                paddingVertical: 7,
                paddingHorizontal: 8,
              }}
            >
              <Text
                style={{
                  fontSize: 12.5,
                  fontWeight: '600',
                  color: active ? '#FBBF24' : COLORS.textMuted,
                }}
                numberOfLines={1}
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginBottom: 10 }}
      contentContainerStyle={{ gap: 6 }}
    >
      {options.map((opt) => {
        const active = opt.key === activeKey;
        return (
          <TouchableOpacity
            key={opt.key}
            onPress={() => onChange(opt.key)}
            activeOpacity={0.78}
            style={{
              backgroundColor: active ? '#202B3D' : '#151C28',
              borderWidth: 1,
              borderColor: active ? 'rgba(251, 191, 36, 0.45)' : '#263248',
              borderRadius: 10,
              paddingVertical: 7,
              paddingHorizontal: 11,
            }}
          >
            <Text
              style={[
                TABULAR_NUMS,
                {
                  fontSize: 12.5,
                  fontWeight: '600',
                  color: active ? '#FBBF24' : COLORS.textMuted,
                },
              ]}
            >
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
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
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 }}>
      <View
        style={{
          width: 9,
          height: 9,
          borderRadius: 2,
          borderWidth: 1,
          backgroundColor: side === 'white' ? '#F8FAFC' : '#1E293B',
          borderColor: '#475569',
        }}
      />
      {flag ? <Text style={{ fontSize: 12 }}>{flag}</Text> : null}
      <TitleBadge title={player.titre} compact />
      <Text
        style={{
          flex: 1,
          fontSize: 14,
          fontWeight: isWinner ? '700' : '600',
          color: isWinner ? '#FFFFFF' : COLORS.text,
        }}
        numberOfLines={1}
      >
        {displayName}
      </Text>
      {player.elo != null ? (
        <Text
          style={[
            TABULAR_NUMS,
            { fontSize: 12, color: COLORS.textMuted, fontWeight: '500' },
          ]}
        >
          {player.elo}
        </Text>
      ) : null}
    </View>
  );
}

function FocusFrenchCard({
  item,
  spoilerHidden,
  onPress,
}: {
  item: AggregatedFrenchGame;
  spoilerHidden: boolean;
  onPress: () => void;
}) {
  const { game, tournamentName } = item;
  const resultLabel = formatResultLabel(game.resultat);
  const isLive = game.resultat === '*';
  const shouldMaskResult = spoilerHidden && !isLive;
  const whiteWon = !shouldMaskResult && game.resultat === '1-0';
  const blackWon = !shouldMaskResult && game.resultat === '0-1';
  const pb = game.precision?.blancs;
  const pn = game.precision?.noirs;
  const openingText = [game.eco, game.ouverture].filter(Boolean).join(' · ');

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.78}
      style={{
        backgroundColor: '#151C28',
        borderWidth: 1,
        borderColor: '#263248',
        borderLeftWidth: 3,
        borderLeftColor: '#60A5FA',
        borderRadius: 14,
        paddingVertical: 12,
        paddingHorizontal: 14,
      }}
    >
      {/* .focus-meta: tournoi · ronde | date */}
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          marginBottom: 6,
        }}
      >
        <Text
          style={{ flex: 1, fontSize: 11.5, color: COLORS.textMuted }}
          numberOfLines={1}
        >
          {[tournamentName, game.ronde].filter(Boolean).join(' · ')}
        </Text>
        {game.date ? (
          <Text
            style={[
              TABULAR_NUMS,
              { fontSize: 11.5, color: COLORS.textMuted, flexShrink: 0 },
            ]}
          >
            {game.date}
          </Text>
        ) : null}
      </View>

      {/* Players + Result pill */}
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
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

        <View style={{ flexShrink: 0 }}>
          {shouldMaskResult ? (
            <SpoilerText
              value={resultLabel}
              hidden={true}
              placeholder="Masqué"
              className="px-2 py-1 text-xs"
            />
          ) : (
            <ScorePill value={resultLabel} live={isLive} minWidth={48} />
          )}
        </View>
      </View>

      {/* .focus-summary */}
      {!spoilerHidden && game.resume ? (
        <Text
          style={{
            marginTop: 8,
            fontSize: 13,
            lineHeight: 19.5,
            color: '#CBD5E1',
          }}
        >
          {game.resume}
        </Text>
      ) : null}

      {/* .focus-pills */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 6,
          marginTop: 8,
        }}
      >
        {openingText ? (
          <View style={MINI_PILL_STYLE}>
            <Text style={{ fontSize: 11, color: COLORS.textMuted }} numberOfLines={1}>
              {openingText}
            </Text>
          </View>
        ) : null}
        {pb != null && pn != null ? (
          <View style={MINI_PILL_STYLE}>
            <Text
              style={[TABULAR_NUMS, { fontSize: 11, color: COLORS.textMuted }]}
            >
              Précision{' '}
              <Text style={{ fontWeight: '700', color: COLORS.text }}>
                {pb.toFixed(1).replace('.', ',')} %
              </Text>{' '}
              /{' '}
              <Text style={{ fontWeight: '700', color: COLORS.text }}>
                {pn.toFixed(1).replace('.', ',')} %
              </Text>
            </Text>
          </View>
        ) : null}
        {game.nb_coups > 0 ? (
          <View style={MINI_PILL_STYLE}>
            <Text
              style={[TABULAR_NUMS, { fontSize: 11, color: COLORS.textMuted }]}
            >
              {game.nb_coups} coups
            </Text>
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

function LiveBroadcastCard({
  item,
  onPress,
}: {
  item: LichessBroadcastItem;
  onPress: () => void;
}) {
  const roundName = item.round?.name?.trim() ?? '';
  const location = item.tour.info?.location?.trim() ?? '';
  const subline = [roundName, location].filter(Boolean).join(' · ');

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.78}
      style={{
        backgroundColor: '#151C28',
        borderWidth: 1,
        borderColor: '#263248',
        borderLeftWidth: 3,
        borderLeftColor: '#EF4444',
        borderRadius: 14,
        paddingVertical: 12,
        paddingHorizontal: 14,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <Text
          style={{
            flex: 1,
            fontSize: 14.5,
            fontWeight: '700',
            color: COLORS.text,
          }}
          numberOfLines={1}
        >
          {item.tour.name}
        </Text>
        <LiveRedPill label="En cours" />
      </View>
      {subline ? (
        <Text
          style={{
            marginTop: 4,
            fontSize: 11.5,
            color: COLORS.textMuted,
          }}
          numberOfLines={1}
        >
          {subline}
        </Text>
      ) : null}
    </TouchableOpacity>
  );
}

function FideTableRow({
  entry,
  isLast,
  showBirthYear,
  onPress,
}: {
  entry: FidePlayerEntry;
  isLast: boolean;
  showBirthYear: boolean;
  onPress: () => void;
}) {
  const flag = flagCodeToEmoji(entry.drapeau || entry.fed);
  const displayName = formatDisplayName(entry.nom);

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.78}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 9,
        backgroundColor: '#151C28',
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: 'rgba(38, 50, 72, 0.55)',
        borderLeftWidth: entry.francais ? 3 : 0,
        borderLeftColor: entry.francais ? '#60A5FA' : 'transparent',
      }}
    >
      <Text
        style={[
          TABULAR_NUMS,
          {
            width: 34,
            fontSize: 13,
            color: COLORS.text,
          },
        ]}
        numberOfLines={1}
      >
        {entry.rang}
      </Text>

      <View
        style={{
          flex: 1,
          minWidth: 0,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingRight: 8,
        }}
      >
        {flag ? <Text style={{ fontSize: 13 }}>{flag}</Text> : null}
        <TitleBadge title={entry.titre} compact />
        <Text
          style={{
            flex: 1,
            fontSize: 13,
            fontWeight: '500',
            color: COLORS.text,
          }}
          numberOfLines={1}
        >
          {displayName}
        </Text>
      </View>

      <Text
        style={[
          TABULAR_NUMS,
          {
            width: 52,
            textAlign: 'right',
            fontSize: 13,
            fontWeight: '700',
            color: COLORS.text,
          },
        ]}
      >
        {entry.elo}
      </Text>

      {showBirthYear ? (
        <Text
          style={[
            TABULAR_NUMS,
            {
              width: 46,
              textAlign: 'right',
              fontSize: 12.5,
              color: COLORS.textMuted,
            },
          ]}
        >
          {entry.naissance || '—'}
        </Text>
      ) : null}
    </TouchableOpacity>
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
    () => parseTabParam(tabParam) ?? 'accueil',
  );
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>(
    () => parseCategoryParam(categoryParam) ?? 'all',
  );
  const [selectedYear, setSelectedYear] = useState<YearFilter>(
    () => parseYearParam(yearParam) ?? 'all',
  );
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
  }, [selectedCategory, selectedYear]);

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

  // Filtered & grouped tournaments
  const { ongoingTournaments, upcomingTournaments, archiveTournaments } =
    useMemo(() => {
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
    }, [allTournaments, selectedCategory, selectedYear]);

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

  const nonEmptyGroupCount =
    (ongoingTournaments.length > 0 ? 1 : 0) +
    (upcomingTournaments.length > 0 ? 1 : 0) +
    (archiveTournaments.length > 0 ? 1 : 0);
  const showGroupHeaders = nonEmptyGroupCount > 1;

  // Recent French games (max 6 on Accueil)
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

    return aggregated.slice(0, 6);
  }, [tournoisIndexQuery.data]);

  const top5France = useMemo<FidePlayerEntry[]>(
    () => (fideQuery.data?.france?.standard ?? []).slice(0, 5),
    [fideQuery.data],
  );

  // FIDE Ranking rows
  const effectiveTimeControl: FideTimeControl =
    fideGroup === 'juniors' ? 'standard' : fideTimeControl;

  const fideEntries = useMemo<FidePlayerEntry[]>(() => {
    const data = fideQuery.data;
    if (!data) return [];

    const list =
      fideGroup === 'juniors'
        ? data.juniors?.standard ?? []
        : data[fideGroup]?.[effectiveTimeControl] ?? [];

    const query = normalizeText(fideSearch);
    if (!query) return list;

    return list.filter((entry) => {
      const haystack = normalizeText(
        `${entry.nom} ${formatDisplayName(entry.nom)} ${entry.fed} ${entry.titre}`,
      );
      return haystack.includes(query);
    });
  }, [fideQuery.data, fideGroup, effectiveTimeControl, fideSearch]);

  const yearOptions = useMemo<SegOption<string>[]>(
    () => [
      { key: 'all', label: 'Toutes années' },
      ...availableYears.map((y) => ({ key: String(y), label: String(y) })),
    ],
    [availableYears],
  );

  const fideCadenceOptions = useMemo<SegOption<FideTimeControl>[]>(
    () =>
      fideGroup === 'juniors'
        ? [FIDE_CADENCE_OPTIONS[0]]
        : FIDE_CADENCE_OPTIONS,
    [fideGroup],
  );

  const navigateTo = useCallback(
    (href: string) => {
      router.push(href as Href);
    },
    [router],
  );

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      edges={['top', 'left', 'right']}
    >
      {/* Header matching Echecs/index.html */}
      <ScreenHeader
        title="♔ Échecs"
        onBack={() => router.back()}
        accentColor={COLORS.chess}
        bordered={false}
        rightSlot={
          <>
            {liveBroadcasts.length > 0 ? (
              <LiveRedPill label={`Direct · ${liveBroadcasts.length}`} />
            ) : null}
            {spoilerHidden ? (
              <Badge label="Anti-spoiler" variant="spoiler" />
            ) : null}
          </>
        }
      />

      {/* Clean 2-tab TabsBar: Accueil | Classement FIDE */}
      <TabsBar
        tabs={MAIN_TABS}
        activeKey={activeTab}
        onChange={setActiveTab}
        accentColor={ACCENT}
      />

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 14,
          paddingTop: 12,
          paddingBottom: 44,
        }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={ACCENT}
            colors={[ACCENT]}
          />
        }
      >
        {/* TAB 1: ACCUEIL */}
        {activeTab === 'accueil' && (
          <View>
            {/* 1. En direct (Lichess) — max 4 */}
            {liveBroadcasts.length > 0 ? (
              <View>
                <SecHead title="En direct (Lichess)" first />
                <View style={{ gap: 10 }}>
                  {liveBroadcasts.slice(0, 4).map((item) => (
                    <LiveBroadcastCard
                      key={`${item.tour.id}-${item.round?.id ?? 'live'}`}
                      item={item}
                      onPress={() =>
                        navigateTo(
                          buildTournamentDeepLink(item.tour.id, {
                            roundId: item.round?.id,
                            live: true,
                          }),
                        )
                      }
                    />
                  ))}
                </View>
              </View>
            ) : null}

            {/* 2. Focus joueurs français — max 6 */}
            {frenchRecentGames.length > 0 ? (
              <View>
                <SecHead
                  title="Focus joueurs français"
                  first={liveBroadcasts.length === 0}
                />
                <View style={{ gap: 10 }}>
                  {frenchRecentGames.map((item) => (
                    <FocusFrenchCard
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
              </View>
            ) : null}

            {/* 3. Tournois majeurs du circuit (N) */}
            <SecHead
              title={`Tournois majeurs du circuit (${allTournaments.length})`}
              first={
                liveBroadcasts.length === 0 && frenchRecentGames.length === 0
              }
            />

            <GoldSegBar
              options={CATEGORY_OPTIONS}
              activeKey={selectedCategory}
              onChange={setSelectedCategory}
            />

            {availableYears.length > 1 ? (
              <View style={{ marginTop: -4 }}>
                <GoldSegBar
                  options={yearOptions}
                  activeKey={
                    selectedYear === 'all' ? 'all' : String(selectedYear)
                  }
                  onChange={(key) =>
                    setSelectedYear(key === 'all' ? 'all' : Number(key))
                  }
                />
              </View>
            ) : null}

            {mergedQuery.isLoading ? (
              <View style={{ alignItems: 'center', paddingVertical: 40 }}>
                <ActivityIndicator size="large" color={ACCENT} />
                <Text
                  style={{
                    marginTop: 10,
                    fontSize: 12.5,
                    color: COLORS.textMuted,
                  }}
                >
                  Chargement des tournois…
                </Text>
              </View>
            ) : totalFilteredTournaments === 0 ? (
              <View style={{ paddingVertical: 28, alignItems: 'center' }}>
                <Text style={{ fontSize: 13.5, color: COLORS.textMuted }}>
                  Aucun tournoi dans cette sélection.
                </Text>
              </View>
            ) : (
              <View>
                {/* En cours */}
                {ongoingTournaments.length > 0 ? (
                  <View>
                    {showGroupHeaders ? (
                      <Text
                        style={{
                          marginTop: 8,
                          marginBottom: 6,
                          marginHorizontal: 2,
                          fontSize: 11,
                          fontWeight: '700',
                          textTransform: 'uppercase',
                          letterSpacing: 0.5,
                          color: COLORS.textMuted,
                        }}
                      >
                        En cours ({ongoingTournaments.length})
                      </Text>
                    ) : null}
                    <View style={{ gap: 10 }}>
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
                ) : null}

                {/* À venir */}
                {upcomingTournaments.length > 0 ? (
                  <View style={{ marginTop: ongoingTournaments.length > 0 ? 10 : 0 }}>
                    {showGroupHeaders ? (
                      <Text
                        style={{
                          marginTop: 8,
                          marginBottom: 6,
                          marginHorizontal: 2,
                          fontSize: 11,
                          fontWeight: '700',
                          textTransform: 'uppercase',
                          letterSpacing: 0.5,
                          color: COLORS.textMuted,
                        }}
                      >
                        À venir ({upcomingTournaments.length})
                      </Text>
                    ) : null}
                    <View style={{ gap: 10 }}>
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
                ) : null}

                {/* Terminés & archives */}
                {archiveTournaments.length > 0 ? (
                  <View
                    style={{
                      marginTop:
                        ongoingTournaments.length > 0 ||
                        upcomingTournaments.length > 0
                          ? 10
                          : 0,
                    }}
                  >
                    {showGroupHeaders ? (
                      <Text
                        style={{
                          marginTop: 8,
                          marginBottom: 6,
                          marginHorizontal: 2,
                          fontSize: 11,
                          fontWeight: '700',
                          textTransform: 'uppercase',
                          letterSpacing: 0.5,
                          color: COLORS.textMuted,
                        }}
                      >
                        Terminés & archives ({archiveTournaments.length})
                      </Text>
                    ) : null}
                    <View style={{ gap: 10 }}>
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

                    {remainingArchivesCount > 0 ? (
                      <TouchableOpacity
                        onPress={() =>
                          setArchivesLimit(archiveTournaments.length)
                        }
                        activeOpacity={0.78}
                        style={{
                          marginTop: 10,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: '#151C28',
                          borderWidth: 1,
                          borderColor: '#263248',
                          borderRadius: 12,
                          paddingVertical: 11,
                          paddingHorizontal: 14,
                        }}
                      >
                        <Text
                          style={[
                            TABULAR_NUMS,
                            {
                              fontSize: 13,
                              fontWeight: '600',
                              color: '#38BDF8',
                            },
                          ]}
                        >
                          Afficher les {remainingArchivesCount} autres éditions du circuit
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ) : null}
              </View>
            )}

            {/* 4. Top France FIDE (Top 5, 3-col table) */}
            {top5France.length > 0 ? (
              <View>
                <SecHead
                  title={`Top France FIDE${
                    fideQuery.data?.periode ? ` (${fideQuery.data.periode})` : ''
                  }`}
                  actionLabel="Voir tout →"
                  onAction={() => {
                    setFideGroup('france');
                    setFideTimeControl('standard');
                    setActiveTab('fide');
                  }}
                />
                <View
                  style={{
                    backgroundColor: '#151C28',
                    borderWidth: 1,
                    borderColor: '#263248',
                    borderRadius: 14,
                    overflow: 'hidden',
                  }}
                >
                  {/* 3-col Table Header: # | Joueur | Elo */}
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingHorizontal: 10,
                      paddingVertical: 9,
                      borderBottomWidth: 1,
                      borderBottomColor: '#263248',
                    }}
                  >
                    <Text
                      style={{
                        width: 34,
                        fontSize: 11,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.4,
                        color: COLORS.textMuted,
                      }}
                    >
                      #
                    </Text>
                    <Text
                      style={{
                        flex: 1,
                        fontSize: 11,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.4,
                        color: COLORS.textMuted,
                      }}
                    >
                      Joueur
                    </Text>
                    <Text
                      style={{
                        width: 52,
                        textAlign: 'right',
                        fontSize: 11,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.4,
                        color: COLORS.textMuted,
                      }}
                    >
                      Elo
                    </Text>
                  </View>

                  {top5France.map((entry, idx) => (
                    <FideTableRow
                      key={`top-fra-${entry.id}-${entry.rang}`}
                      entry={entry}
                      isLast={idx === top5France.length - 1}
                      showBirthYear={false}
                      onPress={() => navigateTo(buildPlayerDeepLink(entry.id))}
                    />
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        )}

        {/* TAB 2: CLASSEMENT FIDE */}
        {activeTab === 'fide' && (
          <View>
            <SecHead
              title={`Classement FIDE${
                fideQuery.data?.periode ? ` · ${fideQuery.data.periode}` : ''
              }`}
              first
            />

            <GoldSegBar
              options={FIDE_GROUP_OPTIONS}
              activeKey={fideGroup}
              onChange={handleSelectFideGroup}
              stretch
            />

            <GoldSegBar
              options={fideCadenceOptions}
              activeKey={effectiveTimeControl}
              onChange={setFideTimeControl}
              stretch
            />

            {/* Search input */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                borderRadius: 10,
                borderWidth: 1,
                borderColor: '#263248',
                backgroundColor: '#151C28',
                paddingHorizontal: 12,
                paddingVertical: 9,
                marginBottom: 10,
              }}
            >
              <Search
                size={15}
                color={COLORS.textMuted}
                style={{ marginRight: 8 }}
              />
              <TextInput
                value={fideSearch}
                onChangeText={setFideSearch}
                placeholder="Filtrer un joueur ou une fédération (ex. FRA, Carlsen)…"
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                style={{
                  flex: 1,
                  fontSize: 13.5,
                  color: COLORS.text,
                  padding: 0,
                }}
              />
              {fideSearch.length > 0 ? (
                <TouchableOpacity
                  onPress={() => setFideSearch('')}
                  activeOpacity={0.78}
                  hitSlop={8}
                  style={{
                    marginLeft: 8,
                    borderRadius: RADIUS.pill,
                    backgroundColor: '#202B3D',
                    padding: 4,
                  }}
                  accessibilityLabel="Effacer la recherche"
                >
                  <X size={13} color={COLORS.textSecondary} />
                </TouchableOpacity>
              ) : null}
            </View>

            {fideQuery.isLoading ? (
              <View style={{ alignItems: 'center', paddingVertical: 48 }}>
                <ActivityIndicator size="large" color={ACCENT} />
                <Text
                  style={{
                    marginTop: 12,
                    fontSize: 12.5,
                    color: COLORS.textMuted,
                  }}
                >
                  Chargement du classement FIDE…
                </Text>
              </View>
            ) : !fideQuery.data ? (
              <EmptyState
                title="Classement FIDE indisponible"
                description="Classement FIDE non encore collecté."
              />
            ) : fideEntries.length === 0 ? (
              <EmptyState
                title="Aucun joueur trouvé"
                description="Aucun joueur ne correspond à cette recherche."
              />
            ) : (
              <View
                style={{
                  backgroundColor: '#151C28',
                  borderWidth: 1,
                  borderColor: '#263248',
                  borderRadius: 14,
                  overflow: 'hidden',
                }}
              >
                {/* 4-column Table Header: # | Joueur | Elo | Né */}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingHorizontal: 10,
                    paddingVertical: 9,
                    borderBottomWidth: 1,
                    borderBottomColor: '#263248',
                  }}
                >
                  <Text
                    style={{
                      width: 34,
                      fontSize: 11,
                      fontWeight: '700',
                      textTransform: 'uppercase',
                      letterSpacing: 0.4,
                      color: COLORS.textMuted,
                    }}
                  >
                    #
                  </Text>
                  <Text
                    style={{
                      flex: 1,
                      fontSize: 11,
                      fontWeight: '700',
                      textTransform: 'uppercase',
                      letterSpacing: 0.4,
                      color: COLORS.textMuted,
                    }}
                  >
                    Joueur
                  </Text>
                  <Text
                    style={{
                      width: 52,
                      textAlign: 'right',
                      fontSize: 11,
                      fontWeight: '700',
                      textTransform: 'uppercase',
                      letterSpacing: 0.4,
                      color: COLORS.textMuted,
                    }}
                  >
                    Elo
                  </Text>
                  <Text
                    style={{
                      width: 46,
                      textAlign: 'right',
                      fontSize: 11,
                      fontWeight: '700',
                      textTransform: 'uppercase',
                      letterSpacing: 0.4,
                      color: COLORS.textMuted,
                    }}
                  >
                    Né
                  </Text>
                </View>

                {fideEntries.map((entry, idx) => (
                  <FideTableRow
                    key={`${fideGroup}-${effectiveTimeControl}-${entry.id}-${entry.rang}`}
                    entry={entry}
                    isLast={idx === fideEntries.length - 1}
                    showBirthYear={true}
                    onPress={() => navigateTo(buildPlayerDeepLink(entry.id))}
                  />
                ))}
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
