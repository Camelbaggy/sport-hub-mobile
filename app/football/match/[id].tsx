import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Share,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  ArrowUpDown,
  Award,
  BarChart3,
  Calendar,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  MapPin,
  Monitor,
  Share2,
  Sparkles,
  Users,
} from 'lucide-react-native';

import {
  buildMatchDeepLink,
  fetchEuropeClubsIndex,
  findMatchByContext,
  flagCodeToEmoji,
} from '@/portals/football/api';
import { resolveMatchColors } from '@/portals/football/colors';
import { TeamBadge } from '@/portals/football/components';
import type {
  FootballMatch,
  FootballSourceKind,
  LineupStarter,
  LineupSub,
  MatchEvent,
  MatchPlayerDetail,
  MatchStat,
  MatchTeam,
} from '@/portals/football/types';
import { usePreferences } from '@/store';
import {
  Badge,
  Card,
  COLORS,
  EmptyState,
  FilterChips,
  RADIUS,
  ScreenHeader,
  SectionHeader,
  TabsBar,
  TABULAR_NUMS,
} from '@/ui';

type MatchTab = 'resume' | 'stats' | 'compos';
type StatsPeriod = 'all' | '1st' | '2nd';

function getCompetitionAccent(code?: string): string {
  const norm = (code ?? '').toLowerCase().trim();
  const map: Record<string, string> = {
    ucl: '#38BDF8',
    uel: '#FB923C',
    uecl: '#34D399',
    fl1: '#FACC15',
    epl: '#C084FC',
    laliga: '#F87171',
    seriea: '#22D3EE',
    bundesliga: '#A3E635',
    cdm: '#F472B6',
    euro: '#818CF8',
    ldn: '#2DD4BF',
  };
  return map[norm] ?? COLORS.primary;
}

function paramStr(val: string | string[] | undefined): string | undefined {
  if (Array.isArray(val)) return val[0];
  return val && val.trim().length > 0 ? val.trim() : undefined;
}

function parseSource(val: string | undefined): FootballSourceKind | undefined {
  if (val === 'europe' || val === 'league' || val === 'international') {
    return val;
  }
  return undefined;
}

function formatDateFr(isoDate?: string): string {
  if (!isoDate) return '';
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  const months = [
    'janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin',
    'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.',
  ];
  const monthIdx = Number(m) - 1;
  const monthLabel = months[monthIdx] ?? m;
  return `${Number(d)} ${monthLabel} ${y}`;
}

function formatAttendance(attendance: number | null | undefined): string | null {
  if (!attendance || attendance <= 0) return null;
  return `${attendance.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} spect.`;
}

