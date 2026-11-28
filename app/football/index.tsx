import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Calendar, EyeOff, MapPin, Sparkles } from 'lucide-react-native';

import {
  LEAGUE_CATALOG,
  buildMatchDeepLink,
  fetchEuropeClubsIndex,
  fetchEuropeProgramme,
  fetchInternationalClassements,
  fetchInternationalDay,
  fetchInternationalEditionIndex,
  fetchInternationalProgramme,
  fetchInternationalesIndex,
  fetchLeagueDay,
  fetchLeagueDayIndex,
  fetchLeagueProgramme,
  fetchLeagueSeasons,
  fetchSoiree,
  fetchSoireesIndex,
  getLeagueMeta,
} from '@/portals/football/api';
import { resolveMatchColors } from '@/portals/football/colors';
import {
  FollowEntityButton,
  MatchCard,
  StandingsTable,
  TeamBadge,
} from '@/portals/football/components';
import type {
  CompetitionBlock,
  EuropeClubIndexItem,
  EuropeCompKey,
  FootballMatch,
  FrenchClubFocus,
  InternationalCompetition,
  InternationalEdition,
  StandingRow,
  UpcomingMatchItem,
} from '@/portals/football/types';
import { useFavorites, usePreferences } from '@/store';
import { Badge, Card, EmptyState, PortalIcon, SpoilerText } from '@/ui';

const ACCENT = '#10B981';

type MainTab = 'europe' | 'leagues' | 'international';
type EuropeSubTab = 'soirees' | 'standings' | 'programme';
type LeagueSubTab = 'matches' | 'standings' | 'programme';
type IntlSubTab = 'matches' | 'groups' | 'programme';
type EuropeCompFilter = 'all' | EuropeCompKey;

const EUROPE_COMP_KEYS: readonly EuropeCompKey[] = ['ucl', 'uel', 'uecl'];

const EUROPE_COMP_LABELS: Record<EuropeCompKey, { short: string; full: string }> = {
  ucl: { short: 'LDC', full: 'Ligue des champions' },
  uel: { short: 'UEL', full: 'Ligue Europa' },
  uecl: { short: 'UECL', full: 'Ligue Conférence' },
};

const LEAGUE_OPTIONS = LEAGUE_CATALOG.filter(
  (item) => item.tier === 'major' || item.tier === 'secondary',
);

const MONTHS_FR = [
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
];

function isEuropeCompKey(value: string): value is EuropeCompKey {
  return value === 'ucl' || value === 'uel' || value === 'uecl';
}

function formatShortDate(dateStr: string): string {
  const parts = dateStr.trim().split('-');
  if (parts.length !== 3) {
    return dateStr;
  }
  const day = Number.parseInt(parts[2], 10);
  const monthIndex = Number.parseInt(parts[1], 10) - 1;
  if (Number.isNaN(day) || monthIndex < 0 || monthIndex >= MONTHS_FR.length) {
    return dateStr;
  }
  return `${day} ${MONTHS_FR[monthIndex]}`;
}

function formatKickoff(debut?: string, fallbackDate?: string): { dateLabel: string; timeLabel: string } {
  const raw = debut?.trim();
  if (raw) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      const day = parsed.getDate();
      const month = MONTHS_FR[parsed.getMonth()] ?? '';
      const hours = String(parsed.getHours()).padStart(2, '0');
      const mins = String(parsed.getMinutes()).padStart(2, '0');
      return {
        dateLabel: `${day} ${month}`.trim(),
        timeLabel: `${hours}:${mins}`,
      };
    }
  }
  return {
    dateLabel: fallbackDate ? formatShortDate(fallbackDate) : 'À venir',
    timeLabel: '',
  };
}

