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
  Calendar,
  ChevronRight,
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
import {
  Badge,
  Card,
  COLORS,
  EmptyState,
  FilterChips,
  type FilterChipOption,
  RADIUS,
  ScorePill,
  ScreenHeader,
  SectionHeader,
  SpoilerText,
  TabsBar,
  type TabBarItem,
  TABULAR_NUMS,
} from '@/ui';

const ACCENT = COLORS.primary;
const ARCHIVES_PAGE_SIZE = 24;

type ChessTabKey = 'circuit' | 'fide' | 'france';
type CategoryFilter = 'all' | 'en_cours' | ChessCategory;
type YearFilter = 'all' | number;

const MAIN_TABS: TabBarItem<ChessTabKey>[] = [
  { key: 'circuit', label: 'Circuit OTB' },
  { key: 'fide', label: 'Classement FIDE' },
  { key: 'france', label: 'Français' },
];

const CATEGORY_FILTERS: FilterChipOption<CategoryFilter>[] = [
  { key: 'all', label: 'Tous' },
  { key: 'en_cours', label: 'En cours', accentColor: COLORS.win },
  { key: 'fide', label: 'Cycles FIDE', accentColor: COLORS.fide },
  { key: 'super', label: 'Super-tournois', accentColor: COLORS.primary },
  { key: 'europe', label: 'Europe', accentColor: '#34D399' },
  { key: 'france', label: 'France', accentColor: COLORS.french },
];

const FIDE_GROUPS: FilterChipOption<FideRankingGroup>[] = [
  { key: 'monde', label: 'Monde' },
  { key: 'france', label: 'France', accentColor: COLORS.french },
  { key: 'femmes', label: 'Femmes', accentColor: COLORS.fide },
  { key: 'juniors', label: 'Juniors', accentColor: COLORS.elo },
];

const FIDE_TIME_CONTROLS: FilterChipOption<FideTimeControl>[] = [
  { key: 'standard', label: 'Classique', accentColor: COLORS.elo },
  { key: 'rapid', label: 'Rapide', accentColor: COLORS.primary },
  { key: 'blitz', label: 'Blitz', accentColor: COLORS.chess },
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
  if (result === '*') return 'LIVE';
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
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: RADIUS.tile,
        borderWidth: 1,
        borderColor: COLORS.border,
        backgroundColor: COLORS.surface,
        paddingHorizontal: 12,
        paddingVertical: 9,
      }}
    >
      <Search size={15} color={COLORS.textMuted} style={{ marginRight: 8 }} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={COLORS.placeholder}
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
      {value.length > 0 && (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel="Effacer la recherche"
          hitSlop={8}
          style={{
            marginLeft: 8,
            borderRadius: RADIUS.pill,
            backgroundColor: COLORS.surfaceElevated,
            padding: 4,
          }}
        >
          <X size={13} color={COLORS.textSecondary} />
        </Pressable>
      )}
    </View>
  );
}