function formatStatValue(val: number, key: string): string {
  if (!Number.isFinite(val)) return '0';
  if (key.toLowerCase().includes('xg') || (!Number.isInteger(val) && Math.abs(val) < 100)) {
    return val.toFixed(2);
  }
  if (key.toLowerCase().includes('poss') || key.toLowerCase().includes('pct')) {
    return `${Math.round(val)}%`;
  }
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

/**
 * Compact rating pill colors matching coupes-europe:
 * sky #38BDF8 / green #22C55E / yellow #EAB308 / orange #F97316 / red #EF4444 with dark #0B0F17 text.
 */
function getRatingPillBg(rating: number): string {
  if (rating >= 8.5) return '#38BDF8';
  if (rating >= 7.5) return '#22C55E';
  if (rating >= 6.5) return '#EAB308';
  if (rating >= 5.5) return '#F97316';
  return '#EF4444';
}

function formatPlayerStatLabel(key: string): string {
  const labels: Record<string, string> = {
    goals: 'Buts',
    buts: 'Buts',
    assists: 'Passes D.',
    passes_decisives: 'Passes D.',
    shots: 'Tirs',
    tirs: 'Tirs',
    shots_on_target: 'Tirs cadrés',
    tirs_cadres: 'Tirs cadrés',
    xg: 'xG',
    xa: 'xA',
    passes: 'Passes',
    passes_reussies: 'Passes réussies',
    passes_cles: 'Passes clés',
    key_passes: 'Passes clés',
    tackles: 'Tacles',
    tacles: 'Tacles',
    interceptions: 'Interceptions',
    duels_won: 'Duels gagnés',
    duels_gagnes: 'Duels gagnés',
    saves: 'Arrêts',
    arrets: 'Arrêts',
    fouls: 'Fautes',
    fautes: 'Fautes',
    touches: 'Ballons touchés',
    ballons: 'Ballons',
    dribbles: 'Dribbles',
    yellow_cards: 'Cartons J.',
    red_cards: 'Cartons R.',
  };
  return labels[key.toLowerCase()] ?? key.replace(/_/g, ' ');
}

function buildTimelineEvents(match: FootballMatch): MatchEvent[] {
  if (Array.isArray(match.events) && match.events.length > 0) {
    return [...match.events].sort((a, b) => a.minute - b.minute);
  }
  if (!Array.isArray(match.goals) || match.goals.length === 0) {
    return [];
  }
  return match.goals
    .map((g) => {
      const details: string[] = [];
      if (g.kind === 'pen') details.push('Penalty');
      else if (g.kind === 'csc') details.push('CSC');
      if (g.assist) details.push(`Passe : ${g.assist}`);
      if (g.score_after) details.push(`(${g.score_after})`);
      return {
        minute: g.base_minute,
        minute_label: g.minute.endsWith("'") ? g.minute : `${g.minute}'`,
        type: 'goal',
        team: g.team,
        player: g.scorer,
        player_id: g.scorer_id,
        detail: details.join(' · '),
      };
    })
    .sort((a, b) => a.minute - b.minute);
}

function resolveStatusBadge(match: FootballMatch): {
  label: string;
  variant: 'live' | 'upcoming' | 'finished' | 'neutral';
} {
  const statusUpper = (match.status || '').toUpperCase();
  if (
    match.finished ||
    statusUpper === 'FT' ||
    statusUpper === 'FINISHED' ||
    statusUpper === 'AET' ||
    statusUpper === 'PEN'
  ) {
    return {
      label:
        statusUpper === 'AET'
          ? 'Terminé (a.p.)'
          : statusUpper === 'PEN'
            ? 'Terminé (t.a.b.)'
            : 'Terminé',
      variant: 'finished',
    };
  }
  if (
    statusUpper.includes('LIVE') ||
    statusUpper === 'HT' ||
    statusUpper === '1H' ||
    statusUpper === '2H' ||
    statusUpper === 'ET' ||
    /^\d+'$/.test(statusUpper)
  ) {
    return { label: statusUpper === 'HT' ? 'Mi-temps' : match.status, variant: 'live' };
  }
  return { label: match.kickoff || match.status || 'À venir', variant: 'upcoming' };
}

export default function FootballMatchScreen() {
  const router = useRouter();
  const rawParams = useLocalSearchParams<{
    id: string;
    source?: string;
    date?: string;
    comp?: string;
    league?: string;
    season?: string;
    edition?: string;
  }>();

  const matchId = paramStr(rawParams.id) ?? '';
  const source = parseSource(paramStr(rawParams.source));
  const date = paramStr(rawParams.date);
  const comp = paramStr(rawParams.comp);
  const league = paramStr(rawParams.league);
  const season = paramStr(rawParams.season);
  const edition = paramStr(rawParams.edition);

  const { isSpoilerHidden } = usePreferences();
  const globalSpoilerHidden = isSpoilerHidden('football');
  const [spoilerRevealed, setSpoilerRevealed] = useState(false);
  const hideSpoiler = globalSpoilerHidden && !spoilerRevealed;

  const [activeTab, setActiveTab] = useState<MatchTab>('resume');
  const [statsPeriod, setStatsPeriod] = useState<StatsPeriod>('all');
  const [lineupSide, setLineupSide] = useState<'home' | 'away'>('home');
  const [expandedPlayerId, setExpandedPlayerId] = useState<string | null>(null);

  const matchQuery = useQuery({
    queryKey: ['football', 'match', matchId, source, date, comp, league, season, edition],
    queryFn: () =>
      findMatchByContext({
        matchId,
        source,
        date,
        comp,
        league,
        season,
        edition,
      }),
    enabled: matchId.length > 0,
    staleTime: 60 * 1000,
  });

  const clubsIndexQuery = useQuery({
    queryKey: ['football', 'europe-clubs-index'],
    queryFn: fetchEuropeClubsIndex,
    staleTime: 30 * 60 * 1000,
  });

  const ctx = matchQuery.data;
  const match = ctx?.match;
  const compAccent = getCompetitionAccent(ctx?.competitionCode ?? comp ?? league);

  const clubsColorMap = useMemo(() => {
    const map = new Map<string, { principale?: string; secondaire?: string | null }>();
    const clubs = clubsIndexQuery.data?.clubs;
    if (Array.isArray(clubs)) {
      for (const club of clubs) {
        if (club.couleurs) {
          map.set(club.id, {
            principale: club.couleurs.principale,
            secondaire: club.couleurs.secondaire,
          });
        }
      }
    }
    return map;
  }, [clubsIndexQuery.data]);

  const resolvedColors = useMemo(() => {
    if (!match) {
      return resolveMatchColors(null, null);
    }
    const homeClubColors = clubsColorMap.get(match.home_team.id);
    const awayClubColors = clubsColorMap.get(match.away_team.id);
    return resolveMatchColors(
      {
        maillot: match.home_team.shirt_color,
        principale: homeClubColors?.principale,
        secondaire: homeClubColors?.secondaire,
      },
      {
        maillot: match.away_team.shirt_color,
        principale: awayClubColors?.principale,
        secondaire: awayClubColors?.secondaire,
      },
    );
  }, [match, clubsColorMap]);

  const timelineEvents = useMemo(() => (match ? buildTimelineEvents(match) : []), [match]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/football');
    }
  };

  const handleShare = async () => {
    if (!matchId) return;
    const relativePath = buildMatchDeepLink({
      matchId,
      source: ctx?.source ?? source,
      date: ctx?.date ?? date,
      comp: ctx?.competitionCode ?? comp,
      league,
      season,
      edition,
    });
    const deepLink = `sporthub:/${relativePath}`;
    const title = match
      ? `${match.home_team.name} vs ${match.away_team.name}`
      : 'Match de football';
    try {
      await Share.share({
        title,
        message: `${title}\n${deepLink}`,
        url: deepLink,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const navigateToTeam = (team: MatchTeam) => {
    const effectiveSource = ctx?.source ?? source;
    const countryTrimmed = team.country?.trim() ?? '';
    const isSelection =
      effectiveSource === 'international' &&
      !team.id.toLowerCase().startsWith('espn-') &&
      countryTrimmed.length === 3;

    if (isSelection) {
      router.push(`/football/selection/${encodeURIComponent(countryTrimmed.toUpperCase())}`);
    } else if (team.id) {
      router.push(`/football/club/${encodeURIComponent(team.id)}`);
    }
  };

  const navigateToPlayer = (
    playerId: string,
    playerName: string,
    pos?: string,
    flag?: string,
    teamName?: string,
  ) => {
    const query: string[] = [];
    if (playerName) query.push(`name=${encodeURIComponent(playerName)}`);
    if (pos) query.push(`pos=${encodeURIComponent(pos)}`);
    if (flag) query.push(`flag=${encodeURIComponent(flag)}`);
    if (teamName) query.push(`team=${encodeURIComponent(teamName)}`);
    const qs = query.length > 0 ? `?${query.join('&')}` : '';
    router.push(`/football/player/${encodeURIComponent(playerId)}${qs}`);
  };

  const roundSubtitle = useMemo(() => {
    if (!match) return undefined;
    return (
      match.tour_court ||
      match.matchday_short ||
      match.matchday ||
      match.stage ||
      match.round?.name ||
      undefined
    );
  }, [match]);

  const statusBadge = match ? resolveStatusBadge(match) : null;
  const hasScore =
    match != null && match.home_team.score !== null && match.away_team.score !== null;

  const periodStats: MatchStat[] = useMemo(() => {
    if (!match?.stats) return [];
    const list = match.stats[statsPeriod];
    return Array.isArray(list) ? list : [];
  }, [match, statsPeriod]);

  const momentumPoints = match?.momentum ?? [];
  const maxMomentumAbs = useMemo(() => {
    if (momentumPoints.length === 0) return 1;
    let max = 1;
    for (const pt of momentumPoints) {
      const abs = Math.abs(pt.value);
      if (abs > max) max = abs;
    }
    return max;
  }, [momentumPoints]);

  const renderEventIcon = (type: string) => {
    const t = type.toLowerCase();
    if (t === 'goal') {
      return (
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: COLORS.winSoft,
            borderWidth: 1,
            borderColor: 'rgba(16, 185, 129, 0.4)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontSize: 11 }}>⚽</Text>
        </View>
      );
    }
    if (t === 'yellow_card') {
      return (
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: COLORS.surfaceElevated,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View style={{ width: 9, height: 13, borderRadius: 2, backgroundColor: '#FACC15' }} />
        </View>
      );
    }
    if (t === 'red_card') {
      return (
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: COLORS.surfaceElevated,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View style={{ width: 9, height: 13, borderRadius: 2, backgroundColor: COLORS.loss }} />
        </View>
      );
    }
    if (t === 'sub') {
      return (
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: COLORS.primarySoft,
            borderWidth: 1,
            borderColor: 'rgba(56, 189, 248, 0.35)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <ArrowUpDown size={12} color={COLORS.primary} />
        </View>
      );
    }
    if (t === 'var') {
      return (
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: 'rgba(192, 132, 252, 0.16)',
            borderWidth: 1,
            borderColor: 'rgba(192, 132, 252, 0.35)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Monitor size={12} color="#C084FC" />
        </View>
      );
    }
    return (
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 12,
          backgroundColor: COLORS.surfaceElevated,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.textMuted }}
        />
      </View>
    );
  };

  const renderPlayerDrawer = (
    playerId: string,
    fallbackName: string,
    fallbackPos: string | undefined,
    teamName: string,
  ) => {
    const detail: MatchPlayerDetail | undefined = match?.players?.[playerId];
    const statEntries = detail?.stats
      ? Object.entries(detail.stats)
          .filter(([, v]) => typeof v === 'number' && v !== 0)
          .slice(0, 8)
      : [];

    return (
      <View
        style={{
          marginTop: 8,
          backgroundColor: COLORS.surfaceInset,
          borderWidth: 1,
          borderColor: COLORS.border,
          borderRadius: RADIUS.tile,
          padding: 11,
        }}
      >
        {detail ? (
          <>
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 8,
                marginBottom: 10,
              }}
            >
              {detail.pos_fr || detail.pos ? (
                <View
                  style={{
                    backgroundColor: COLORS.surfaceElevated,
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                    borderRadius: 6,
                  }}
                >
                  <Text style={{ fontSize: 11.5, color: COLORS.textSecondary, fontWeight: '600' }}>
                    {detail.pos_fr || detail.pos}
                  </Text>
                </View>
              ) : null}
              {detail.flag ? (
                <Text style={{ fontSize: 12, color: COLORS.textSecondary }}>
                  {flagCodeToEmoji(detail.flag)} {detail.nationality}
                </Text>
              ) : null}
              {detail.age > 0 ? (
                <Text style={[TABULAR_NUMS, { fontSize: 12, color: COLORS.textMuted }]}>
                  {detail.age} ans
                </Text>
              ) : null}
              <Text
                style={[
                  TABULAR_NUMS,
                  { fontSize: 12, color: COLORS.primary, fontWeight: '700' },
                ]}
              >
                {detail.minutes}&apos; jouées
              </Text>
            </View>

            {Array.isArray(detail.factors) && detail.factors.length > 0 && (
              <View style={{ marginBottom: 10 }}>
                <Text
                  style={{
                    fontSize: 10.5,
                    textTransform: 'uppercase',
                    letterSpacing: 0.6,
                    color: COLORS.textMuted,
                    fontWeight: '700',
                    marginBottom: 6,
                  }}
                >
                  Facteurs de note
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {detail.factors.map((f, idx) => (
                    <View
                      key={`${f.label}-${idx}`}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        backgroundColor: COLORS.surface,
                        borderWidth: 1,
                        borderColor: COLORS.border,
                        borderRadius: RADIUS.sm,
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                      }}
                    >
                      <Text style={{ fontSize: 11.5, color: COLORS.textSecondary, marginRight: 6 }}>
                        {f.label}
                      </Text>
                      <Text
                        style={[
                          TABULAR_NUMS,
                          {
                            fontSize: 11.5,
                            fontWeight: '800',
                            color: f.value >= 0 ? COLORS.winText : COLORS.lossText,
                          },
                        ]}
                      >
                        {f.value >= 0 ? `+${f.value.toFixed(1)}` : f.value.toFixed(1)}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {statEntries.length > 0 && (
              <View style={{ marginBottom: 10 }}>
                <Text
                  style={{
                    fontSize: 10.5,
                    textTransform: 'uppercase',
                    letterSpacing: 0.6,
                    color: COLORS.textMuted,
                    fontWeight: '700',
                    marginBottom: 6,
                  }}
                >
                  Statistiques du match
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {statEntries.map(([k, v]) => (
                    <View
                      key={k}
                      style={{
                        backgroundColor: COLORS.surface,
                        borderWidth: 1,
                        borderColor: COLORS.border,
                        borderRadius: RADIUS.sm,
                        paddingHorizontal: 9,
                        paddingVertical: 6,
                        minWidth: 80,
                      }}
                    >
                      <Text style={{ fontSize: 10, color: COLORS.textMuted }} numberOfLines={1}>
                        {formatPlayerStatLabel(k)}
                      </Text>
                      <Text
                        style={[
                          TABULAR_NUMS,
                          { fontSize: 13.5, fontWeight: '800', color: COLORS.text, marginTop: 1 },
                        ]}
                      >
                        {Number.isInteger(v) ? v : v.toFixed(2)}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </>
        ) : (
          <Text style={{ fontSize: 12, color: COLORS.textMuted, marginBottom: 10 }}>
            Statistiques détaillées non disponibles pour ce match.
          </Text>
        )}

        <TouchableOpacity
          onPress={() =>
            navigateToPlayer(
              playerId,
              detail?.name || fallbackName,
              detail?.pos_fr || detail?.pos || fallbackPos,
              detail?.flag,
              teamName,
            )
          }
          activeOpacity={0.78}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: COLORS.primarySoft,
            borderWidth: 1,
            borderColor: 'rgba(56, 189, 248, 0.35)',
            borderRadius: RADIUS.sm,
            paddingVertical: 8,
            paddingHorizontal: 12,
          }}
        >
          <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.primary, marginRight: 6 }}>
            Voir la fiche joueur
          </Text>
          <ArrowRight size={14} color={COLORS.primary} />
        </TouchableOpacity>
      </View>
    );
  };

  const renderLineupRow = (
    item: LineupStarter | LineupSub,
    isStarter: boolean,
    teamName: string,
    isLast: boolean,
  ) => {
    const isExpanded = expandedPlayerId === item.id;
    const starter = isStarter ? (item as LineupStarter) : null;
    const sub = !isStarter ? (item as LineupSub) : null;

    return (
      <View
        key={`${isStarter ? 's' : 'b'}-${item.id}-${item.number}`}
        style={{
          borderBottomWidth: isLast ? 0 : 1,
          borderBottomColor: COLORS.borderSubtle,
          paddingVertical: 9,
        }}
      >
        <TouchableOpacity
          onPress={() => setExpandedPlayerId(isExpanded ? null : item.id)}
          activeOpacity={0.78}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, paddingRight: 8 }}>
            <View
              style={{
                width: 28,
                height: 28,
                borderRadius: RADIUS.sm,
                backgroundColor: COLORS.surfaceElevated,
                borderWidth: 1,
                borderColor: COLORS.border,
                alignItems: 'center',
                justifyContent: 'center',
                marginRight: 10,
              }}
            >
              <Text
                style={[TABULAR_NUMS, { fontSize: 12, fontWeight: '700', color: COLORS.text }]}
              >
                {item.number || '—'}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5 }}>
                <Text
                  style={{ fontSize: 13.5, fontWeight: '700', color: COLORS.text }}
                  numberOfLines={1}
                >
                  {item.name}
                </Text>
                {starter?.captain && (
                  <View
                    style={{
                      backgroundColor: COLORS.warnSoft,
                      borderWidth: 1,
                      borderColor: 'rgba(245, 158, 11, 0.4)',
                      paddingHorizontal: 5,
                      paddingVertical: 1,
                      borderRadius: 4,
                    }}
                  >
                    <Text style={{ fontSize: 10, fontWeight: '800', color: COLORS.warnText }}>
                      C
                    </Text>
                  </View>
                )}
                {item.potm && (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      backgroundColor: COLORS.primarySoft,
                      borderWidth: 1,
                      borderColor: 'rgba(56, 189, 248, 0.4)',
                      paddingHorizontal: 5,
                      paddingVertical: 1,
                      borderRadius: 4,
                    }}
                  >
                    <Award size={10} color={COLORS.primary} />
                    <Text
                      style={{
                        fontSize: 10,
                        fontWeight: '800',
                        color: COLORS.primary,
                        marginLeft: 3,
                      }}
                    >
                      HDM
                    </Text>
                  </View>
                )}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
                {starter?.pos ? (
                  <Text style={{ fontSize: 11.5, color: COLORS.textMuted }}>{starter.pos}</Text>
                ) : null}
                {starter?.subbed_out ? (
                  <Text style={[TABULAR_NUMS, { fontSize: 11.5, color: COLORS.lossText }]}>
                    ↓ {starter.subbed_out}
                  </Text>
                ) : null}
                {sub?.minute ? (
                  <Text style={[TABULAR_NUMS, { fontSize: 11.5, color: COLORS.winText }]}>
                    ↑ {sub.minute}
                  </Text>
                ) : null}
              </View>
            </View>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {item.rating !== null && (
              <View
                style={{
                  minWidth: 34,
                  paddingHorizontal: 6,
                  paddingVertical: 3,
                  borderRadius: 6,
                  backgroundColor: getRatingPillBg(item.rating),
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  style={[
                    TABULAR_NUMS,
                    { fontSize: 11.5, fontWeight: '800', color: COLORS.onBright },
                  ]}
                >
                  {item.rating.toFixed(1)}
                </Text>
              </View>
            )}
            {isExpanded ? (
              <ChevronUp size={16} color={COLORS.textMuted} />
            ) : (
              <ChevronDown size={16} color={COLORS.placeholder} />
            )}
          </View>
        </TouchableOpacity>

        {isExpanded && renderPlayerDrawer(item.id, item.name, starter?.pos, teamName)}
      </View>
    );
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScreenHeader
        title={ctx?.competitionName || 'Fiche Match'}
        subtitle={roundSubtitle}
        onBack={handleBack}
        accentColor={compAccent}
        bordered
        rightSlot={
          <TouchableOpacity
            onPress={() => void handleShare()}
            hitSlop={8}
            activeOpacity={0.78}
            style={{
              width: 36,
              height: 36,
              borderRadius: RADIUS.md,
              backgroundColor: COLORS.surface,
              borderWidth: 1,
              borderColor: COLORS.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
            accessibilityRole="button"
            accessibilityLabel="Partager le match"
          >
            <Share2 size={16} color={COLORS.text} />
          </TouchableOpacity>
        }
      />

      {matchQuery.isLoading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={{ fontSize: 13, color: COLORS.textMuted, marginTop: 12 }}>
            Chargement de la fiche match...
          </Text>
        </View>
      ) : !match || !ctx ? (
        <View style={{ flex: 1, justifyContent: 'center', padding: 20 }}>
          <EmptyState
            title="Match introuvable"
            description="Impossible de charger les données de cette rencontre. Vérifiez votre connexion ou réessayez."
            actionLabel="Réessayer"
            onAction={() => void matchQuery.refetch()}
          />
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Scoreboard Hero Card */}
          <View style={{ paddingHorizontal: 14, paddingTop: 14, paddingBottom: 10 }}>
            <Card noPadding style={{ borderRadius: RADIUS.card, overflow: 'hidden' }}>
              {/* Dual team color top bar */}
              <View style={{ flexDirection: 'row', height: 4, width: '100%' }}>
                <View style={{ flex: 1, backgroundColor: resolvedColors.dom.fond }} />
                <View style={{ flex: 1, backgroundColor: resolvedColors.ext.fond }} />
              </View>

              <View style={{ padding: 14 }}>
                {/* Status & Date */}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 14,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Calendar size={13} color={COLORS.textMuted} />
                    <Text style={[TABULAR_NUMS, { fontSize: 12, color: COLORS.textMuted }]}>
                      {formatDateFr(match.date || ctx.date)}
                      {match.kickoff ? ` · ${match.kickoff}` : ''}
                    </Text>
                  </View>
                  {statusBadge && <Badge variant={statusBadge.variant} label={statusBadge.label} />}
                </View>

                {/* Teams & Inset Scoreline Box */}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  {/* Home team */}
                  <TouchableOpacity
                    onPress={() => navigateToTeam(match.home_team)}
                    activeOpacity={0.78}
                    style={{
                      flex: 1,
                      alignItems: 'center',
                      paddingHorizontal: 4,
                    }}
                  >
                    <TeamBadge
                      name={match.home_team.name}
                      shortName={match.home_team.short}
                      logo={match.home_team.logo}
                      color={resolvedColors.dom.fond}
                      textColor={resolvedColors.dom.texte}
                      borderColor={resolvedColors.dom.bord}
                      size={50}
                      isFrench={match.home_team.is_french}
                    />
                    <Text
                      style={{
                        fontSize: 13.5,
                        fontWeight: '700',
                        color: COLORS.text,
                        textAlign: 'center',
                        marginTop: 8,
                      }}
                      numberOfLines={2}
                    >
                      {match.home_team.name}
                    </Text>
                  </TouchableOpacity>

                  {/* Center Inset Score Box */}
                  <View style={{ alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 }}>
                    {hideSpoiler && hasScore ? (
                      <View style={{ alignItems: 'center' }}>
                        <View
                          style={{
                            backgroundColor: COLORS.surfaceInset,
                            borderWidth: 1,
                            borderColor: 'rgba(245, 158, 11, 0.4)',
                            borderRadius: RADIUS.tile,
                            paddingHorizontal: 14,
                            paddingVertical: 8,
                            marginBottom: 8,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 18,
                              fontWeight: '800',
                              color: COLORS.warnText,
                              letterSpacing: 3,
                            }}
                          >
                            • - •
                          </Text>
                        </View>
                        <TouchableOpacity
                          onPress={() => setSpoilerRevealed(true)}
                          activeOpacity={0.78}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            backgroundColor: COLORS.surfaceElevated,
                            borderWidth: 1,
                            borderColor: COLORS.border,
                            borderRadius: RADIUS.pill,
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                          }}
                        >
                          <Eye size={12} color={COLORS.primary} />
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: '700',
                              color: COLORS.primary,
                              marginLeft: 5,
                            }}
                          >
                            Révéler
                          </Text>
                        </TouchableOpacity>
                      </View>
                    ) : hasScore ? (
                      <View style={{ alignItems: 'center' }}>
                        <View
                          style={{
                            backgroundColor: COLORS.surfaceInset,
                            borderWidth: 1,
                            borderColor:
                              statusBadge?.variant === 'live'
                                ? COLORS.liveBorder
                                : COLORS.border,
                            borderRadius: RADIUS.tile,
                            paddingHorizontal: 16,
                            paddingVertical: 9,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <Text
                            style={[
                              TABULAR_NUMS,
                              {
                                fontSize: 24,
                                fontWeight: '800',
                                color:
                                  statusBadge?.variant === 'live'
                                    ? COLORS.liveText
                                    : COLORS.text,
                              },
                            ]}
                          >
                            {match.home_team.score}
                          </Text>
                          <Text
                            style={{
                              fontSize: 18,
                              fontWeight: '700',
                              color: COLORS.placeholder,
                            }}
                          >
                            -
                          </Text>
                          <Text
                            style={[
                              TABULAR_NUMS,
                              {
                                fontSize: 24,
                                fontWeight: '800',
                                color:
                                  statusBadge?.variant === 'live'
                                    ? COLORS.liveText
                                    : COLORS.text,
                              },
                            ]}
                          >
                            {match.away_team.score}
                          </Text>
                        </View>
                        {match.penalties ? (
                          <Text
                            style={[
                              TABULAR_NUMS,
                              {
                                fontSize: 11.5,
                                fontWeight: '700',
                                color: COLORS.warnText,
                                marginTop: 6,
                              },
                            ]}
                          >
                            t.a.b. {match.penalties}
                          </Text>
                        ) : null}
                        {globalSpoilerHidden && spoilerRevealed && (
                          <TouchableOpacity
                            onPress={() => setSpoilerRevealed(false)}
                            activeOpacity={0.78}
                            style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}
                          >
                            <EyeOff size={11} color={COLORS.textMuted} />
                            <Text style={{ fontSize: 10.5, color: COLORS.textMuted, marginLeft: 4 }}>
                              Masquer
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    ) : (
                      <View
                        style={{
                          backgroundColor: COLORS.surfaceInset,
                          borderWidth: 1,
                          borderColor: COLORS.border,
                          borderRadius: RADIUS.tile,
                          paddingHorizontal: 14,
                          paddingVertical: 9,
                        }}
                      >
                        <Text
                          style={[
                            TABULAR_NUMS,
                            { fontSize: 16, fontWeight: '800', color: COLORS.textSecondary },
                          ]}
                        >
                          {match.kickoff || 'vs'}
                        </Text>
                      </View>
                    )}
                  </View>

                  {/* Away team */}
                  <TouchableOpacity
                    onPress={() => navigateToTeam(match.away_team)}
                    activeOpacity={0.78}
                    style={{
                      flex: 1,
                      alignItems: 'center',
                      paddingHorizontal: 4,
                    }}
                  >
                    <TeamBadge
                      name={match.away_team.name}
                      shortName={match.away_team.short}
                      logo={match.away_team.logo}
                      color={resolvedColors.ext.fond}
                      textColor={resolvedColors.ext.texte}
                      borderColor={resolvedColors.ext.bord}
                      size={50}
                      isFrench={match.away_team.is_french}
                    />
                    <Text
                      style={{
                        fontSize: 13.5,
                        fontWeight: '700',
                        color: COLORS.text,
                        textAlign: 'center',
                        marginTop: 8,
                      }}
                      numberOfLines={2}
                    >
                      {match.away_team.name}
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Venue & Attendance */}
                {(match.venue || formatAttendance(match.attendance)) && (
                  <View
                    style={{
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 12,
                      marginTop: 14,
                      paddingTop: 10,
                      borderTopWidth: 1,
                      borderTopColor: COLORS.borderSubtle,
                    }}
                  >
                    {match.venue ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <MapPin size={12} color={COLORS.placeholder} />
                        <Text style={{ fontSize: 11.5, color: COLORS.textMuted }} numberOfLines={1}>
                          {match.venue}
                        </Text>
                      </View>
                    ) : null}
                    {formatAttendance(match.attendance) ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Users size={12} color={COLORS.placeholder} />
                        <Text style={[TABULAR_NUMS, { fontSize: 11.5, color: COLORS.textMuted }]}>
                          {formatAttendance(match.attendance)}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                )}
              </View>
            </Card>
          </View>

          {/* Underline TabsBar */}
          <TabsBar<MatchTab>
            tabs={[
              { key: 'resume', label: 'Résumé & Timeline' },
              { key: 'stats', label: 'Stats & xG' },
              { key: 'compos', label: 'Compositions' },
            ]}
            activeKey={activeTab}
            onChange={setActiveTab}
            accentColor={compAccent}
          />

          <View style={{ padding: 14 }}>
            {/* TAB 1: Résumé & Timeline */}
            {activeTab === 'resume' && (
              <View style={{ gap: 14 }}>
                {/* Crisp AI Summary Box */}
                {ctx.frenchFocus?.ai_summary ? (
                  <View
                    style={{
                      backgroundColor: 'rgba(56, 189, 248, 0.08)',
                      borderWidth: 1,
                      borderColor: 'rgba(56, 189, 248, 0.22)',
                      borderRadius: RADIUS.card,
                      padding: 14,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: 9,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Sparkles size={15} color={COLORS.primary} />
                        <Text style={{ fontSize: 13.5, fontWeight: '700', color: COLORS.text }}>
                          Résumé du match
                        </Text>
                      </View>
                      <Badge
                        label={
                          ctx.frenchFocus.summary_source?.toLowerCase().includes('gemini')
                            ? 'IA Gemini'
                            : 'Résumé officiel'
                        }
                        color={COLORS.primary}
                      />
                    </View>

                    {hideSpoiler ? (
                      <TouchableOpacity
                        onPress={() => setSpoilerRevealed(true)}
                        activeOpacity={0.78}
                        style={{
                          backgroundColor: COLORS.surfaceInset,
                          borderWidth: 1,
                          borderColor: 'rgba(245, 158, 11, 0.35)',
                          borderRadius: RADIUS.tile,
                          padding: 14,
                          alignItems: 'center',
                        }}
                      >
                        <Eye size={18} color={COLORS.warn} />
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '700',
                            color: COLORS.warnText,
                            marginTop: 6,
                          }}
                        >
                          Résumé masqué (mode anti-spoiler)
                        </Text>
                        <Text style={{ fontSize: 11, color: COLORS.textMuted, marginTop: 2 }}>
                          Appuyez pour révéler le score et le résumé
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <Text style={{ fontSize: 13.5, lineHeight: 21, color: '#DBEAFE' }}>
                        {ctx.frenchFocus.ai_summary}
                      </Text>
                    )}
                  </View>
                ) : null}

                {/* Player of the Match */}
                {match.player_of_match ? (
                  <Card
                    accentColor={COLORS.primary}
                    style={{ flexDirection: 'row', alignItems: 'center' }}
                  >
                    <View
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 19,
                        backgroundColor: COLORS.primarySoft,
                        borderWidth: 1,
                        borderColor: 'rgba(56, 189, 248, 0.4)',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginRight: 12,
                      }}
                    >
                      <Award size={19} color={COLORS.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontSize: 11,
                          textTransform: 'uppercase',
                          letterSpacing: 0.6,
                          color: COLORS.primary,
                          fontWeight: '700',
                        }}
                      >
                        Homme du match
                      </Text>
                      <Text
                        style={{
                          fontSize: 15,
                          fontWeight: '700',
                          color: COLORS.text,
                          marginTop: 2,
                        }}
                      >
                        {hideSpoiler ? 'Masqué (anti-spoiler)' : match.player_of_match}
                      </Text>
                    </View>
                  </Card>
                ) : null}

                {/* Timeline */}
                <Card>
                  <SectionHeader
                    title={`Fil du match (${timelineEvents.length})`}
                    accentColor={compAccent}
                  />

                  {hideSpoiler ? (
                    <TouchableOpacity
                      onPress={() => setSpoilerRevealed(true)}
                      activeOpacity={0.78}
                      style={{
                        backgroundColor: COLORS.surfaceInset,
                        borderWidth: 1,
                        borderColor: 'rgba(245, 158, 11, 0.35)',
                        borderRadius: RADIUS.tile,
                        padding: 18,
                        alignItems: 'center',
                      }}
                    >
                      <Eye size={20} color={COLORS.warn} />
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: '700',
                          color: COLORS.warnText,
                          marginTop: 8,
                        }}
                      >
                        Chronologie masquée
                      </Text>
                      <Text
                        style={{
                          fontSize: 12,
                          color: COLORS.textMuted,
                          marginTop: 4,
                          textAlign: 'center',
                        }}
                      >
                        Appuyez pour révéler le score et les événements du match.
                      </Text>
                    </TouchableOpacity>
                  ) : timelineEvents.length === 0 ? (
                    <Text
                      style={{
                        fontSize: 13,
                        color: COLORS.textMuted,
                        textAlign: 'center',
                        paddingVertical: 14,
                      }}
                    >
                      Aucun événement enregistré pour cette rencontre.
                    </Text>
                  ) : (
                    <View style={{ gap: 7 }}>
                      {timelineEvents.map((ev, idx) => {
                        const isHome = ev.team === 'home';
                        const accent = isHome ? resolvedColors.dom.fond : resolvedColors.ext.fond;
                        const teamShort = isHome ? match.home_team.short : match.away_team.short;
                        return (
                          <View
                            key={`${ev.minute}-${ev.type}-${ev.player}-${idx}`}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              backgroundColor: COLORS.surfaceInset,
                              borderWidth: 1,
                              borderColor: COLORS.borderSubtle,
                              borderRadius: RADIUS.md,
                              paddingHorizontal: 10,
                              paddingVertical: 8,
                            }}
                          >
                            <Text
                              style={[
                                TABULAR_NUMS,
                                {
                                  width: 40,
                                  fontSize: 12,
                                  fontWeight: '700',
                                  color: COLORS.textMuted,
                                },
                              ]}
                            >
                              {ev.minute_label || `${ev.minute}'`}
                            </Text>
                            <View style={{ marginRight: 9 }}>{renderEventIcon(ev.type)}</View>
                            <View style={{ flex: 1, paddingRight: 8 }}>
                              <Text
                                style={{ fontSize: 13.5, fontWeight: '700', color: COLORS.text }}
                                numberOfLines={1}
                              >
                                {ev.player}
                              </Text>
                              {ev.detail ? (
                                <Text
                                  style={{
                                    fontSize: 11.5,
                                    color: COLORS.textMuted,
                                    marginTop: 2,
                                  }}
                                  numberOfLines={2}
                                >
                                  {ev.detail}
                                </Text>
                              ) : null}
                            </View>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Text
                                style={{
                                  fontSize: 11,
                                  fontWeight: '700',
                                  color: COLORS.textSecondary,
                                }}
                              >
                                {teamShort}
                              </Text>
                              <View
                                style={{
                                  width: 9,
                                  height: 9,
                                  borderRadius: 5,
                                  backgroundColor: accent,
                                }}
                              />
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </Card>
              </View>
            )}

            {/* TAB 2: Stats & xG */}
            {activeTab === 'stats' && (
              <View style={{ gap: 14 }}>
                {/* Period switcher + Source badge */}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <FilterChips<StatsPeriod>
                      options={[
                        { key: 'all', label: 'Match' },
                        { key: '1st', label: '1ère MT' },
                        { key: '2nd', label: '2ème MT' },
                      ]}
                      activeKey={statsPeriod}
                      onChange={setStatsPeriod}
                      accentColor={compAccent}
                      contentPaddingHorizontal={0}
                    />
                  </View>

                  {(match.xg_source || match.source) && (
                    <Badge variant="neutral" label={match.xg_source || match.source || ''} />
                  )}
                </View>

                {/* Stats Bars */}
                <Card>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 14,
                      paddingBottom: 9,
                      borderBottomWidth: 1,
                      borderBottomColor: COLORS.borderSubtle,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <View
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: 5,
                          backgroundColor: resolvedColors.dom.fond,
                        }}
                      />
                      <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.text }}>
                        {match.home_team.short || match.home_team.name}
                      </Text>
                    </View>
                    <BarChart3 size={14} color={COLORS.placeholder} />
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.text }}>
                        {match.away_team.short || match.away_team.name}
                      </Text>
                      <View
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: 5,
                          backgroundColor: resolvedColors.ext.fond,
                        }}
                      />
                    </View>
                  </View>

                  {periodStats.length === 0 ? (
                    <Text
                      style={{
                        fontSize: 13,
                        color: COLORS.textMuted,
                        textAlign: 'center',
                        paddingVertical: 20,
                      }}
                    >
                      Statistiques non disponibles pour cette période.
                    </Text>
                  ) : (
                    <View style={{ gap: 14 }}>
                      {periodStats.map((st) => {
                        const total = Math.max(0, st.home) + Math.max(0, st.away);
                        const homePct = total > 0 ? (Math.max(0, st.home) / total) * 100 : 50;
                        const awayPct = 100 - homePct;
                        return (
                          <View key={st.key}>
                            <View
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                marginBottom: 5,
                              }}
                            >
                              <Text
                                style={[
                                  TABULAR_NUMS,
                                  {
                                    fontSize: 13,
                                    fontWeight: '800',
                                    color: COLORS.text,
                                    width: 60,
                                  },
                                ]}
                              >
                                {formatStatValue(st.home, st.key)}
                              </Text>
                              <Text
                                style={{
                                  fontSize: 12,
                                  fontWeight: '600',
                                  color: COLORS.textMuted,
                                  flex: 1,
                                  textAlign: 'center',
                                  paddingHorizontal: 6,
                                }}
                                numberOfLines={1}
                              >
                                {st.label}
                              </Text>
                              <Text
                                style={[
                                  TABULAR_NUMS,
                                  {
                                    fontSize: 13,
                                    fontWeight: '800',
                                    color: COLORS.text,
                                    width: 60,
                                    textAlign: 'right',
                                  },
                                ]}
                              >
                                {formatStatValue(st.away, st.key)}
                              </Text>
                            </View>
                            <View
                              style={{
                                flexDirection: 'row',
                                height: 7,
                                borderRadius: 4,
                                overflow: 'hidden',
                                backgroundColor: COLORS.surfaceElevated,
                                gap: 2,
                              }}
                            >
                              <View
                                style={{
                                  width: `${homePct}%`,
                                  backgroundColor: resolvedColors.dom.fond,
                                  height: '100%',
                                  borderTopLeftRadius: 4,
                                  borderBottomLeftRadius: 4,
                                }}
                              />
                              <View
                                style={{
                                  width: `${awayPct}%`,
                                  backgroundColor: resolvedColors.ext.fond,
                                  height: '100%',
                                  borderTopRightRadius: 4,
                                  borderBottomRightRadius: 4,
                                }}
                              />
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </Card>

                {/* Momentum Bar Chart */}
                {momentumPoints.length > 0 && (
                  <Card>
                    <SectionHeader
                      title="Momentum"
                      accentColor={compAccent}
                      rightSlot={
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            <View
                              style={{
                                width: 8,
                                height: 8,
                                borderRadius: 4,
                                backgroundColor: resolvedColors.dom.fond,
                              }}
                            />
                            <Text style={{ fontSize: 11, color: COLORS.textMuted }}>
                              {match.home_team.short}
                            </Text>
                          </View>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            <View
                              style={{
                                width: 8,
                                height: 8,
                                borderRadius: 4,
                                backgroundColor: resolvedColors.ext.fond,
                              }}
                            />
                            <Text style={{ fontSize: 11, color: COLORS.textMuted }}>
                              {match.away_team.short}
                            </Text>
                          </View>
                        </View>
                      }
                    />

                    {/* Vertical bars centered around 0 */}
                    <View
                      style={{
                        height: 112,
                        justifyContent: 'center',
                        backgroundColor: COLORS.surfaceInset,
                        borderWidth: 1,
                        borderColor: COLORS.border,
                        borderRadius: RADIUS.tile,
                        paddingHorizontal: 8,
                        paddingVertical: 8,
                      }}
                    >
                      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 1 }}>
                        {momentumPoints.map((pt, idx) => {
                          const ratio = Math.min(1, Math.abs(pt.value) / maxMomentumAbs);
                          const barHeight = Math.max(2, Math.round(ratio * 42));
                          const isHomeDom = pt.value >= 0;
                          return (
                            <View
                              key={`${pt.minute}-${idx}`}
                              style={{
                                flex: 1,
                                height: '100%',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <View
                                style={{
                                  flex: 1,
                                  width: '100%',
                                  justifyContent: 'flex-end',
                                  alignItems: 'center',
                                }}
                              >
                                {isHomeDom && pt.value !== 0 && (
                                  <View
                                    style={{
                                      height: barHeight,
                                      backgroundColor: resolvedColors.dom.fond,
                                      width: '100%',
                                      borderTopLeftRadius: 1,
                                      borderTopRightRadius: 1,
                                    }}
                                  />
                                )}
                              </View>
                              <View
                                style={{ height: 1, width: '100%', backgroundColor: COLORS.border }}
                              />
                              <View
                                style={{
                                  flex: 1,
                                  width: '100%',
                                  justifyContent: 'flex-start',
                                  alignItems: 'center',
                                }}
                              >
                                {!isHomeDom && (
                                  <View
                                    style={{
                                      height: barHeight,
                                      backgroundColor: resolvedColors.ext.fond,
                                      width: '100%',
                                      borderBottomLeftRadius: 1,
                                      borderBottomRightRadius: 1,
                                    }}
                                  />
                                )}
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    </View>
                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        marginTop: 5,
                        paddingHorizontal: 4,
                      }}
                    >
                      <Text style={[TABULAR_NUMS, { fontSize: 10, color: COLORS.placeholder }]}>
                        0&apos;
                      </Text>
                      <Text style={[TABULAR_NUMS, { fontSize: 10, color: COLORS.placeholder }]}>
                        45&apos;
                      </Text>
                      <Text style={[TABULAR_NUMS, { fontSize: 10, color: COLORS.placeholder }]}>
                        90&apos;
                      </Text>
                    </View>
                  </Card>
                )}
              </View>
            )}

            {/* TAB 3: Compositions */}
            {activeTab === 'compos' && (
              <View style={{ gap: 12 }}>
                {/* Team selector */}
                <View
                  style={{
                    flexDirection: 'row',
                    backgroundColor: COLORS.surface,
                    borderWidth: 1,
                    borderColor: COLORS.border,
                    borderRadius: RADIUS.tile,
                    padding: 4,
                    gap: 4,
                  }}
                >
                  {(
                    [
                      {
                        side: 'home' as const,
                        label: match.home_team.short || match.home_team.name,
                        formation: match.lineups?.home_formation,
                        color: resolvedColors.dom.fond,
                      },
                      {
                        side: 'away' as const,
                        label: match.away_team.short || match.away_team.name,
                        formation: match.lineups?.away_formation,
                        color: resolvedColors.ext.fond,
                      },
                    ] as const
                  ).map((opt) => {
                    const active = lineupSide === opt.side;
                    return (
                      <TouchableOpacity
                        key={opt.side}
                        onPress={() => {
                          setLineupSide(opt.side);
                          setExpandedPlayerId(null);
                        }}
                        activeOpacity={0.78}
                        style={{
                          flex: 1,
                          paddingVertical: 8,
                          paddingHorizontal: 8,
                          borderRadius: RADIUS.sm,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                          backgroundColor: active ? COLORS.surfaceElevated : 'transparent',
                        }}
                      >
                        <View
                          style={{
                            width: 9,
                            height: 9,
                            borderRadius: 5,
                            backgroundColor: opt.color,
                          }}
                        />
                        <Text
                          style={{
                            fontSize: 12.5,
                            fontWeight: '700',
                            color: active ? COLORS.text : COLORS.textMuted,
                          }}
                          numberOfLines={1}
                        >
                          {opt.label}
                        </Text>
                        {opt.formation ? (
                          <Text
                            style={[
                              TABULAR_NUMS,
                              { fontSize: 11, fontWeight: '700', color: COLORS.primary },
                            ]}
                          >
                            {opt.formation}
                          </Text>
                        ) : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {(() => {
                  const isHome = lineupSide === 'home';
                  const team = isHome ? match.home_team : match.away_team;
                  const formation = isHome
                    ? match.lineups?.home_formation
                    : match.lineups?.away_formation;
                  const coach = isHome ? match.lineups?.home_coach : match.lineups?.away_coach;
                  const starters = isHome
                    ? match.lineups?.home ?? []
                    : match.lineups?.away ?? [];
                  const subs = isHome
                    ? match.lineups?.home_subs ?? []
                    : match.lineups?.away_subs ?? [];

                  if (starters.length === 0 && subs.length === 0) {
                    return (
                      <EmptyState
                        title="Compositions indisponibles"
                        description="Les feuilles de match ne sont pas encore publiées pour cette rencontre."
                      />
                    );
                  }

                  return (
                    <>
                      {(coach || formation) && (
                        <Card
                          compact
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                          }}
                        >
                          <View>
                            <Text
                              style={{
                                fontSize: 10.5,
                                textTransform: 'uppercase',
                                letterSpacing: 0.6,
                                color: COLORS.textMuted,
                                fontWeight: '700',
                              }}
                            >
                              Entraîneur
                            </Text>
                            <Text
                              style={{
                                fontSize: 13.5,
                                fontWeight: '700',
                                color: COLORS.text,
                                marginTop: 2,
                              }}
                            >
                              {coach || 'Non renseigné'}
                            </Text>
                          </View>
                          {formation ? (
                            <Badge label={formation} color={compAccent} />
                          ) : null}
                        </Card>
                      )}

                      <Card>
                        <SectionHeader
                          title={`Titulaires (${starters.length})`}
                          accentColor={compAccent}
                        />
                        {starters.map((p, idx) =>
                          renderLineupRow(p, true, team.name, idx === starters.length - 1),
                        )}
                      </Card>

                      {subs.length > 0 && (
                        <Card>
                          <SectionHeader
                            title={`Remplaçants entrés (${subs.length})`}
                            accentColor={COLORS.textMuted}
                          />
                          {subs.map((p, idx) =>
                            renderLineupRow(p, false, team.name, idx === subs.length - 1),
                          )}
                        </Card>
                      )}
                    </>
                  );
                })()}
              </View>
            )}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
