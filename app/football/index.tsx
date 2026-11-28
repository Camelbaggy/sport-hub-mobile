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
import { Calendar, MapPin } from 'lucide-react-native';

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
import {
  Badge,
  Card,
  COLORS,
  EmptyState,
  FilterChips,
  RADIUS,
  ScorePill,
  ScreenHeader,
  SectionHeader,
  SpoilerText,
  TabsBar,
  TABULAR_NUMS,
} from '@/ui';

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

const COMPETITION_ACCENTS: Record<string, string> = {
  ucl: '#38BDF8',
  uel: '#FB923C',
  uecl: '#34D399',
  fl1: '#FACC15',
  l1: '#FACC15',
  'fra.1': '#FACC15',
  epl: '#C084FC',
  pl: '#C084FC',
  'eng.1': '#C084FC',
  laliga: '#F87171',
  liga: '#F87171',
  'esp.1': '#F87171',
  seriea: '#22D3EE',
  'ita.1': '#22D3EE',
  bundesliga: '#A3E635',
  'ger.1': '#A3E635',
  cdm: '#F472B6',
  euro: '#818CF8',
  ldn: '#2DD4BF',
};

function getCompetitionAccent(code?: string): string {
  if (!code) return COLORS.primary;
  const norm = code.toLowerCase().trim();
  if (COMPETITION_ACCENTS[norm]) return COMPETITION_ACCENTS[norm];
  if (norm.includes('ucl') || norm.includes('ldc')) return '#38BDF8';
  if (norm.includes('uecl')) return '#34D399';
  if (norm.includes('uel')) return '#FB923C';
  if (norm.includes('cdm') || norm.includes('world')) return '#F472B6';
  if (norm.includes('euro')) return '#818CF8';
  if (norm.includes('ldn') || norm.includes('nations')) return '#2DD4BF';
  return COLORS.primary;
}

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