function CountPill({ count }: { count: number }) {
  return (
    <View
      style={{
        borderRadius: RADIUS.pill,
        borderWidth: 1,
        borderColor: COLORS.border,
        backgroundColor: COLORS.surface,
        paddingHorizontal: 8,
        paddingVertical: 2,
      }}
    >
      <Text
        style={[
          TABULAR_NUMS,
          { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
        ]}
      >
        {count}
      </Text>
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
    <Card accentColor={COLORS.live} compact>
      <View
        style={{
          marginBottom: 8,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Badge label="EN DIRECT" variant="live" />
          <Text
            style={[
              TABULAR_NUMS,
              { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
            ]}
          >
            Lichess ({broadcasts.length})
          </Text>
        </View>
        <Radio size={14} color={COLORS.liveText} />
      </View>

      <View style={{ gap: 6 }}>
        {broadcasts.map((item) => {
          const roundName = item.round?.name?.trim();
          const location = item.tour.info?.location?.trim();

          return (
            <Pressable
              key={`${item.tour.id}-${item.round?.id ?? 'live'}`}
              onPress={() => onPressBroadcast(item)}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderRadius: RADIUS.md,
                borderWidth: 1,
                borderColor: COLORS.border,
                backgroundColor: pressed
                  ? COLORS.surfaceHover
                  : COLORS.surfaceInset,
                paddingHorizontal: 11,
                paddingVertical: 9,
              })}
            >
              <View style={{ marginRight: 8, flex: 1, minWidth: 0 }}>
                <Text
                  style={{ fontSize: 13.5, fontWeight: '700', color: COLORS.text }}
                  numberOfLines={1}
                >
                  {item.tour.name}
                </Text>
                {(roundName || location) && (
                  <Text
                    style={{
                      marginTop: 2,
                      fontSize: 11.5,
                      color: COLORS.textMuted,
                    }}
                    numberOfLines={1}
                  >
                    {[roundName, location].filter(Boolean).join(' · ')}
                  </Text>
                )}
              </View>
              <ChevronRight size={15} color={COLORS.liveText} />
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

interface FidePlayerRowProps {
  entry: FidePlayerEntry;
  index: number;
  isLast: boolean;
  compact?: boolean;
  onPress: () => void;
}

function FidePlayerRow({
  entry,
  index,
  isLast,
  compact = false,
  onPress,
}: FidePlayerRowProps) {
  const flag = flagCodeToEmoji(entry.drapeau || entry.fed);
  const displayName = formatDisplayName(entry.nom);
  const rankColor =
    entry.rang === 1
      ? COLORS.gold
      : entry.rang === 2
        ? COLORS.silver
        : entry.rang === 3
          ? COLORS.bronze
          : COLORS.textMuted;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: compact ? 9 : 10,
        backgroundColor: pressed
          ? COLORS.surfaceHover
          : entry.francais
            ? '#162033'
            : index % 2 === 1
              ? COLORS.zebra
              : 'transparent',
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: COLORS.borderSubtle,
        borderLeftWidth: entry.francais ? 3 : 0,
        borderLeftColor: entry.francais ? COLORS.french : 'transparent',
      })}
    >
      <Text
        style={[
          TABULAR_NUMS,
          {
            width: 34,
            fontSize: 12,
            fontWeight: '800',
            color: rankColor,
          },
        ]}
        numberOfLines={1}
      >
        #{entry.rang}
      </Text>

      <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {flag ? <Text style={{ fontSize: 13 }}>{flag}</Text> : null}
          <TitleBadge title={entry.titre} compact />
          <Text
            style={{
              flex: 1,
              fontSize: 13.5,
              fontWeight: entry.francais ? '700' : '600',
              color: entry.francais ? '#BFDBFE' : COLORS.text,
            }}
            numberOfLines={1}
          >
            {displayName}
          </Text>
        </View>

        <View
          style={{
            marginTop: 2,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
          }}
        >
          {entry.fed ? (
            <Text
              style={{
                fontSize: 11,
                fontWeight: '600',
                color: COLORS.textMuted,
              }}
            >
              {entry.fed}
            </Text>
          ) : null}
          {entry.naissance > 0 ? (
            <Text
              style={[TABULAR_NUMS, { fontSize: 11, color: COLORS.placeholder }]}
            >
              Né {entry.naissance}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View
          style={{
            borderRadius: RADIUS.sm,
            borderWidth: 1,
            borderColor: 'rgba(251, 191, 36, 0.35)',
            backgroundColor: 'rgba(251, 191, 36, 0.12)',
            paddingHorizontal: 8,
            paddingVertical: 3.5,
            minWidth: 50,
            alignItems: 'center',
          }}
        >
          <Text
            style={[
              TABULAR_NUMS,
              { fontSize: 12.5, fontWeight: '800', color: COLORS.elo },
            ]}
          >
            {entry.elo}
          </Text>
        </View>
        <ChevronRight size={14} color={COLORS.placeholder} />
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
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View
        style={{
          width: 9,
          height: 9,
          borderRadius: 2,
          borderWidth: 1,
          backgroundColor: side === 'white' ? COLORS.text : COLORS.bg,
          borderColor: side === 'white' ? COLORS.textMuted : '#475569',
        }}
      />
      {flag ? <Text style={{ fontSize: 12 }}>{flag}</Text> : null}
      <TitleBadge title={player.titre} compact />
      <Text
        style={{
          flex: 1,
          fontSize: 14,
          fontWeight: player.francais || isWinner ? '700' : '500',
          color: player.francais
            ? '#BFDBFE'
            : isWinner
              ? COLORS.text
              : COLORS.textSecondary,
        }}
        numberOfLines={1}
      >
        {displayName}
      </Text>
      {player.elo != null ? (
        <Text
          style={[
            TABULAR_NUMS,
            { fontSize: 11.5, color: COLORS.textMuted, fontWeight: '600' },
          ]}
        >
          {player.elo}
        </Text>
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
  const isLive = game.resultat === '*';
  const shouldMaskResult = spoilerHidden && !isLive;

  const whiteWon = !shouldMaskResult && game.resultat === '1-0';
  const blackWon = !shouldMaskResult && game.resultat === '0-1';
  const openingLabel = [game.eco, game.ouverture].filter(Boolean).join(' · ');

  return (
    <Card onPress={onPress} accentColor={COLORS.french} highlightFrench compact>
      {/* Tournament + Round + Date */}
      <View
        style={{
          marginBottom: 8,
          flexDirection: 'row',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={{ fontSize: 12.5, fontWeight: '700', color: COLORS.text }}
            numberOfLines={1}
          >
            {tournamentName}
          </Text>
          <View
            style={{
              marginTop: 2,
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              columnGap: 8,
              rowGap: 2,
            }}
          >
            {game.ronde ? (
              <Text style={{ fontSize: 11, color: COLORS.textMuted }}>
                {game.ronde}
              </Text>
            ) : null}
            {dateLabel ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Calendar size={10} color={COLORS.placeholder} />
                <Text
                  style={[
                    TABULAR_NUMS,
                    { fontSize: 11, color: COLORS.textMuted },
                  ]}
                >
                  {dateLabel}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
        <ChessCategoryBadge category={tournamentCategory} compact />
      </View>

      {/* Players & Result */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <View style={{ flex: 1, gap: 5, minWidth: 0 }}>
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

        <View
          style={{
            flexShrink: 0,
            alignItems: 'flex-end',
            justifyContent: 'center',
          }}
        >
          {shouldMaskResult ? (
            <SpoilerText
              value={resultLabel}
              hidden={true}
              placeholder="Masqué"
              className="px-2 py-1 text-xs"
            />
          ) : (
            <ScorePill value={resultLabel} live={isLive} minWidth={50} />
          )}
        </View>
      </View>

      {/* Deterministic summary snippet */}
      {!spoilerHidden && game.resume ? (
        <View
          style={{
            marginTop: 9,
            paddingTop: 8,
            borderTopWidth: 1,
            borderTopColor: COLORS.borderSubtle,
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: 6,
          }}
        >
          <Sparkles size={12} color={COLORS.primary} style={{ marginTop: 3 }} />
          <Text
            style={{
              flex: 1,
              fontSize: 12.5,
              lineHeight: 18,
              color: '#CBD5E1',
            }}
            numberOfLines={3}
          >
            {game.resume}
          </Text>
        </View>
      ) : null}

      {/* Footer: Opening + Precision chips */}
      {(openingLabel || game.precision) && (
        <View
          style={{
            marginTop: 9,
            paddingTop: 7,
            borderTopWidth: 1,
            borderTopColor: COLORS.borderSubtle,
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <Text
            style={{ flex: 1, fontSize: 11, color: COLORS.textMuted }}
            numberOfLines={1}
          >
            {openingLabel || `${game.nb_coups} coups`}
          </Text>

          {game.precision && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  borderRadius: 6,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                  backgroundColor: COLORS.surfaceElevated,
                  paddingHorizontal: 6,
                  paddingVertical: 2,
                }}
              >
                <View
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 1.5,
                    borderWidth: 1,
                    borderColor: COLORS.textMuted,
                    backgroundColor: COLORS.text,
                  }}
                />
                <Text
                  style={[
                    TABULAR_NUMS,
                    { fontSize: 10.5, fontWeight: '700', color: COLORS.text },
                  ]}
                >
                  {formatPrecision(game.precision.blancs)}
                </Text>
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  borderRadius: 6,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                  backgroundColor: COLORS.surfaceElevated,
                  paddingHorizontal: 6,
                  paddingVertical: 2,
                }}
              >
                <View
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 1.5,
                    borderWidth: 1,
                    borderColor: '#475569',
                    backgroundColor: COLORS.bg,
                  }}
                />
                <Text
                  style={[
                    TABULAR_NUMS,
                    {
                      fontSize: 10.5,
                      fontWeight: '700',
                      color: COLORS.textSecondary,
                    },
                  ]}
                >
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

  const yearChipOptions = useMemo<FilterChipOption<string>[]>(
    () => [
      { key: 'all', label: 'Toutes' },
      ...availableYears.map((y) => ({ key: String(y), label: String(y) })),
    ],
    [availableYears],
  );

  const fideCadenceOptions = useMemo<FilterChipOption<FideTimeControl>[]>(
    () =>
      fideGroup === 'juniors'
        ? [FIDE_TIME_CONTROLS[0]]
        : FIDE_TIME_CONTROLS,
    [fideGroup],
  );

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      edges={['top', 'left', 'right']}
    >
      {/* Compact Header */}
      <ScreenHeader
        title="Échecs"
        subtitle={headerSubtitle}
        onBack={() => router.back()}
        accentColor={COLORS.chess}
        bordered={false}
        rightSlot={
          spoilerHidden ? (
            <Badge label="Anti-spoiler" variant="spoiler" />
          ) : undefined
        }
      />

      {/* Underline TabsBar */}
      <TabsBar
        tabs={MAIN_TABS}
        activeKey={activeTab}
        onChange={setActiveTab}
        accentColor={ACCENT}
      />

      {/* Main Scrollable Content */}
      <ScrollView
        contentContainerStyle={{ paddingVertical: 14, paddingBottom: 40 }}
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
        {/* TAB 1: CIRCUIT OTB */}
        {activeTab === 'circuit' && (
          <View style={{ gap: 12 }}>
            {/* Live Lichess Broadcasts Banner */}
            {liveBroadcasts.length > 0 && (
              <View style={{ paddingHorizontal: 14 }}>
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
              </View>
            )}

            {/* Search Input */}
            <View style={{ paddingHorizontal: 14 }}>
              <SearchInputBar
                value={circuitSearch}
                onChangeText={setCircuitSearch}
                placeholder="Rechercher un tournoi ou un lieu..."
              />
            </View>

            {/* Category Filter Chips */}
            <FilterChips
              options={CATEGORY_FILTERS}
              activeKey={selectedCategory}
              onChange={setSelectedCategory}
              accentColor={ACCENT}
            />

            {/* Year Filter Chips */}
            {availableYears.length > 0 && (
              <FilterChips
                options={yearChipOptions}
                activeKey={selectedYear === 'all' ? 'all' : String(selectedYear)}
                onChange={(key) =>
                  setSelectedYear(key === 'all' ? 'all' : Number(key))
                }
                accentColor={ACCENT}
              />
            )}

            {/* Loading / Error / Content */}
            <View style={{ paddingHorizontal: 14, marginTop: 2 }}>
              {mergedQuery.isLoading ? (
                <View style={{ alignItems: 'center', paddingVertical: 48 }}>
                  <ActivityIndicator size="large" color={ACCENT} />
                  <Text
                    style={{
                      marginTop: 12,
                      fontSize: 12.5,
                      color: COLORS.textMuted,
                    }}
                  >
                    Chargement des tournois OTB...
                  </Text>
                </View>
              ) : totalFilteredTournaments === 0 ? (
                <EmptyState
                  title="Aucun tournoi trouvé"
                  description={
                    hasActiveCircuitFilters
                      ? 'Essayez de modifier vos filtres ou votre recherche.'
                      : 'Les données du circuit OTB sont indisponibles pour le moment.'
                  }
                  actionLabel={
                    hasActiveCircuitFilters
                      ? 'Réinitialiser les filtres'
                      : undefined
                  }
                  onAction={
                    hasActiveCircuitFilters ? resetCircuitFilters : undefined
                  }
                />
              ) : (
                <View style={{ gap: 20 }}>
                  {/* En cours */}
                  {ongoingTournaments.length > 0 && (
                    <View>
                      <SectionHeader
                        title="En cours"
                        accentColor={COLORS.win}
                        rightSlot={<CountPill count={ongoingTournaments.length} />}
                      />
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
                  )}

                  {/* À venir */}
                  {upcomingTournaments.length > 0 && (
                    <View>
                      <SectionHeader
                        title="À venir"
                        accentColor={COLORS.primary}
                        rightSlot={<CountPill count={upcomingTournaments.length} />}
                      />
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
                  )}

                  {/* Terminés & archives */}
                  {archiveTournaments.length > 0 && (
                    <View>
                      <SectionHeader
                        title="Terminés & archives"
                        accentColor={COLORS.textMuted}
                        rightSlot={<CountPill count={archiveTournaments.length} />}
                      />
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

                      {remainingArchivesCount > 0 && (
                        <Pressable
                          onPress={() =>
                            setArchivesLimit((prev) => prev + ARCHIVES_PAGE_SIZE)
                          }
                          style={({ pressed }) => ({
                            marginTop: 14,
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: RADIUS.tile,
                            borderWidth: 1,
                            borderColor: 'rgba(56, 189, 248, 0.40)',
                            backgroundColor: pressed
                              ? COLORS.surfaceHover
                              : COLORS.primarySoft,
                            paddingVertical: 11,
                          })}
                        >
                          <Text
                            style={[
                              TABULAR_NUMS,
                              {
                                fontSize: 12.5,
                                fontWeight: '700',
                                color: COLORS.primary,
                              },
                            ]}
                          >
                            Afficher les {remainingArchivesCount} autres éditions
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  )}
                </View>
              )}
            </View>
          </View>
        )}

        {/* TAB 2: CLASSEMENT FIDE */}
        {activeTab === 'fide' && (
          <View style={{ gap: 12 }}>
            {/* Period & Source Metadata */}
            {fideQuery.data && (
              <View style={{ paddingHorizontal: 14 }}>
                <Card compact>
                  <View
                    style={{
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 7,
                      }}
                    >
                      <Trophy size={14} color={COLORS.elo} />
                      <Text
                        style={{
                          fontSize: 12.5,
                          fontWeight: '700',
                          color: COLORS.text,
                        }}
                      >
                        {fideQuery.data.periode || 'Classement officiel FIDE'}
                      </Text>
                    </View>
                    {fideQuery.data.source ? (
                      <Text style={{ fontSize: 11, color: COLORS.textMuted }}>
                        Source : {fideQuery.data.source}
                      </Text>
                    ) : null}
                  </View>
                </Card>
              </View>
            )}

            {/* Group Selector Chips */}
            <FilterChips
              options={FIDE_GROUPS}
              activeKey={fideGroup}
              onChange={handleSelectFideGroup}
              accentColor={ACCENT}
            />

            {/* Time Control Selector Chips */}
            <FilterChips
              options={fideCadenceOptions}
              activeKey={effectiveTimeControl}
              onChange={setFideTimeControl}
              accentColor={COLORS.elo}
            />

            {/* Search Filter */}
            <View style={{ paddingHorizontal: 14 }}>
              <SearchInputBar
                value={fideSearch}
                onChangeText={setFideSearch}
                placeholder="Rechercher un joueur ou une fédération (FRA, NOR...)"
              />
            </View>

            {/* Compact FIDE Table */}
            <View style={{ paddingHorizontal: 14 }}>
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
                <Card noPadding style={{ overflow: 'hidden' }}>
                  {/* Table Header */}
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      backgroundColor: COLORS.surfaceElevated,
                      borderBottomWidth: 1,
                      borderBottomColor: COLORS.border,
                    }}
                  >
                    <Text
                      style={{
                        width: 34,
                        fontSize: 10,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.6,
                        color: COLORS.textMuted,
                      }}
                    >
                      Rg
                    </Text>
                    <Text
                      style={{
                        flex: 1,
                        fontSize: 10,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.6,
                        color: COLORS.textMuted,
                      }}
                    >
                      Joueur
                    </Text>
                    <Text
                      style={{
                        width: 70,
                        fontSize: 10,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.6,
                        color: COLORS.textMuted,
                        textAlign: 'right',
                        paddingRight: 20,
                      }}
                    >
                      Elo
                    </Text>
                  </View>

                  {fideEntries.map((entry, idx) => (
                    <FidePlayerRow
                      key={`${fideGroup}-${effectiveTimeControl}-${entry.id}-${entry.rang}`}
                      entry={entry}
                      index={idx}
                      isLast={idx === fideEntries.length - 1}
                      onPress={() => navigateTo(buildPlayerDeepLink(entry.id))}
                    />
                  ))}
                </Card>
              )}
            </View>
          </View>
        )}

        {/* TAB 3: FRANÇAIS */}
        {activeTab === 'france' && (
          <View style={{ paddingHorizontal: 14, gap: 22 }}>
            {/* Recent French Games */}
            <View>
              <SectionHeader
                title="Parties récentes des Français"
                accentColor={COLORS.french}
                rightSlot={<CountPill count={frenchRecentGames.length} />}
              />

              {tournoisIndexQuery.isLoading ? (
                <View style={{ alignItems: 'center', paddingVertical: 40 }}>
                  <ActivityIndicator size="large" color={ACCENT} />
                  <Text
                    style={{
                      marginTop: 12,
                      fontSize: 12.5,
                      color: COLORS.textMuted,
                    }}
                  >
                    Chargement des parties françaises...
                  </Text>
                </View>
              ) : frenchRecentGames.length === 0 ? (
                <EmptyState
                  title="Aucune partie récente"
                  description="Les parties récentes des joueurs français apparaîtront ici."
                />
              ) : (
                <View style={{ gap: 10 }}>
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
              <SectionHeader
                title="🇫🇷 Top 10 France (FIDE Classique)"
                accentColor={COLORS.french}
                rightSlot={
                  <Pressable
                    onPress={() => {
                      setFideGroup('france');
                      setFideTimeControl('standard');
                      setActiveTab('fide');
                    }}
                    hitSlop={8}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 2,
                      opacity: pressed ? 0.75 : 1,
                    })}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: COLORS.primary,
                      }}
                    >
                      Tout voir
                    </Text>
                    <ChevronRight size={13} color={COLORS.primary} />
                  </Pressable>
                }
              />

              {fideQuery.isLoading ? (
                <View style={{ alignItems: 'center', paddingVertical: 32 }}>
                  <ActivityIndicator size="small" color={ACCENT} />
                </View>
              ) : top10France.length === 0 ? (
                <EmptyState
                  title="Top 10 indisponible"
                  description="Le classement FIDE France n'a pas pu être chargé."
                />
              ) : (
                <Card noPadding style={{ overflow: 'hidden' }}>
                  {top10France.map((player, idx) => (
                    <FidePlayerRow
                      key={`top10-fr-${player.id}-${player.rang}`}
                      entry={player}
                      index={idx}
                      isLast={idx === top10France.length - 1}
                      compact
                      onPress={() => navigateTo(buildPlayerDeepLink(player.id))}
                    />
                  ))}
                </Card>
              )}
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