function getZonePillLabel(zone: string | null | undefined): { label: string; colorClass: string } | null {
  if (!zone) return null;
  const norm = zone.toLowerCase().trim();
  if (norm === 'top8' || norm.includes('ucl')) {
    return { label: 'Top 8', colorClass: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300' };
  }
  if (norm === 'playoff' || norm.includes('barrage') || norm.includes('uel')) {
    return { label: 'Barrages', colorClass: 'bg-sky-500/15 border-sky-500/35 text-sky-300' };
  }
  if (norm === 'elim' || norm.includes('rel')) {
    return { label: 'Éliminé', colorClass: 'bg-rose-500/15 border-rose-500/35 text-rose-300' };
  }
  return { label: zone, colorClass: 'bg-slate-800 border-slate-700 text-slate-300' };
}

interface IntlSelectionOption {
  key: string;
  compCode: string;
  comp: InternationalCompetition;
  edition: InternationalEdition;
  label: string;
}

interface UpcomingMatchCardProps {
  item: UpcomingMatchItem;
  competitionLabel?: string;
}

function UpcomingMatchCard({ item, competitionLabel }: UpcomingMatchCardProps) {
  const { dateLabel, timeLabel } = formatKickoff(item.debut, item.date);
  const roundLabel =
    item.tour_court?.trim() ||
    item.tour?.trim() ||
    item.stage?.trim() ||
    item.phase?.trim() ||
    (item.journee ? `J${item.journee}` : '');

  const homeName = item.home_team?.name || item.a_determiner?.[0] || 'À déterminer';
  const awayName = item.away_team?.name || item.a_determiner?.[1] || 'À déterminer';
  const homeShort = item.home_team?.short || 'TBD';
  const awayShort = item.away_team?.short || 'TBD';

  const venueParts = [item.stade?.trim(), item.ville?.trim()].filter(Boolean);
  const venueLabel = venueParts.join(' · ');

  return (
    <Card className="p-3.5">
      <View className="flex-row items-center justify-between gap-2 mb-3">
        <View className="flex-row items-center flex-1 flex-wrap gap-1.5">
          {Boolean(competitionLabel) && (
            <Text numberOfLines={1} className="text-xs font-semibold text-emerald-400">
              {competitionLabel}
            </Text>
          )}
          {Boolean(competitionLabel) && Boolean(roundLabel) && (
            <Text className="text-xs text-slate-600">•</Text>
          )}
          {Boolean(roundLabel) && (
            <Text numberOfLines={1} className="text-xs font-medium text-slate-400 shrink">
              {roundLabel}
            </Text>
          )}
        </View>

        <View className="flex-row items-center bg-blue-500/10 border border-blue-500/30 rounded-full px-2.5 py-1">
          <Calendar size={11} color="#60A5FA" style={{ marginRight: 5 }} />
          <Text className="text-[11px] font-semibold text-blue-300">
            {timeLabel ? `${dateLabel} · ${timeLabel}` : dateLabel}
          </Text>
        </View>
      </View>

      <View className="gap-2">
        <View className="flex-row items-center">
          <TeamBadge
            name={homeName}
            shortName={homeShort}
            logo={item.home_team?.logo}
            color={item.home_team?.shirt_color || '#1E293B'}
            size={24}
            isFrench={item.home_team?.is_french}
          />
          <Text
            numberOfLines={1}
            className={`ml-2.5 text-sm flex-1 ${
              item.home_team ? 'font-semibold text-slate-100' : 'italic text-slate-400'
            }`}
          >
            {homeName}
          </Text>
        </View>

        <View className="flex-row items-center">
          <TeamBadge
            name={awayName}
            shortName={awayShort}
            logo={item.away_team?.logo}
            color={item.away_team?.shirt_color || '#1E293B'}
            size={24}
            isFrench={item.away_team?.is_french}
          />
          <Text
            numberOfLines={1}
            className={`ml-2.5 text-sm flex-1 ${
              item.away_team ? 'font-semibold text-slate-100' : 'italic text-slate-400'
            }`}
          >
            {awayName}
          </Text>
        </View>
      </View>

      {Boolean(venueLabel) && (
        <View className="mt-2.5 pt-2 border-t border-slate-800/80 flex-row items-center">
          <MapPin size={12} color="#64748B" style={{ marginRight: 5 }} />
          <Text numberOfLines={1} className="text-[11px] text-slate-400 flex-1">
            {venueLabel}
          </Text>
        </View>
      )}
    </Card>
  );
}

interface FrenchClubFocusCardProps {
  focus: FrenchClubFocus;
  comp: EuropeCompKey;
  spoilerHidden: boolean;
  onPress: () => void;
}

function FrenchClubFocusCard({
  focus,
  comp,
  spoilerHidden,
  onPress,
}: FrenchClubFocusCardProps) {
  const zoneInfo = getZonePillLabel(focus.club_zone);
  const scoreDisplay =
    focus.home_team.score !== null && focus.away_team.score !== null
      ? `${focus.home_team.score} - ${focus.away_team.score}`
      : focus.status || 'À venir';

  return (
    <Card accentColor="#3B82F6" onPress={onPress} className="p-3.5">
      <View className="flex-row items-center justify-between gap-2 mb-2">
        <View className="flex-row items-center flex-1 gap-2 min-w-0">
          <View className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30">
            <Text className="text-[10px] font-bold text-emerald-300">
              {EUROPE_COMP_LABELS[comp].short}
            </Text>
          </View>
          <Text numberOfLines={1} className="text-sm font-bold text-slate-50 flex-shrink">
            {focus.club_name}
          </Text>
        </View>

        <View className="flex-row items-center gap-1.5">
          {focus.club_rank !== null && (
            <View className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700">
              <Text className="text-[10px] font-bold text-slate-200">
                #{focus.club_rank}
              </Text>
            </View>
          )}
          {zoneInfo && (
            <View className={`px-2 py-0.5 rounded-full border ${zoneInfo.colorClass}`}>
              <Text className="text-[10px] font-semibold">{zoneInfo.label}</Text>
            </View>
          )}
        </View>
      </View>

      {/* Match score line */}
      <View className="flex-row items-center justify-between bg-slate-950/60 border border-slate-800/80 rounded-xl px-3 py-2 mb-2.5">
        <View className="flex-row items-center flex-1 min-w-0">
          <TeamBadge
            name={focus.home_team.name}
            shortName={focus.home_team.short}
            logo={focus.home_team.logo}
            color={focus.home_team.shirt_color}
            size={20}
            isFrench={focus.home_team.is_french}
          />
          <Text numberOfLines={1} className="ml-2 text-xs font-semibold text-slate-200 flex-shrink">
            {focus.home_team.short || focus.home_team.name}
          </Text>
        </View>

        <View className="px-2.5">
          {spoilerHidden ? (
            <View className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700">
              <Text className="text-xs font-bold text-slate-400">• - •</Text>
            </View>
          ) : (
            <Text
              style={{ fontVariant: ['tabular-nums'] }}
              className="text-sm font-bold text-slate-50"
            >
              {scoreDisplay}
            </Text>
          )}
        </View>

        <View className="flex-row items-center justify-end flex-1 min-w-0">
          <Text numberOfLines={1} className="mr-2 text-xs font-semibold text-slate-200 flex-shrink text-right">
            {focus.away_team.short || focus.away_team.name}
          </Text>
          <TeamBadge
            name={focus.away_team.name}
            shortName={focus.away_team.short}
            logo={focus.away_team.logo}
            color={focus.away_team.shirt_color}
            size={20}
            isFrench={focus.away_team.is_french}
          />
        </View>
      </View>

      {/* AI Summary */}
      {Boolean(focus.ai_summary?.trim()) && (
        <View>
          <SpoilerText
            text={focus.ai_summary.trim()}
            hidden={spoilerHidden}
            placeholder="Résumé masqué — toucher pour révéler"
            className="text-xs text-slate-300 leading-relaxed"
          />
        </View>
      )}
    </Card>
  );
}

export default function FootballHubScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    tab?: string;
    league?: string;
    competition?: string;
    date?: string;
  }>();

  const { isSpoilerHidden } = usePreferences();
  const { getFavoritesBySport } = useFavorites();

  const spoilerHidden = isSpoilerHidden('football');
  const footballFavorites = getFavoritesBySport('football');

  const favoriteTeamIds = useMemo(() => {
    const ids = new Set<string>();
    for (const fav of footballFavorites) {
      if (fav.entityType === 'club' || fav.entityType === 'selection') {
        ids.add(fav.entityId);
      }
    }
    return ids;
  }, [footballFavorites]);

  // --- Navigation / Filter State ---
  const [activeTab, setActiveTab] = useState<MainTab>('europe');

  // Europe state
  const [europeSubTab, setEuropeSubTab] = useState<EuropeSubTab>('soirees');
  const [selectedEuropeDate, setSelectedEuropeDate] = useState<string | null>(null);
  const [europeCompFilter, setEuropeCompFilter] = useState<EuropeCompFilter>('all');
  const [europeStandingsComp, setEuropeStandingsComp] = useState<EuropeCompKey>('ucl');

  // Leagues state
  const [leagueSubTab, setLeagueSubTab] = useState<LeagueSubTab>('matches');
  const [selectedLeague, setSelectedLeague] = useState<string>('fl1');
  const [selectedLeagueDate, setSelectedLeagueDate] = useState<string | null>(null);

  // Internationales state
  const [intlSubTab, setIntlSubTab] = useState<IntlSubTab>('matches');
  const [selectedIntlComp, setSelectedIntlComp] = useState<string | null>(null);
  const [selectedIntlEdition, setSelectedIntlEdition] = useState<number | null>(null);
  const [selectedIntlDate, setSelectedIntlDate] = useState<string | null>(null);

  // Sync URL search params (deep links from Home / Universal Search)
  useEffect(() => {
    const rawLeague = typeof params.league === 'string' ? params.league.trim().toLowerCase() : '';
    const rawComp = typeof params.competition === 'string' ? params.competition.trim().toLowerCase() : '';
    const rawTab = typeof params.tab === 'string' ? params.tab.trim().toLowerCase() : '';
    const rawDate = typeof params.date === 'string' ? params.date.trim() : '';

    if (rawLeague) {
      const canonical = getLeagueMeta(rawLeague)?.code ?? rawLeague;
      if (isEuropeCompKey(canonical)) {
        setActiveTab('europe');
        setEuropeCompFilter(canonical);
        setEuropeStandingsComp(canonical);
        if (rawDate) {
          setSelectedEuropeDate(rawDate);
        }
      } else {
        setActiveTab('leagues');
        setSelectedLeague(canonical);
        setSelectedLeagueDate(rawDate || null);
      }
      return;
    }

    if (rawComp) {
      setActiveTab('international');
      setSelectedIntlComp(rawComp);
      setSelectedIntlEdition(null);
      setSelectedIntlDate(rawDate || null);
      return;
    }

    if (rawTab === 'europe' || rawTab === 'leagues' || rawTab === 'international') {
      setActiveTab(rawTab);
      if (rawDate) {
        if (rawTab === 'europe') setSelectedEuropeDate(rawDate);
        if (rawTab === 'leagues') setSelectedLeagueDate(rawDate);
        if (rawTab === 'international') setSelectedIntlDate(rawDate);
      }
    }
  }, [params.tab, params.league, params.competition, params.date]);

  // ===========================================================================
  // Tab 1: Coupes d'Europe Queries
  // ===========================================================================

  const soireesIndexQuery = useQuery({
    queryKey: ['football', 'europe', 'soirees-index'],
    queryFn: fetchSoireesIndex,
    enabled: activeTab === 'europe',
  });

  const europeClubsIndexQuery = useQuery({
    queryKey: ['football', 'europe', 'clubs-index'],
    queryFn: fetchEuropeClubsIndex,
  });

  const clubsById = useMemo(() => {
    const map = new Map<string, EuropeClubIndexItem>();
    for (const club of europeClubsIndexQuery.data?.clubs ?? []) {
      map.set(club.id, club);
    }
    return map;
  }, [europeClubsIndexQuery.data]);

  const sortedSoirees = useMemo(() => {
    const list = [...(soireesIndexQuery.data ?? [])];
    list.sort((a, b) => b.date.localeCompare(a.date));
    return list;
  }, [soireesIndexQuery.data]);

  const visibleSoirees = useMemo(() => sortedSoirees.slice(0, 12), [sortedSoirees]);

  const effectiveEuropeDate = useMemo(() => {
    if (selectedEuropeDate) {
      return selectedEuropeDate;
    }
    return sortedSoirees[0]?.date ?? null;
  }, [selectedEuropeDate, sortedSoirees]);

  const soireeQuery = useQuery({
    queryKey: ['football', 'europe', 'soiree', effectiveEuropeDate],
    queryFn: () => fetchSoiree(effectiveEuropeDate!),
    enabled: activeTab === 'europe' && Boolean(effectiveEuropeDate),
  });

  const europeProgrammeQuery = useQuery({
    queryKey: ['football', 'europe', 'programme'],
    queryFn: fetchEuropeProgramme,
    enabled: activeTab === 'europe' && europeSubTab === 'programme',
  });

  // ===========================================================================
  // Tab 2: Championnats Queries
  // ===========================================================================

  const leagueSeasonsQuery = useQuery({
    queryKey: ['football', 'leagues', 'seasons'],
    queryFn: fetchLeagueSeasons,
    enabled: activeTab === 'leagues',
  });

  const activeLeagueSeason = leagueSeasonsQuery.data?.[selectedLeague] ?? null;

  const leagueDayIndexQuery = useQuery({
    queryKey: ['football', 'leagues', 'day-index', selectedLeague, activeLeagueSeason],
    queryFn: () => fetchLeagueDayIndex(selectedLeague, activeLeagueSeason!),
    enabled: activeTab === 'leagues' && Boolean(activeLeagueSeason),
  });

  const sortedLeagueDays = useMemo(() => {
    const list = [...(leagueDayIndexQuery.data ?? [])];
    list.sort((a, b) => b.date.localeCompare(a.date));
    return list;
  }, [leagueDayIndexQuery.data]);

  const visibleLeagueDays = useMemo(() => sortedLeagueDays.slice(0, 12), [sortedLeagueDays]);

  const effectiveLeagueDate = useMemo(() => {
    if (
      selectedLeagueDate &&
      (sortedLeagueDays.length === 0 ||
        sortedLeagueDays.some((entry) => entry.date === selectedLeagueDate))
    ) {
      return selectedLeagueDate;
    }
    return sortedLeagueDays[0]?.date ?? null;
  }, [selectedLeagueDate, sortedLeagueDays]);

  const leagueDayQuery = useQuery({
    queryKey: [
      'football',
      'leagues',
      'day',
      selectedLeague,
      activeLeagueSeason,
      effectiveLeagueDate,
    ],
    queryFn: () => fetchLeagueDay(selectedLeague, activeLeagueSeason!, effectiveLeagueDate!),
    enabled:
      activeTab === 'leagues' &&
      Boolean(activeLeagueSeason) &&
      Boolean(effectiveLeagueDate) &&
      leagueSubTab !== 'programme',
  });

  const leagueProgrammeQuery = useQuery({
    queryKey: ['football', 'leagues', 'programme', selectedLeague, activeLeagueSeason],
    queryFn: () => fetchLeagueProgramme(selectedLeague, activeLeagueSeason!),
    enabled:
      activeTab === 'leagues' &&
      Boolean(activeLeagueSeason) &&
      leagueSubTab === 'programme',
  });

  // ===========================================================================
  // Tab 3: Internationales Queries
  // ===========================================================================

  const internationalesIndexQuery = useQuery({
    queryKey: ['football', 'international', 'index'],
    queryFn: fetchInternationalesIndex,
    enabled: activeTab === 'international',
  });

  const intlOptions = useMemo<IntlSelectionOption[]>(() => {
    const comps = internationalesIndexQuery.data?.competitions;
    if (!comps) return [];

    const entries = Object.entries(comps).sort(([, a], [, b]) => {
      if (a.majeure !== b.majeure) {
        return a.majeure ? -1 : 1;
      }
      const aMax = Math.max(0, ...a.editions.map((e) => e.edition));
      const bMax = Math.max(0, ...b.editions.map((e) => e.edition));
      return bMax - aMax;
    });

    const options: IntlSelectionOption[] = [];
    for (const [compCode, comp] of entries) {
      const sortedEditions = [...(comp.editions ?? [])].sort((a, b) => b.edition - a.edition);
      for (const edition of sortedEditions) {
        options.push({
          key: `${compCode}:${edition.edition}`,
          compCode,
          comp,
          edition,
          label: `${comp.court || comp.nom} ${edition.edition}`,
        });
      }
    }
    return options;
  }, [internationalesIndexQuery.data]);

  const activeIntlOption = useMemo<IntlSelectionOption | null>(() => {
    if (intlOptions.length === 0) return null;
    if (selectedIntlComp && selectedIntlEdition !== null) {
      const exact = intlOptions.find(
        (opt) => opt.compCode === selectedIntlComp && opt.edition.edition === selectedIntlEdition,
      );
      if (exact) return exact;
    }
    if (selectedIntlComp) {
      const byComp = intlOptions.find((opt) => opt.compCode === selectedIntlComp);
      if (byComp) return byComp;
    }
    return intlOptions[0];
  }, [intlOptions, selectedIntlComp, selectedIntlEdition]);

  const intlEditionIndexQuery = useQuery({
    queryKey: [
      'football',
      'international',
      'edition-index',
      activeIntlOption?.compCode,
      activeIntlOption?.edition.edition,
    ],
    queryFn: () =>
      fetchInternationalEditionIndex(
        activeIntlOption!.compCode,
        activeIntlOption!.edition.edition,
      ),
    enabled: activeTab === 'international' && Boolean(activeIntlOption),
  });

  const sortedIntlDays = useMemo(() => {
    const list = [...(intlEditionIndexQuery.data ?? [])];
    list.sort((a, b) => b.date.localeCompare(a.date));
    return list;
  }, [intlEditionIndexQuery.data]);

  const visibleIntlDays = useMemo(() => sortedIntlDays.slice(0, 12), [sortedIntlDays]);

  const effectiveIntlDate = useMemo(() => {
    if (
      selectedIntlDate &&
      (sortedIntlDays.length === 0 ||
        sortedIntlDays.some((entry) => entry.date === selectedIntlDate))
    ) {
      return selectedIntlDate;
    }
    return sortedIntlDays[0]?.date ?? null;
  }, [selectedIntlDate, sortedIntlDays]);

  const intlDayQuery = useQuery({
    queryKey: [
      'football',
      'international',
      'day',
      activeIntlOption?.compCode,
      activeIntlOption?.edition.edition,
      effectiveIntlDate,
    ],
    queryFn: () =>
      fetchInternationalDay(
        activeIntlOption!.compCode,
        activeIntlOption!.edition.edition,
        effectiveIntlDate!,
      ),
    enabled:
      activeTab === 'international' &&
      Boolean(activeIntlOption) &&
      Boolean(effectiveIntlDate) &&
      intlSubTab === 'matches',
  });

  const intlClassementsQuery = useQuery({
    queryKey: [
      'football',
      'international',
      'classements',
      activeIntlOption?.compCode,
      activeIntlOption?.edition.edition,
    ],
    queryFn: () =>
      fetchInternationalClassements(
        activeIntlOption!.compCode,
        activeIntlOption!.edition.edition,
      ),
    enabled:
      activeTab === 'international' &&
      Boolean(activeIntlOption) &&
      intlSubTab === 'groups',
  });

  const intlProgrammeQuery = useQuery({
    queryKey: [
      'football',
      'international',
      'programme',
      activeIntlOption?.compCode,
      activeIntlOption?.edition.edition,
    ],
    queryFn: () =>
      fetchInternationalProgramme(
        activeIntlOption!.compCode,
        activeIntlOption!.edition.edition,
      ),
    enabled:
      activeTab === 'international' &&
      Boolean(activeIntlOption) &&
      intlSubTab === 'programme',
  });

  // ===========================================================================
  // Helpers
  // ===========================================================================

  const getMatchCardColors = useCallback(
    (match: FootballMatch) => {
      const homeClub = clubsById.get(match.home_team.id);
      const awayClub = clubsById.get(match.away_team.id);
      const resolved = resolveMatchColors(
        {
          maillot: match.home_team.shirt_color,
          principale: homeClub?.couleurs?.principale,
          secondaire: homeClub?.couleurs?.secondaire,
        },
        {
          maillot: match.away_team.shirt_color,
          principale: awayClub?.couleurs?.principale,
          secondaire: awayClub?.couleurs?.secondaire,
        },
      );
      return {
        homeColor: resolved.dom.fond,
        awayColor: resolved.ext.fond,
      };
    },
    [clubsById],
  );

  const isRefreshing =
    (activeTab === 'europe' &&
      (soireesIndexQuery.isRefetching ||
        soireeQuery.isRefetching ||
        europeProgrammeQuery.isRefetching)) ||
    (activeTab === 'leagues' &&
      (leagueSeasonsQuery.isRefetching ||
        leagueDayIndexQuery.isRefetching ||
        leagueDayQuery.isRefetching ||
        leagueProgrammeQuery.isRefetching)) ||
    (activeTab === 'international' &&
      (internationalesIndexQuery.isRefetching ||
        intlEditionIndexQuery.isRefetching ||
        intlDayQuery.isRefetching ||
        intlClassementsQuery.isRefetching ||
        intlProgrammeQuery.isRefetching));

  const handleRefresh = useCallback(() => {
    if (activeTab === 'europe') {
      void soireesIndexQuery.refetch();
      void europeClubsIndexQuery.refetch();
      if (effectiveEuropeDate) void soireeQuery.refetch();
      if (europeSubTab === 'programme') void europeProgrammeQuery.refetch();
      return;
    }

    if (activeTab === 'leagues') {
      void leagueSeasonsQuery.refetch();
      if (activeLeagueSeason) void leagueDayIndexQuery.refetch();
      if (activeLeagueSeason && effectiveLeagueDate && leagueSubTab !== 'programme') {
        void leagueDayQuery.refetch();
      }
      if (activeLeagueSeason && leagueSubTab === 'programme') {
        void leagueProgrammeQuery.refetch();
      }
      return;
    }

    void internationalesIndexQuery.refetch();
    if (activeIntlOption) {
      void intlEditionIndexQuery.refetch();
      if (intlSubTab === 'matches' && effectiveIntlDate) void intlDayQuery.refetch();
      if (intlSubTab === 'groups') void intlClassementsQuery.refetch();
      if (intlSubTab === 'programme') void intlProgrammeQuery.refetch();
    }
  }, [
    activeIntlOption,
    activeLeagueSeason,
    activeTab,
    effectiveEuropeDate,
    effectiveIntlDate,
    effectiveLeagueDate,
    europeClubsIndexQuery,
    europeProgrammeQuery,
    europeSubTab,
    internationalesIndexQuery,
    intlClassementsQuery,
    intlDayQuery,
    intlEditionIndexQuery,
    intlProgrammeQuery,
    intlSubTab,
    leagueDayIndexQuery,
    leagueDayQuery,
    leagueProgrammeQuery,
    leagueSeasonsQuery,
    leagueSubTab,
    soireeQuery,
    soireesIndexQuery,
  ]);

  const navigateToClub = useCallback(
    (teamId: string) => {
      if (!teamId) return;
      router.push(`/football/club/${encodeURIComponent(teamId)}` as Href);
    },
    [router],
  );

  const navigateToSelection = useCallback(
    (countryCode: string) => {
      if (!countryCode) return;
      router.push(`/football/selection/${encodeURIComponent(countryCode)}` as Href);
    },
    [router],
  );

  // ===========================================================================
  // Derived Data for Rendering
  // ===========================================================================

  // Europe: active competitions for Soirées
  const activeEuropeComps = useMemo<EuropeCompKey[]>(() => {
    if (europeCompFilter === 'all') {
      return [...EUROPE_COMP_KEYS];
    }
    return [europeCompFilter];
  }, [europeCompFilter]);

  const europeFocusItems = useMemo(() => {
    const items: Array<{ comp: EuropeCompKey; focus: FrenchClubFocus }> = [];
    const competitions = soireeQuery.data?.competitions;
    if (!competitions) return items;

    for (const comp of activeEuropeComps) {
      const block = competitions[comp];
      for (const focus of block?.french_clubs_focus ?? []) {
        items.push({ comp, focus });
      }
    }
    return items;
  }, [activeEuropeComps, soireeQuery.data]);

  const europeMatches = useMemo(() => {
    const items: Array<{ comp: EuropeCompKey; match: FootballMatch }> = [];
    const competitions = soireeQuery.data?.competitions;
    if (!competitions) return items;

    for (const comp of activeEuropeComps) {
      const block = competitions[comp];
      for (const match of block?.matches ?? []) {
        items.push({ comp, match });
      }
    }
    return items;
  }, [activeEuropeComps, soireeQuery.data]);

  const europeStandingsBlock: CompetitionBlock | undefined =
    soireeQuery.data?.competitions?.[europeStandingsComp];

  // League: competition block
  const selectedLeagueMeta = useMemo(
    () =>
      getLeagueMeta(selectedLeague) ?? {
        code: selectedLeague,
        name: selectedLeague.toUpperCase(),
        shortName: selectedLeague.toUpperCase(),
        country: '',
        flag: '⚽',
        flagCode: '',
        tier: 'secondary' as const,
      },
    [selectedLeague],
  );

  const activeLeagueBlock = useMemo<CompetitionBlock | null>(() => {
    const comps = leagueDayQuery.data?.competitions;
    if (!comps) return null;
    if (comps[selectedLeague]) return comps[selectedLeague];
    const firstKey = Object.keys(comps)[0];
    return firstKey ? comps[firstKey] : null;
  }, [leagueDayQuery.data, selectedLeague]);

  // Internationales: matches block
  const activeIntlBlock = useMemo<CompetitionBlock | null>(() => {
    const comps = intlDayQuery.data?.competitions;
    if (!comps || !activeIntlOption) return null;
    if (comps[activeIntlOption.compCode]) return comps[activeIntlOption.compCode];
    const firstKey = Object.keys(comps)[0];
    return firstKey ? comps[firstKey] : null;
  }, [activeIntlOption, intlDayQuery.data]);

  // ===========================================================================
  // Render Tab Contents
  // ===========================================================================

  const renderSubTabBar = <T extends string>(
    tabs: ReadonlyArray<{ key: T; label: string }>,
    current: T,
    onChange: (next: T) => void,
  ) => (
    <View className="flex-row bg-slate-900/90 border border-slate-800 rounded-xl p-1 mb-4">
      {tabs.map((tab) => {
        const active = tab.key === current;
        return (
          <Pressable
            key={tab.key}
            onPress={() => onChange(tab.key)}
            style={({ pressed }) => (pressed ? { opacity: 0.85 } : undefined)}
            className={`flex-1 py-2 rounded-lg items-center justify-center ${
              active ? 'bg-emerald-500/20 border border-emerald-500/40' : 'border border-transparent'
            }`}
          >
            <Text
              className={`text-xs font-semibold ${
                active ? 'text-emerald-300' : 'text-slate-400'
              }`}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  const renderLoadingCard = (message: string) => (
    <Card className="items-center py-8">
      <ActivityIndicator size="small" color={ACCENT} />
      <Text className="text-xs text-slate-400 mt-3">{message}</Text>
    </Card>
  );

  const renderEuropeTab = () => {
    const isIndexLoading = soireesIndexQuery.isLoading && !soireesIndexQuery.data;
    const isSoireeLoading = soireeQuery.isLoading && !soireeQuery.data;

    return (
      <View>
        {renderSubTabBar<EuropeSubTab>(
          [
            { key: 'soirees', label: 'Soirées' },
            { key: 'standings', label: 'Classements' },
            { key: 'programme', label: 'Programme' },
          ],
          europeSubTab,
          setEuropeSubTab,
        )}

        {europeSubTab === 'soirees' && (
          <View>
            {/* Date chips */}
            {visibleSoirees.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingBottom: 12 }}
              >
                {visibleSoirees.map((entry) => {
                  const active = entry.date === effectiveEuropeDate;
                  return (
                    <Pressable
                      key={entry.date}
                      onPress={() => setSelectedEuropeDate(entry.date)}
                      style={({ pressed }) => (pressed ? { opacity: 0.8 } : undefined)}
                      className={`px-3 py-2 rounded-xl border ${
                        active
                          ? 'bg-emerald-500/15 border-emerald-500/50'
                          : 'bg-slate-900 border-slate-800'
                      }`}
                    >
                      <Text
                        className={`text-xs font-bold ${
                          active ? 'text-emerald-300' : 'text-slate-200'
                        }`}
                      >
                        {formatShortDate(entry.date)}
                      </Text>
                      <Text className="text-[10px] text-slate-400 mt-0.5">
                        {entry.matchs} {entry.matchs > 1 ? 'matchs' : 'match'}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            {/* Competition filter chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingBottom: 16 }}
            >
              {(
                [
                  { key: 'all', label: 'Toutes' },
                  { key: 'ucl', label: 'LDC' },
                  { key: 'uel', label: 'UEL' },
                  { key: 'uecl', label: 'UECL' },
                ] as const
              ).map((item) => {
                const active = europeCompFilter === item.key;
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => setEuropeCompFilter(item.key)}
                    style={({ pressed }) => (pressed ? { opacity: 0.8 } : undefined)}
                    className={`px-3.5 py-1.5 rounded-full border ${
                      active
                        ? 'bg-emerald-500 border-emerald-400'
                        : 'bg-slate-900 border-slate-800'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        active ? 'text-slate-950' : 'text-slate-300'
                      }`}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {isIndexLoading || isSoireeLoading ? (
              renderLoadingCard('Chargement de la soirée européenne...')
            ) : !soireeQuery.data ? (
              <EmptyState
                title="Soirée indisponible"
                description="Impossible de charger les matchs européens pour cette date."
              />
            ) : (
              <View className="gap-5">
                {/* French Clubs Focus */}
                {europeFocusItems.length > 0 && (
                  <View className="gap-2.5">
                    <View className="flex-row items-center justify-between">
                      <View className="flex-row items-center gap-1.5">
                        <Sparkles size={15} color="#60A5FA" />
                        <Text className="text-sm font-bold text-slate-100">
                          Focus clubs français
                        </Text>
                      </View>
                      <Text className="text-xs text-slate-400">
                        {europeFocusItems.length}
                      </Text>
                    </View>

                    <View className="gap-2.5">
                      {europeFocusItems.map(({ comp, focus }) => (
                        <FrenchClubFocusCard
                          key={`${comp}-${focus.match_id}-${focus.club_id}`}
                          focus={focus}
                          comp={comp}
                          spoilerHidden={spoilerHidden}
                          onPress={() =>
                            router.push(
                              buildMatchDeepLink({
                                matchId: focus.match_id,
                                source: 'europe',
                                date: effectiveEuropeDate ?? undefined,
                                comp,
                              }) as Href,
                            )
                          }
                        />
                      ))}
                    </View>
                  </View>
                )}

                {/* Matches list */}
                <View className="gap-2.5">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-sm font-bold text-slate-100">Matchs</Text>
                    <Text className="text-xs text-slate-400">
                      {europeMatches.length}{' '}
                      {europeMatches.length > 1 ? 'rencontres' : 'rencontre'}
                    </Text>
                  </View>

                  {europeMatches.length === 0 ? (
                    <EmptyState
                      title="Aucun match pour ce filtre"
                      description="Sélectionnez une autre compétition ou une autre date de soirée."
                    />
                  ) : (
                    <View className="gap-2.5">
                      {europeMatches.map(({ comp, match }) => {
                        const colors = getMatchCardColors(match);
                        return (
                          <MatchCard
                            key={`${comp}-${match.match_id}`}
                            match={match}
                            competitionLabel={EUROPE_COMP_LABELS[comp].short}
                            homeColor={colors.homeColor}
                            awayColor={colors.awayColor}
                            spoilerHidden={spoilerHidden}
                            onPress={() =>
                              router.push(
                                buildMatchDeepLink({
                                  matchId: match.match_id,
                                  source: 'europe',
                                  date: effectiveEuropeDate ?? undefined,
                                  comp,
                                }) as Href,
                              )
                            }
                          />
                        );
                      })}
                    </View>
                  )}
                </View>
              </View>
            )}
          </View>
        )}

        {europeSubTab === 'standings' && (
          <View className="gap-4">
            <View className="flex-row gap-2">
              {EUROPE_COMP_KEYS.map((comp) => {
                const active = europeStandingsComp === comp;
                return (
                  <Pressable
                    key={comp}
                    onPress={() => setEuropeStandingsComp(comp)}
                    style={({ pressed }) => (pressed ? { opacity: 0.8 } : undefined)}
                    className={`flex-1 py-2 rounded-xl border items-center ${
                      active
                        ? 'bg-emerald-500/15 border-emerald-500/50'
                        : 'bg-slate-900 border-slate-800'
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold ${
                        active ? 'text-emerald-300' : 'text-slate-300'
                      }`}
                    >
                      {EUROPE_COMP_LABELS[comp].short}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {isIndexLoading || isSoireeLoading ? (
              renderLoadingCard('Chargement du classement...')
            ) : !europeStandingsBlock?.standings || europeStandingsBlock.standings.length === 0 ? (
              <EmptyState
                title="Classement indisponible"
                description={`Aucun classement trouvé pour ${EUROPE_COMP_LABELS[europeStandingsComp].full}.`}
              />
            ) : (
              <StandingsTable
                rows={europeStandingsBlock.standings}
                title={EUROPE_COMP_LABELS[europeStandingsComp].full}
                subtitle={
                  effectiveEuropeDate
                    ? `Au ${formatShortDate(effectiveEuropeDate)}`
                    : undefined
                }
                favoriteTeamIds={favoriteTeamIds}
                onSelectTeam={(row: StandingRow) => navigateToClub(row.team_id)}
              />
            )}
          </View>
        )}

        {europeSubTab === 'programme' && (
          <View className="gap-4">
            {europeProgrammeQuery.isLoading && !europeProgrammeQuery.data ? (
              renderLoadingCard('Chargement du programme européen...')
            ) : !europeProgrammeQuery.data ? (
              <EmptyState
                title="Programme indisponible"
                description="Aucun match européen à venir n'a pu être chargé."
              />
            ) : (
              (() => {
                const groups = EUROPE_COMP_KEYS.map((comp) => ({
                  comp,
                  matches: europeProgrammeQuery.data?.competitions?.[comp] ?? [],
                })).filter((group) => group.matches.length > 0);

                if (groups.length === 0) {
                  return (
                    <EmptyState
                      title="Aucun match à venir"
                      description="Le calendrier européen à venir est actuellement vide."
                    />
                  );
                }

                return (
                  <View className="gap-5">
                    {groups.map((group) => (
                      <View key={group.comp} className="gap-2.5">
                        <View className="flex-row items-center justify-between">
                          <Text className="text-sm font-bold text-slate-100">
                            {EUROPE_COMP_LABELS[group.comp].full}
                          </Text>
                          <Badge
                            variant="neutral"
                            color={ACCENT}
                            label={EUROPE_COMP_LABELS[group.comp].short}
                          />
                        </View>
                        <View className="gap-2.5">
                          {group.matches.map((item) => (
                            <UpcomingMatchCard
                              key={`${group.comp}-${item.id}`}
                              item={item}
                              competitionLabel={EUROPE_COMP_LABELS[group.comp].short}
                            />
                          ))}
                        </View>
                      </View>
                    ))}
                  </View>
                );
              })()
            )}
          </View>
        )}
      </View>
    );
  };

  const renderLeaguesTab = () => {
    const isSeasonsLoading = leagueSeasonsQuery.isLoading && !leagueSeasonsQuery.data;
    const isIndexLoading = leagueDayIndexQuery.isLoading && !leagueDayIndexQuery.data;
    const isDayLoading = leagueDayQuery.isLoading && !leagueDayQuery.data;

    return (
      <View>
        {/* Horizontal league selector */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingBottom: 12 }}
        >
          {LEAGUE_OPTIONS.map((league) => {
            const active = league.code === selectedLeague;
            return (
              <Pressable
                key={league.code}
                onPress={() => {
                  setSelectedLeague(league.code);
                  setSelectedLeagueDate(null);
                }}
                style={({ pressed }) => (pressed ? { opacity: 0.8 } : undefined)}
                className={`flex-row items-center px-3 py-2 rounded-full border ${
                  active
                    ? 'bg-emerald-500/15 border-emerald-500/50'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                <Text className="text-sm mr-1.5">{league.flag}</Text>
                <Text
                  className={`text-xs font-semibold ${
                    active ? 'text-emerald-300' : 'text-slate-200'
                  }`}
                >
                  {league.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* League header + compact FollowEntityButton */}
        <View className="flex-row items-center justify-between gap-2 mb-4 bg-slate-900/70 border border-slate-800/80 rounded-2xl px-3.5 py-2.5">
          <View className="flex-1 min-w-0">
            <Text numberOfLines={1} className="text-sm font-bold text-slate-50">
              {selectedLeagueMeta.flag} {selectedLeagueMeta.name}
            </Text>
            <Text numberOfLines={1} className="text-[11px] text-slate-400 mt-0.5">
              {activeLeagueSeason ? `Saison ${activeLeagueSeason}` : selectedLeagueMeta.country}
            </Text>
          </View>

          <FollowEntityButton
            entityType="league"
            entityId={selectedLeague}
            entityName={selectedLeagueMeta.name}
            ruleField="competition"
            ruleValue={selectedLeague}
            compact
          />
        </View>

        {renderSubTabBar<LeagueSubTab>(
          [
            { key: 'matches', label: 'Matchs' },
            { key: 'standings', label: 'Classement' },
            { key: 'programme', label: 'Programme' },
          ],
          leagueSubTab,
          setLeagueSubTab,
        )}

        {leagueSubTab === 'matches' && (
          <View>
            {visibleLeagueDays.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingBottom: 14 }}
              >
                {visibleLeagueDays.map((entry) => {
                  const active = entry.date === effectiveLeagueDate;
                  const journeeLabel =
                    entry.journees && entry.journees.length > 0
                      ? `J${entry.journees[0]}`
                      : null;
                  return (
                    <Pressable
                      key={entry.date}
                      onPress={() => setSelectedLeagueDate(entry.date)}
                      style={({ pressed }) => (pressed ? { opacity: 0.8 } : undefined)}
                      className={`px-3 py-2 rounded-xl border ${
                        active
                          ? 'bg-emerald-500/15 border-emerald-500/50'
                          : 'bg-slate-900 border-slate-800'
                      }`}
                    >
                      <View className="flex-row items-center gap-1.5">
                        <Text
                          className={`text-xs font-bold ${
                            active ? 'text-emerald-300' : 'text-slate-200'
                          }`}
                        >
                          {formatShortDate(entry.date)}
                        </Text>
                        {journeeLabel && (
                          <Text className="text-[10px] font-semibold text-emerald-400/90">
                            {journeeLabel}
                          </Text>
                        )}
                      </View>
                      <Text className="text-[10px] text-slate-400 mt-0.5">
                        {entry.matchs} {entry.matchs > 1 ? 'matchs' : 'match'}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            {isSeasonsLoading || isIndexLoading || isDayLoading ? (
              renderLoadingCard(`Chargement de ${selectedLeagueMeta.name}...`)
            ) : !activeLeagueBlock || activeLeagueBlock.matches.length === 0 ? (
              <EmptyState
                title="Aucun match trouvé"
                description={`Aucune rencontre disponible pour ${selectedLeagueMeta.name} sur cette journée.`}
              />
            ) : (
              <View className="gap-2.5">
                {activeLeagueBlock.matches.map((match) => {
                  const colors = getMatchCardColors(match);
                  return (
                    <MatchCard
                      key={match.match_id}
                      match={match}
                      competitionLabel={selectedLeagueMeta.shortName}
                      homeColor={colors.homeColor}
                      awayColor={colors.awayColor}
                      spoilerHidden={spoilerHidden}
                      onPress={() =>
                        router.push(
                          buildMatchDeepLink({
                            matchId: match.match_id,
                            source: 'league',
                            league: selectedLeague,
                            season: activeLeagueSeason ?? undefined,
                            date: effectiveLeagueDate ?? undefined,
                          }) as Href,
                        )
                      }
                    />
                  );
                })}
              </View>
            )}
          </View>
        )}

        {leagueSubTab === 'standings' && (
          <View>
            {isSeasonsLoading || isIndexLoading || isDayLoading ? (
              renderLoadingCard('Chargement du classement...')
            ) : !activeLeagueBlock?.standings || activeLeagueBlock.standings.length === 0 ? (
              <EmptyState
                title="Classement indisponible"
                description={`Le classement de ${selectedLeagueMeta.name} n'est pas disponible pour le moment.`}
              />
            ) : (
              <StandingsTable
                rows={activeLeagueBlock.standings}
                title={selectedLeagueMeta.name}
                subtitle={
                  activeLeagueBlock.matchday_label ||
                  (effectiveLeagueDate ? `Au ${formatShortDate(effectiveLeagueDate)}` : undefined)
                }
                favoriteTeamIds={favoriteTeamIds}
                onSelectTeam={(row: StandingRow) => navigateToClub(row.team_id)}
              />
            )}
          </View>
        )}

        {leagueSubTab === 'programme' && (
          <View>
            {isSeasonsLoading ||
            (leagueProgrammeQuery.isLoading && !leagueProgrammeQuery.data) ? (
              renderLoadingCard('Chargement du programme...')
            ) : !leagueProgrammeQuery.data || leagueProgrammeQuery.data.matchs.length === 0 ? (
              <EmptyState
                title="Aucun match à venir"
                description={`Aucun match programmé prochainement en ${selectedLeagueMeta.name}.`}
              />
            ) : (
              <View className="gap-2.5">
                {leagueProgrammeQuery.data.matchs.map((item) => (
                  <UpcomingMatchCard
                    key={item.id}
                    item={item}
                    competitionLabel={selectedLeagueMeta.shortName}
                  />
                ))}
              </View>
            )}
          </View>
        )}
      </View>
    );
  };

  const renderInternationalTab = () => {
    const isIndexLoading =
      internationalesIndexQuery.isLoading && !internationalesIndexQuery.data;

    if (isIndexLoading) {
      return renderLoadingCard('Chargement des compétitions internationales...');
    }

    if (!activeIntlOption) {
      return (
        <EmptyState
          title="Compétitions indisponibles"
          description="Impossible de charger l'index des compétitions internationales."
        />
      );
    }

    const isSelectionsComp = activeIntlOption.comp.famille === 'selections';

    return (
      <View>
        {/* Competition + Edition selector chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingBottom: 12 }}
        >
          {intlOptions.map((option) => {
            const active = option.key === activeIntlOption.key;
            return (
              <Pressable
                key={option.key}
                onPress={() => {
                  setSelectedIntlComp(option.compCode);
                  setSelectedIntlEdition(option.edition.edition);
                  setSelectedIntlDate(null);
                }}
                style={({ pressed }) => (pressed ? { opacity: 0.8 } : undefined)}
                className={`px-3 py-2 rounded-full border ${
                  active
                    ? 'bg-emerald-500/15 border-emerald-500/50'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    active ? 'text-emerald-300' : 'text-slate-200'
                  }`}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Active International Competition Header + FollowEntityButton */}
        <View className="flex-row items-center justify-between gap-2 mb-4 bg-slate-900/70 border border-slate-800/80 rounded-2xl px-3.5 py-2.5">
          <View className="flex-1 min-w-0">
            <Text numberOfLines={1} className="text-sm font-bold text-slate-50">
              {activeIntlOption.comp.nom}
            </Text>
            <Text numberOfLines={1} className="text-[11px] text-slate-400 mt-0.5">
              {activeIntlOption.edition.libelle || `Édition ${activeIntlOption.edition.edition}`}
            </Text>
          </View>

          <FollowEntityButton
            entityType="competition"
            entityId={activeIntlOption.compCode}
            entityName={activeIntlOption.comp.nom}
            ruleField="competition"
            ruleValue={activeIntlOption.compCode}
            compact
          />
        </View>

        {renderSubTabBar<IntlSubTab>(
          [
            { key: 'matches', label: 'Matchs' },
            { key: 'groups', label: 'Groupes' },
            { key: 'programme', label: 'Programme' },
          ],
          intlSubTab,
          setIntlSubTab,
        )}

        {intlSubTab === 'matches' && (
          <View>
            {visibleIntlDays.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingBottom: 14 }}
              >
                {visibleIntlDays.map((entry) => {
                  const active = entry.date === effectiveIntlDate;
                  const roundTag = entry.tours?.[0] || entry.phases?.[0] || null;
                  return (
                    <Pressable
                      key={entry.date}
                      onPress={() => setSelectedIntlDate(entry.date)}
                      style={({ pressed }) => (pressed ? { opacity: 0.8 } : undefined)}
                      className={`px-3 py-2 rounded-xl border ${
                        active
                          ? 'bg-emerald-500/15 border-emerald-500/50'
                          : 'bg-slate-900 border-slate-800'
                      }`}
                    >
                      <Text
                        className={`text-xs font-bold ${
                          active ? 'text-emerald-300' : 'text-slate-200'
                        }`}
                      >
                        {formatShortDate(entry.date)}
                      </Text>
                      <Text numberOfLines={1} className="text-[10px] text-slate-400 mt-0.5 max-w-[110px]">
                        {roundTag ? `${roundTag} · ${entry.matchs} m.` : `${entry.matchs} matchs`}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            {(intlEditionIndexQuery.isLoading && !intlEditionIndexQuery.data) ||
            (intlDayQuery.isLoading && !intlDayQuery.data) ? (
              renderLoadingCard(`Chargement de ${activeIntlOption.label}...`)
            ) : !activeIntlBlock || activeIntlBlock.matches.length === 0 ? (
              <EmptyState
                title="Aucun match joué"
                description={`Aucune rencontre enregistrée pour ${activeIntlOption.label}. Consultez l'onglet Programme pour les matchs à venir.`}
              />
            ) : (
              <View className="gap-2.5">
                {activeIntlBlock.matches.map((match) => {
                  const colors = getMatchCardColors(match);
                  return (
                    <MatchCard
                      key={match.match_id}
                      match={match}
                      competitionLabel={activeIntlOption.comp.court || activeIntlOption.comp.nom}
                      homeColor={colors.homeColor}
                      awayColor={colors.awayColor}
                      spoilerHidden={spoilerHidden}
                      onPress={() =>
                        router.push(
                          buildMatchDeepLink({
                            matchId: match.match_id,
                            source: 'international',
                            comp: activeIntlOption.compCode,
                            edition: activeIntlOption.edition.edition,
                            date: effectiveIntlDate ?? undefined,
                          }) as Href,
                        )
                      }
                    />
                  );
                })}
              </View>
            )}
          </View>
        )}

        {intlSubTab === 'groups' && (
          <View>
            {intlClassementsQuery.isLoading && !intlClassementsQuery.data ? (
              renderLoadingCard('Chargement des groupes...')
            ) : !intlClassementsQuery.data?.groupes ||
              intlClassementsQuery.data.groupes.length === 0 ? (
              <EmptyState
                title="Pas de phase de groupes"
                description={`${activeIntlOption.label} ne dispose pas de classements de groupes (compétition à élimination directe ou non débutée).`}
              />
            ) : (
              <View className="gap-4">
                {intlClassementsQuery.data.groupes.map((group) => (
                  <StandingsTable
                    key={group.id}
                    rows={group.lignes}
                    title={group.nom}
                    subtitle={group.phase || undefined}
                    favoriteTeamIds={favoriteTeamIds}
                    onSelectTeam={(row: StandingRow) => {
                      if (isSelectionsComp) {
                        navigateToSelection(row.country || row.team_id);
                      } else {
                        navigateToClub(row.team_id);
                      }
                    }}
                  />
                ))}
              </View>
            )}
          </View>
        )}

        {intlSubTab === 'programme' && (
          <View>
            {intlProgrammeQuery.isLoading && !intlProgrammeQuery.data ? (
              renderLoadingCard('Chargement du programme...')
            ) : !intlProgrammeQuery.data || intlProgrammeQuery.data.matchs.length === 0 ? (
              <EmptyState
                title="Aucun match à venir"
                description={`Le programme à venir pour ${activeIntlOption.label} est vide.`}
              />
            ) : (
              <View className="gap-2.5">
                {intlProgrammeQuery.data.matchs.map((item) => (
                  <UpcomingMatchCard
                    key={item.id}
                    item={item}
                    competitionLabel={activeIntlOption.comp.court || activeIntlOption.comp.nom}
                  />
                ))}
              </View>
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-950" edges={['top', 'left', 'right']}>
      {/* Top Navigation Bar */}
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-slate-800">
        <View className="flex-row items-center flex-1 mr-2">
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Retour"
            style={({ pressed }) => (pressed ? { opacity: 0.8 } : undefined)}
            className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 items-center justify-center mr-3"
          >
            <ArrowLeft size={20} color="#F8FAFC" />
          </Pressable>

          <View
            style={{ backgroundColor: `${ACCENT}20` }}
            className="w-10 h-10 rounded-xl items-center justify-center mr-3"
          >
            <PortalIcon icon="football" color={ACCENT} size={22} />
          </View>

          <Text className="text-lg font-bold text-slate-50" numberOfLines={1}>
            Football
          </Text>
        </View>

        {spoilerHidden && (
          <View className="flex-row items-center px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/35">
            <EyeOff size={12} color="#FBBF24" style={{ marginRight: 5 }} />
            <Text className="text-[11px] font-semibold text-amber-300">Anti-spoiler</Text>
          </View>
        )}
      </View>

      {/* Main Segmented Tabs */}
      <View className="px-4 pt-3 pb-2 border-b border-slate-800/70 bg-slate-950">
        <View className="flex-row bg-slate-900 border border-slate-800 rounded-2xl p-1">
          {(
            [
              { key: 'europe', label: "Coupes d'Europe" },
              { key: 'leagues', label: 'Championnats' },
              { key: 'international', label: 'Internationales' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                style={({ pressed }) => (pressed ? { opacity: 0.85 } : undefined)}
                className={`flex-1 py-2.5 rounded-xl items-center justify-center ${
                  active ? 'bg-emerald-500' : ''
                }`}
              >
                <Text
                  numberOfLines={1}
                  className={`text-xs font-bold ${
                    active ? 'text-slate-950' : 'text-slate-300'
                  }`}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Scrollable Content */}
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
        {activeTab === 'europe' && renderEuropeTab()}
        {activeTab === 'leagues' && renderLeaguesTab()}
        {activeTab === 'international' && renderInternationalTab()}
      </ScrollView>
    </SafeAreaView>
  );
}