function formatKickoff(
  debut?: string,
  fallbackDate?: string,
): { dateLabel: string; timeLabel: string } {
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

function getZonePillInfo(
  zone: string | null | undefined,
): { label: string; bg: string; border: string; text: string } | null {
  if (!zone) return null;
  const norm = zone.toLowerCase().trim();
  if (norm === 'top8' || norm.includes('ucl')) {
    return {
      label: 'Top 8',
      bg: COLORS.winSoft,
      border: 'rgba(16, 185, 129, 0.38)',
      text: COLORS.winText,
    };
  }
  if (norm === 'playoff' || norm.includes('barrage') || norm.includes('uel')) {
    return {
      label: 'Barrages',
      bg: COLORS.warnSoft,
      border: 'rgba(245, 158, 11, 0.38)',
      text: COLORS.warnText,
    };
  }
  if (norm === 'elim' || norm.includes('rel')) {
    return {
      label: 'Éliminé',
      bg: COLORS.lossSoft,
      border: 'rgba(239, 68, 68, 0.38)',
      text: COLORS.lossText,
    };
  }
  return {
    label: zone,
    bg: COLORS.surfaceElevated,
    border: COLORS.border,
    text: COLORS.textSecondary,
  };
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
  accentColor?: string;
}

function UpcomingMatchCard({
  item,
  competitionLabel,
  accentColor = COLORS.primary,
}: UpcomingMatchCardProps) {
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
  const isFrench = Boolean(item.home_team?.is_french || item.away_team?.is_french);

  const venueParts = [item.stade?.trim(), item.ville?.trim()].filter(Boolean);
  const venueLabel = venueParts.join(' · ');

  return (
    <Card
      compact
      accentColor={isFrench ? COLORS.french : accentColor}
      highlightFrench={isFrench}
      style={{
        borderRadius: RADIUS.tile,
        paddingVertical: 10,
        paddingHorizontal: 12,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          marginBottom: 8,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, flexWrap: 'wrap', gap: 5 }}>
          {Boolean(competitionLabel) && (
            <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '700', color: accentColor }}>
              {competitionLabel}
            </Text>
          )}
          {Boolean(competitionLabel) && Boolean(roundLabel) && (
            <Text style={{ fontSize: 11, color: COLORS.placeholder }}>•</Text>
          )}
          {Boolean(roundLabel) && (
            <Text
              numberOfLines={1}
              style={{ fontSize: 11, fontWeight: '500', color: COLORS.textMuted, flexShrink: 1 }}
            >
              {roundLabel}
            </Text>
          )}
        </View>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: COLORS.primarySoft,
            borderWidth: 1,
            borderColor: 'rgba(56, 189, 248, 0.32)',
            borderRadius: RADIUS.pill,
            paddingHorizontal: 8,
            paddingVertical: 3,
          }}
        >
          <Calendar size={11} color={COLORS.primary} style={{ marginRight: 5 }} />
          <Text style={[TABULAR_NUMS, { fontSize: 11, fontWeight: '700', color: COLORS.primary }]}>
            {timeLabel ? `${dateLabel} · ${timeLabel}` : dateLabel}
          </Text>
        </View>
      </View>

      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TeamBadge
            name={homeName}
            shortName={homeShort}
            logo={item.home_team?.logo}
            color={item.home_team?.shirt_color || COLORS.surfaceElevated}
            size={22}
            isFrench={item.home_team?.is_french}
          />
          <Text
            numberOfLines={1}
            style={{
              marginLeft: 8,
              fontSize: 14,
              flex: 1,
              fontWeight: item.home_team ? '700' : '400',
              fontStyle: item.home_team ? 'normal' : 'italic',
              color: item.home_team ? COLORS.text : COLORS.textMuted,
            }}
          >
            {homeName}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TeamBadge
            name={awayName}
            shortName={awayShort}
            logo={item.away_team?.logo}
            color={item.away_team?.shirt_color || COLORS.surfaceElevated}
            size={22}
            isFrench={item.away_team?.is_french}
          />
          <Text
            numberOfLines={1}
            style={{
              marginLeft: 8,
              fontSize: 14,
              flex: 1,
              fontWeight: item.away_team ? '700' : '400',
              fontStyle: item.away_team ? 'normal' : 'italic',
              color: item.away_team ? COLORS.text : COLORS.textMuted,
            }}
          >
            {awayName}
          </Text>
        </View>
      </View>

      {Boolean(venueLabel) && (
        <View
          style={{
            marginTop: 8,
            paddingTop: 7,
            borderTopWidth: 1,
            borderTopColor: COLORS.borderSubtle,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <MapPin size={12} color={COLORS.placeholder} style={{ marginRight: 5 }} />
          <Text numberOfLines={1} style={{ fontSize: 11, color: COLORS.textMuted, flex: 1 }}>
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
  const zoneInfo = getZonePillInfo(focus.club_zone);
  const compColor = getCompetitionAccent(comp);
  const scoreDisplay =
    focus.home_team.score !== null && focus.away_team.score !== null
      ? `${focus.home_team.score} - ${focus.away_team.score}`
      : focus.status || 'À venir';

  return (
    <Card
      highlightFrench
      accentColor={COLORS.french}
      compact
      onPress={onPress}
      style={{
        borderRadius: RADIUS.tile,
        paddingVertical: 10,
        paddingHorizontal: 12,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          marginBottom: 8,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 7, minWidth: 0 }}>
          <Badge label={EUROPE_COMP_LABELS[comp].short} color={compColor} />
          <Text
            numberOfLines={1}
            style={{ fontSize: 14, fontWeight: '700', color: COLORS.text, flexShrink: 1 }}
          >
            {focus.club_name}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          {focus.club_rank !== null && (
            <View
              style={{
                paddingHorizontal: 7,
                paddingVertical: 2,
                borderRadius: RADIUS.pill,
                backgroundColor: COLORS.surfaceElevated,
                borderWidth: 1,
                borderColor: COLORS.border,
              }}
            >
              <Text
                style={[
                  TABULAR_NUMS,
                  { fontSize: 10.5, fontWeight: '800', color: COLORS.textSecondary },
                ]}
              >
                #{focus.club_rank}
              </Text>
            </View>
          )}
          {zoneInfo && (
            <View
              style={{
                paddingHorizontal: 7,
                paddingVertical: 2,
                borderRadius: RADIUS.pill,
                backgroundColor: zoneInfo.bg,
                borderWidth: 1,
                borderColor: zoneInfo.border,
              }}
            >
              <Text style={{ fontSize: 10.5, fontWeight: '700', color: zoneInfo.text }}>
                {zoneInfo.label}
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Inset Match Score Line */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: COLORS.surfaceInset,
          borderWidth: 1,
          borderColor: COLORS.border,
          borderRadius: RADIUS.md,
          paddingHorizontal: 10,
          paddingVertical: 7,
          marginBottom: focus.ai_summary?.trim() ? 8 : 0,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0 }}>
          <TeamBadge
            name={focus.home_team.name}
            shortName={focus.home_team.short}
            logo={focus.home_team.logo}
            color={focus.home_team.shirt_color}
            size={20}
            isFrench={focus.home_team.is_french}
          />
          <Text
            numberOfLines={1}
            style={{
              marginLeft: 7,
              fontSize: 12.5,
              fontWeight: '700',
              color: COLORS.text,
              flexShrink: 1,
            }}
          >
            {focus.home_team.short || focus.home_team.name}
          </Text>
        </View>

        <View style={{ paddingHorizontal: 8 }}>
          <ScorePill value={scoreDisplay} spoilerHidden={spoilerHidden} minWidth={50} />
        </View>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'flex-end',
            flex: 1,
            minWidth: 0,
          }}
        >
          <Text
            numberOfLines={1}
            style={{
              marginRight: 7,
              fontSize: 12.5,
              fontWeight: '700',
              color: COLORS.text,
              flexShrink: 1,
              textAlign: 'right',
            }}
          >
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
        <View
          style={{
            backgroundColor: 'rgba(56, 189, 248, 0.08)',
            borderWidth: 1,
            borderColor: 'rgba(56, 189, 248, 0.22)',
            borderRadius: RADIUS.sm,
            paddingHorizontal: 10,
            paddingVertical: 7,
          }}
        >
          <SpoilerText
            value={focus.ai_summary.trim()}
            hidden={spoilerHidden}
            placeholder="Résumé masqué — toucher pour révéler"
            style={{ fontSize: 12, lineHeight: 17, color: '#DBEAFE' }}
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
    const rawComp =
      typeof params.competition === 'string' ? params.competition.trim().toLowerCase() : '';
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

  const activeLeagueAccent = getCompetitionAccent(selectedLeague);

  const activeLeagueBlock = useMemo<CompetitionBlock | null>(() => {
    const comps = leagueDayQuery.data?.competitions;
    if (!comps) return null;
    if (comps[selectedLeague]) return comps[selectedLeague];
    const firstKey = Object.keys(comps)[0];
    return firstKey ? comps[firstKey] : null;
  }, [leagueDayQuery.data, selectedLeague]);

  const activeIntlBlock = useMemo<CompetitionBlock | null>(() => {
    const comps = intlDayQuery.data?.competitions;
    if (!comps || !activeIntlOption) return null;
    if (comps[activeIntlOption.compCode]) return comps[activeIntlOption.compCode];
    const firstKey = Object.keys(comps)[0];
    return firstKey ? comps[firstKey] : null;
  }, [activeIntlOption, intlDayQuery.data]);

  // ===========================================================================
  // Render Helpers
  // ===========================================================================

  const renderLoadingCard = (message: string) => (
    <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
      <ActivityIndicator size="small" color={COLORS.primary} />
      <Text style={{ fontSize: 12, color: COLORS.textMuted, marginTop: 10 }}>{message}</Text>
    </Card>
  );

  const renderDateChip = ({
    keyVal,
    label,
    sublabel,
    tag,
    active,
    accent = COLORS.primary,
    onPress,
  }: {
    keyVal: string;
    label: string;
    sublabel: string;
    tag?: string | null;
    active: boolean;
    accent?: string;
    onPress: () => void;
  }) => (
    <Pressable
      key={keyVal}
      onPress={onPress}
      style={({ pressed }) => ({
        paddingHorizontal: 11,
        paddingVertical: 7,
        borderRadius: RADIUS.md,
        borderWidth: 1,
        backgroundColor: active
          ? `${accent}20`
          : pressed
            ? COLORS.surfaceHover
            : COLORS.surface,
        borderColor: active ? `${accent}80` : COLORS.border,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <Text
          style={[
            TABULAR_NUMS,
            {
              fontSize: 12,
              fontWeight: '700',
              color: active ? accent : COLORS.text,
            },
          ]}
        >
          {label}
        </Text>
        {tag ? (
          <Text style={[TABULAR_NUMS, { fontSize: 10, fontWeight: '700', color: accent }]}>
            {tag}
          </Text>
        ) : null}
      </View>
      <Text
        numberOfLines={1}
        style={[
          TABULAR_NUMS,
          {
            fontSize: 10,
            color: COLORS.textMuted,
            marginTop: 2,
            maxWidth: 110,
          },
        ]}
      >
        {sublabel}
      </Text>
    </Pressable>
  );

  // ===========================================================================
  // Tab Renderers
  // ===========================================================================

  const renderEuropeTab = () => {
    const isIndexLoading = soireesIndexQuery.isLoading && !soireesIndexQuery.data;
    const isSoireeLoading = soireeQuery.isLoading && !soireeQuery.data;

    return (
      <View style={{ gap: 12 }}>
        {/* Sub-view filter chips */}
        <FilterChips<EuropeSubTab>
          options={[
            { key: 'soirees', label: 'Soirées' },
            { key: 'standings', label: 'Classements' },
            { key: 'programme', label: 'Programme' },
          ]}
          activeKey={europeSubTab}
          onChange={setEuropeSubTab}
          accentColor={COLORS.primary}
          contentPaddingHorizontal={0}
        />

        {europeSubTab === 'soirees' && (
          <View style={{ gap: 12 }}>
            {/* Date strip */}
            {visibleSoirees.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6 }}
              >
                {visibleSoirees.map((entry) =>
                  renderDateChip({
                    keyVal: entry.date,
                    label: formatShortDate(entry.date),
                    sublabel: `${entry.matchs} ${entry.matchs > 1 ? 'matchs' : 'match'}`,
                    active: entry.date === effectiveEuropeDate,
                    onPress: () => setSelectedEuropeDate(entry.date),
                  }),
                )}
              </ScrollView>
            )}

            {/* Competition filter chips with exact accents */}
            <FilterChips<EuropeCompFilter>
              options={[
                { key: 'all', label: 'Toutes', accentColor: COLORS.primary },
                { key: 'ucl', label: 'LDC', accentColor: COMPETITION_ACCENTS.ucl },
                { key: 'uel', label: 'UEL', accentColor: COMPETITION_ACCENTS.uel },
                { key: 'uecl', label: 'UECL', accentColor: COMPETITION_ACCENTS.uecl },
              ]}
              activeKey={europeCompFilter}
              onChange={setEuropeCompFilter}
              contentPaddingHorizontal={0}
            />

            {isIndexLoading || isSoireeLoading ? (
              renderLoadingCard('Chargement de la soirée européenne...')
            ) : !soireeQuery.data ? (
              <EmptyState
                title="Soirée indisponible"
                description="Impossible de charger les matchs européens pour cette date."
              />
            ) : (
              <View style={{ gap: 16 }}>
                {/* French Clubs Focus */}
                {europeFocusItems.length > 0 && (
                  <View>
                    <SectionHeader
                      title="Focus clubs français"
                      accentColor={COLORS.french}
                      rightSlot={
                        <Text
                          style={[
                            TABULAR_NUMS,
                            { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
                          ]}
                        >
                          {europeFocusItems.length}
                        </Text>
                      }
                    />
                    <View style={{ gap: 8 }}>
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
                <View>
                  <SectionHeader
                    title="Matchs"
                    accentColor={
                      europeCompFilter === 'all'
                        ? COLORS.primary
                        : getCompetitionAccent(europeCompFilter)
                    }
                    rightSlot={
                      <Text
                        style={[
                          TABULAR_NUMS,
                          { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
                        ]}
                      >
                        {europeMatches.length}{' '}
                        {europeMatches.length > 1 ? 'rencontres' : 'rencontre'}
                      </Text>
                    }
                  />

                  {europeMatches.length === 0 ? (
                    <EmptyState
                      title="Aucun match pour ce filtre"
                      description="Sélectionnez une autre compétition ou une autre date de soirée."
                    />
                  ) : (
                    <View style={{ gap: 8 }}>
                      {europeMatches.map(({ comp, match }) => {
                        const colors = getMatchCardColors(match);
                        return (
                          <MatchCard
                            key={`${comp}-${match.match_id}`}
                            match={match}
                            competitionLabel={EUROPE_COMP_LABELS[comp].short}
                            accentColor={getCompetitionAccent(comp)}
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
          <View style={{ gap: 12 }}>
            <FilterChips<EuropeCompKey>
              options={EUROPE_COMP_KEYS.map((comp) => ({
                key: comp,
                label: EUROPE_COMP_LABELS[comp].short,
                accentColor: getCompetitionAccent(comp),
              }))}
              activeKey={europeStandingsComp}
              onChange={setEuropeStandingsComp}
              contentPaddingHorizontal={0}
            />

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
          <View style={{ gap: 14 }}>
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
                  <View style={{ gap: 16 }}>
                    {groups.map((group) => {
                      const compColor = getCompetitionAccent(group.comp);
                      return (
                        <View key={group.comp}>
                          <SectionHeader
                            title={EUROPE_COMP_LABELS[group.comp].full}
                            accentColor={compColor}
                            rightSlot={
                              <Badge
                                label={EUROPE_COMP_LABELS[group.comp].short}
                                color={compColor}
                              />
                            }
                          />
                          <View style={{ gap: 8 }}>
                            {group.matches.map((item) => (
                              <UpcomingMatchCard
                                key={`${group.comp}-${item.id}`}
                                item={item}
                                competitionLabel={EUROPE_COMP_LABELS[group.comp].short}
                                accentColor={compColor}
                              />
                            ))}
                          </View>
                        </View>
                      );
                    })}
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
      <View style={{ gap: 12 }}>
        {/* Horizontal league selector */}
        <FilterChips<string>
          options={LEAGUE_OPTIONS.map((league) => ({
            key: league.code,
            label: `${league.flag} ${league.name}`,
            accentColor: getCompetitionAccent(league.code),
          }))}
          activeKey={selectedLeague}
          onChange={(code) => {
            setSelectedLeague(code);
            setSelectedLeagueDate(null);
          }}
          contentPaddingHorizontal={0}
        />

        {/* Compact league bar + FollowEntityButton */}
        <Card
          compact
          accentColor={activeLeagueAccent}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            paddingVertical: 9,
            paddingHorizontal: 12,
          }}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '700', color: COLORS.text }}>
              {selectedLeagueMeta.flag} {selectedLeagueMeta.name}
            </Text>
            <Text
              numberOfLines={1}
              style={{ fontSize: 11, color: COLORS.textMuted, marginTop: 1 }}
            >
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
        </Card>

        {/* Sub-view filter chips */}
        <FilterChips<LeagueSubTab>
          options={[
            { key: 'matches', label: 'Matchs' },
            { key: 'standings', label: 'Classement' },
            { key: 'programme', label: 'Programme' },
          ]}
          activeKey={leagueSubTab}
          onChange={setLeagueSubTab}
          accentColor={activeLeagueAccent}
          contentPaddingHorizontal={0}
        />

        {leagueSubTab === 'matches' && (
          <View style={{ gap: 12 }}>
            {visibleLeagueDays.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6 }}
              >
                {visibleLeagueDays.map((entry) => {
                  const journeeLabel =
                    entry.journees && entry.journees.length > 0
                      ? `J${entry.journees[0]}`
                      : null;
                  return renderDateChip({
                    keyVal: entry.date,
                    label: formatShortDate(entry.date),
                    tag: journeeLabel,
                    sublabel: `${entry.matchs} ${entry.matchs > 1 ? 'matchs' : 'match'}`,
                    active: entry.date === effectiveLeagueDate,
                    accent: activeLeagueAccent,
                    onPress: () => setSelectedLeagueDate(entry.date),
                  });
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
              <View style={{ gap: 8 }}>
                {activeLeagueBlock.matches.map((match) => {
                  const colors = getMatchCardColors(match);
                  return (
                    <MatchCard
                      key={match.match_id}
                      match={match}
                      competitionLabel={selectedLeagueMeta.shortName}
                      accentColor={activeLeagueAccent}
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
              <View style={{ gap: 8 }}>
                {leagueProgrammeQuery.data.matchs.map((item) => (
                  <UpcomingMatchCard
                    key={item.id}
                    item={item}
                    competitionLabel={selectedLeagueMeta.shortName}
                    accentColor={activeLeagueAccent}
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
    const intlAccent = getCompetitionAccent(activeIntlOption.compCode);

    return (
      <View style={{ gap: 12 }}>
        {/* Competition + Edition selector chips */}
        <FilterChips<string>
          options={intlOptions.map((option) => ({
            key: option.key,
            label: option.label,
            accentColor: getCompetitionAccent(option.compCode),
          }))}
          activeKey={activeIntlOption.key}
          onChange={(selectedKey) => {
            const found = intlOptions.find((o) => o.key === selectedKey);
            if (!found) return;
            setSelectedIntlComp(found.compCode);
            setSelectedIntlEdition(found.edition.edition);
            setSelectedIntlDate(null);
          }}
          contentPaddingHorizontal={0}
        />

        {/* Compact International Competition Bar + FollowEntityButton */}
        <Card
          compact
          accentColor={intlAccent}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            paddingVertical: 9,
            paddingHorizontal: 12,
          }}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '700', color: COLORS.text }}>
              {activeIntlOption.comp.nom}
            </Text>
            <Text
              numberOfLines={1}
              style={{ fontSize: 11, color: COLORS.textMuted, marginTop: 1 }}
            >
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
        </Card>

        {/* Sub-view filter chips */}
        <FilterChips<IntlSubTab>
          options={[
            { key: 'matches', label: 'Matchs' },
            { key: 'groups', label: 'Groupes' },
            { key: 'programme', label: 'Programme' },
          ]}
          activeKey={intlSubTab}
          onChange={setIntlSubTab}
          accentColor={intlAccent}
          contentPaddingHorizontal={0}
        />

        {intlSubTab === 'matches' && (
          <View style={{ gap: 12 }}>
            {visibleIntlDays.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6 }}
              >
                {visibleIntlDays.map((entry) => {
                  const roundTag = entry.tours?.[0] || entry.phases?.[0] || null;
                  return renderDateChip({
                    keyVal: entry.date,
                    label: formatShortDate(entry.date),
                    sublabel: roundTag
                      ? `${roundTag} · ${entry.matchs} m.`
                      : `${entry.matchs} matchs`,
                    active: entry.date === effectiveIntlDate,
                    accent: intlAccent,
                    onPress: () => setSelectedIntlDate(entry.date),
                  });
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
              <View style={{ gap: 8 }}>
                {activeIntlBlock.matches.map((match) => {
                  const colors = getMatchCardColors(match);
                  return (
                    <MatchCard
                      key={match.match_id}
                      match={match}
                      competitionLabel={activeIntlOption.comp.court || activeIntlOption.comp.nom}
                      accentColor={intlAccent}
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
              <View style={{ gap: 12 }}>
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
              <View style={{ gap: 8 }}>
                {intlProgrammeQuery.data.matchs.map((item) => (
                  <UpcomingMatchCard
                    key={item.id}
                    item={item}
                    competitionLabel={activeIntlOption.comp.court || activeIntlOption.comp.nom}
                    accentColor={intlAccent}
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
    <SafeAreaView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      edges={['top', 'left', 'right']}
    >
      <ScreenHeader
        title="Football"
        onBack={() => router.back()}
        accentColor={COLORS.football}
        bordered={false}
        rightSlot={
          spoilerHidden ? <Badge variant="spoiler" label="Anti-spoiler" /> : undefined
        }
      />

      <TabsBar<MainTab>
        tabs={[
          { key: 'europe', label: "Coupes d'Europe", accentColor: COMPETITION_ACCENTS.ucl },
          { key: 'leagues', label: 'Championnats', accentColor: activeLeagueAccent },
          { key: 'international', label: 'Internationales', accentColor: COMPETITION_ACCENTS.euro },
        ]}
        activeKey={activeTab}
        onChange={setActiveTab}
        accentColor={COLORS.primary}
      />

      <ScrollView
        contentContainerStyle={{ padding: 14, paddingBottom: 36 }}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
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
