import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Share,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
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
import { Badge, EmptyState } from '@/ui';

type MatchTab = 'resume' | 'stats' | 'compos';
type StatsPeriod = 'all' | '1st' | '2nd';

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

function getRatingColors(rating: number): { bg: string; text: string; border: string } {
  if (rating >= 8.0) {
    return { bg: 'bg-emerald-500/20', text: 'text-emerald-300', border: 'border-emerald-500/40' };
  }
  if (rating >= 7.0) {
    return { bg: 'bg-sky-500/20', text: 'text-sky-300', border: 'border-sky-500/40' };
  }
  if (rating >= 6.0) {
    return { bg: 'bg-amber-500/20', text: 'text-amber-300', border: 'border-amber-500/40' };
  }
  return { bg: 'bg-rose-500/20', text: 'text-rose-300', border: 'border-rose-500/40' };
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
  if (match.finished || statusUpper === 'FT' || statusUpper === 'FINISHED' || statusUpper === 'AET' || statusUpper === 'PEN') {
    return { label: statusUpper === 'AET' ? 'Terminé (a.p.)' : statusUpper === 'PEN' ? 'Terminé (t.a.b.)' : 'Terminé', variant: 'finished' };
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

  const headerSubtitle = useMemo(() => {
    if (!ctx || !match) return '';
    const round = match.tour_court || match.matchday_short || match.matchday || match.stage || match.round?.name;
    return [ctx.competitionName, round].filter(Boolean).join(' · ');
  }, [ctx, match]);

  const statusBadge = match ? resolveStatusBadge(match) : null;
  const hasScore = match != null && match.home_team.score !== null && match.away_team.score !== null;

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
        <View className="w-6 h-6 rounded-full bg-emerald-500/20 border border-emerald-500/40 items-center justify-center">
          <Text className="text-xs">⚽</Text>
        </View>
      );
    }
    if (t === 'yellow_card') {
      return (
        <View className="w-6 h-6 rounded-full bg-slate-800 items-center justify-center">
          <View className="w-2.5 h-3.5 rounded-[2px] bg-amber-400" />
        </View>
      );
    }
    if (t === 'red_card') {
      return (
        <View className="w-6 h-6 rounded-full bg-slate-800 items-center justify-center">
          <View className="w-2.5 h-3.5 rounded-[2px] bg-rose-500" />
        </View>
      );
    }
    if (t === 'sub') {
      return (
        <View className="w-6 h-6 rounded-full bg-sky-500/15 border border-sky-500/30 items-center justify-center">
          <ArrowUpDown size={12} color="#38BDF8" />
        </View>
      );
    }
    if (t === 'var') {
      return (
        <View className="w-6 h-6 rounded-full bg-purple-500/15 border border-purple-500/30 items-center justify-center">
          <Monitor size={12} color="#C084FC" />
        </View>
      );
    }
    return (
      <View className="w-6 h-6 rounded-full bg-slate-800 items-center justify-center">
        <View className="w-2 h-2 rounded-full bg-slate-400" />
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
      <View className="mt-2 bg-slate-950/90 border border-slate-800 rounded-xl p-3">
        {detail ? (
          <>
            <View className="flex-row flex-wrap items-center gap-2 mb-2.5">
              {detail.pos_fr || detail.pos ? (
                <View className="bg-slate-800 px-2 py-0.5 rounded-md">
                  <Text className="text-xs text-slate-300 font-medium">
                    {detail.pos_fr || detail.pos}
                  </Text>
                </View>
              ) : null}
              {detail.flag ? (
                <Text className="text-xs text-slate-300">
                  {flagCodeToEmoji(detail.flag)} {detail.nationality}
                </Text>
              ) : null}
              {detail.age > 0 ? (
                <Text className="text-xs text-slate-400">{detail.age} ans</Text>
              ) : null}
              <Text className="text-xs text-emerald-400 font-medium">
                {detail.minutes}&apos; jouées
              </Text>
            </View>

            {Array.isArray(detail.factors) && detail.factors.length > 0 && (
              <View className="mb-2.5">
                <Text className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-1.5">
                  Facteurs de note
                </Text>
                <View className="flex-row flex-wrap gap-1.5">
                  {detail.factors.map((f, idx) => (
                    <View
                      key={`${f.label}-${idx}`}
                      className="flex-row items-center bg-slate-900 border border-slate-800 rounded-lg px-2 py-1"
                    >
                      <Text className="text-xs text-slate-300 mr-1.5">{f.label}</Text>
                      <Text
                        className={`text-xs font-bold ${
                          f.value >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {f.value >= 0 ? `+${f.value.toFixed(1)}` : f.value.toFixed(1)}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {statEntries.length > 0 && (
              <View className="mb-3">
                <Text className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-1.5">
                  Statistiques du match
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  {statEntries.map(([k, v]) => (
                    <View
                      key={k}
                      className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 min-w-[82px]"
                    >
                      <Text className="text-[10px] text-slate-400" numberOfLines={1}>
                        {formatPlayerStatLabel(k)}
                      </Text>
                      <Text className="text-sm font-bold text-slate-100">
                        {Number.isInteger(v) ? v : v.toFixed(2)}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </>
        ) : (
          <Text className="text-xs text-slate-400 mb-2.5">
            Statistiques détaillées non disponibles pour ce match.
          </Text>
        )}

        <Pressable
          onPress={() =>
            navigateToPlayer(
              playerId,
              detail?.name || fallbackName,
              detail?.pos_fr || detail?.pos || fallbackPos,
              detail?.flag,
              teamName,
            )
          }
          style={({ pressed }) => (pressed ? { opacity: 0.8 } : undefined)}
          className="flex-row items-center justify-center bg-emerald-500/15 border border-emerald-500/35 rounded-lg py-2 px-3"
        >
          <Text className="text-xs font-semibold text-emerald-300 mr-1.5">
            Voir la fiche joueur
          </Text>
          <ArrowRight size={14} color="#6EE7B7" />
        </Pressable>
      </View>
    );
  };

  const renderLineupRow = (
    item: LineupStarter | LineupSub,
    isStarter: boolean,
    teamName: string,
  ) => {
    const isExpanded = expandedPlayerId === item.id;
    const starter = isStarter ? (item as LineupStarter) : null;
    const sub = !isStarter ? (item as LineupSub) : null;
    const ratingStyle = item.rating !== null ? getRatingColors(item.rating) : null;

    return (
      <View
        key={`${isStarter ? 's' : 'b'}-${item.id}-${item.number}`}
        className="border-b border-slate-800/70 py-2.5"
      >
        <Pressable
          onPress={() => setExpandedPlayerId(isExpanded ? null : item.id)}
          style={({ pressed }) => (pressed ? { opacity: 0.75 } : undefined)}
          className="flex-row items-center justify-between"
        >
          <View className="flex-row items-center flex-1 pr-2">
            <View className="w-7 h-7 rounded-lg bg-slate-800 border border-slate-700/70 items-center justify-center mr-2.5">
              <Text className="text-xs font-bold text-slate-200">{item.number || '—'}</Text>
            </View>
            <View className="flex-1">
              <View className="flex-row items-center flex-wrap gap-1.5">
                <Text className="text-sm font-semibold text-slate-100" numberOfLines={1}>
                  {item.name}
                </Text>
                {starter?.captain && (
                  <View className="bg-amber-500/20 border border-amber-500/40 px-1.5 py-0.5 rounded">
                    <Text className="text-[10px] font-bold text-amber-300">C</Text>
                  </View>
                )}
                {item.potm && (
                  <View className="flex-row items-center bg-emerald-500/20 border border-emerald-500/40 px-1.5 py-0.5 rounded">
                    <Award size={10} color="#6EE7B7" />
                    <Text className="text-[10px] font-bold text-emerald-300 ml-0.5">HDM</Text>
                  </View>
                )}
              </View>
              <View className="flex-row items-center gap-2 mt-0.5">
                {starter?.pos ? (
                  <Text className="text-xs text-slate-400">{starter.pos}</Text>
                ) : null}
                {starter?.subbed_out ? (
                  <Text className="text-xs text-rose-400">↓ {starter.subbed_out}</Text>
                ) : null}
                {sub?.minute ? (
                  <Text className="text-xs text-emerald-400">↑ {sub.minute}</Text>
                ) : null}
              </View>
            </View>
          </View>

          <View className="flex-row items-center gap-2">
            {ratingStyle && item.rating !== null && (
              <View className={`px-2 py-0.5 rounded-md border ${ratingStyle.bg} ${ratingStyle.border}`}>
                <Text className={`text-xs font-bold ${ratingStyle.text}`}>
                  {item.rating.toFixed(1)}
                </Text>
              </View>
            )}
            {isExpanded ? (
              <ChevronUp size={16} color="#94A3B8" />
            ) : (
              <ChevronDown size={16} color="#64748B" />
            )}
          </View>
        </Pressable>

        {isExpanded && renderPlayerDrawer(item.id, item.name, starter?.pos, teamName)}
      </View>
    );
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-950">
      {/* Top bar */}
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-slate-800/80 bg-slate-950">
        <Pressable
          onPress={handleBack}
          style={({ pressed }) => (pressed ? { opacity: 0.7 } : undefined)}
          className="w-9 h-9 rounded-full bg-slate-900 border border-slate-800 items-center justify-center"
          accessibilityRole="button"
          accessibilityLabel="Retour"
        >
          <ArrowLeft size={18} color="#F8FAFC" />
        </Pressable>

        <View className="flex-1 mx-3 items-center">
          <Text className="text-xs font-semibold text-emerald-400 uppercase tracking-wider" numberOfLines={1}>
            {ctx?.competitionName || 'Fiche Match'}
          </Text>
          {headerSubtitle.includes('·') && (
            <Text className="text-xs text-slate-400 mt-0.5" numberOfLines={1}>
              {headerSubtitle.split('·').slice(1).join('·').trim()}
            </Text>
          )}
        </View>

        <Pressable
          onPress={() => void handleShare()}
          style={({ pressed }) => (pressed ? { opacity: 0.7 } : undefined)}
          className="w-9 h-9 rounded-full bg-slate-900 border border-slate-800 items-center justify-center"
          accessibilityRole="button"
          accessibilityLabel="Partager le match"
        >
          <Share2 size={16} color="#F8FAFC" />
        </Pressable>
      </View>

      {matchQuery.isLoading ? (
        <View className="flex-1 items-center justify-center p-8">
          <ActivityIndicator size="large" color="#10B981" />
          <Text className="text-sm text-slate-400 mt-3">Chargement de la fiche match...</Text>
        </View>
      ) : !match || !ctx ? (
        <View className="flex-1 justify-center p-5">
          <EmptyState
            title="Match introuvable"
            description="Impossible de charger les données de cette rencontre. Vérifiez votre connexion ou réessayez."
            actionLabel="Réessayer"
            onAction={() => void matchQuery.refetch()}
          />
        </View>
      ) : (
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Scoreboard Hero Card */}
          <View className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden mb-4">
            {/* Dual team color top bar */}
            <View className="flex-row h-1.5 w-full">
              <View style={{ backgroundColor: resolvedColors.dom.fond }} className="flex-1" />
              <View style={{ backgroundColor: resolvedColors.ext.fond }} className="flex-1" />
            </View>

            <View className="p-4">
              {/* Status & Date */}
              <View className="flex-row items-center justify-between mb-4">
                <View className="flex-row items-center gap-1.5">
                  <Calendar size={13} color="#94A3B8" />
                  <Text className="text-xs text-slate-400">
                    {formatDateFr(match.date || ctx.date)}
                    {match.kickoff ? ` · ${match.kickoff}` : ''}
                  </Text>
                </View>
                {statusBadge && <Badge variant={statusBadge.variant} label={statusBadge.label} />}
              </View>

              {/* Teams & Score */}
              <View className="flex-row items-center justify-between">
                {/* Home team */}
                <Pressable
                  onPress={() => navigateToTeam(match.home_team)}
                  style={({ pressed }) => (pressed ? { opacity: 0.75 } : undefined)}
                  className="flex-1 items-center px-1"
                >
                  <TeamBadge
                    name={match.home_team.name}
                    shortName={match.home_team.short}
                    logo={match.home_team.logo}
                    color={resolvedColors.dom.fond}
                    textColor={resolvedColors.dom.texte}
                    borderColor={resolvedColors.dom.bord}
                    size={54}
                    isFrench={match.home_team.is_french}
                  />
                  <Text
                    className="text-sm font-bold text-slate-100 text-center mt-2"
                    numberOfLines={2}
                  >
                    {match.home_team.name}
                  </Text>
                </Pressable>

                {/* Center Score */}
                <View className="items-center justify-center px-3 min-w-[100px]">
                  {hideSpoiler && hasScore ? (
                    <View className="items-center">
                      <View className="bg-amber-500/15 border border-amber-500/40 rounded-xl px-3 py-1.5 mb-2">
                        <Text className="text-base font-bold text-amber-300 tracking-widest">
                          • - •
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => setSpoilerRevealed(true)}
                        className="flex-row items-center bg-slate-800 border border-slate-700 rounded-full px-2.5 py-1"
                      >
                        <Eye size={12} color="#10B981" />
                        <Text className="text-[11px] font-semibold text-emerald-400 ml-1">
                          Révéler le score
                        </Text>
                      </Pressable>
                    </View>
                  ) : hasScore ? (
                    <View className="items-center">
                      <View className="flex-row items-center gap-2">
                        <Text className="text-3xl font-extrabold text-white">
                          {match.home_team.score}
                        </Text>
                        <Text className="text-xl font-bold text-slate-600">-</Text>
                        <Text className="text-3xl font-extrabold text-white">
                          {match.away_team.score}
                        </Text>
                      </View>
                      {match.penalties ? (
                        <Text className="text-xs font-semibold text-amber-300 mt-1">
                          t.a.b. {match.penalties}
                        </Text>
                      ) : null}
                      {globalSpoilerHidden && spoilerRevealed && (
                        <Pressable
                          onPress={() => setSpoilerRevealed(false)}
                          className="flex-row items-center mt-1.5"
                        >
                          <EyeOff size={11} color="#94A3B8" />
                          <Text className="text-[10px] text-slate-400 ml-1">Masquer</Text>
                        </Pressable>
                      )}
                    </View>
                  ) : (
                    <Text className="text-lg font-bold text-slate-400">
                      {match.kickoff || 'vs'}
                    </Text>
                  )}
                </View>

                {/* Away team */}
                <Pressable
                  onPress={() => navigateToTeam(match.away_team)}
                  style={({ pressed }) => (pressed ? { opacity: 0.75 } : undefined)}
                  className="flex-1 items-center px-1"
                >
                  <TeamBadge
                    name={match.away_team.name}
                    shortName={match.away_team.short}
                    logo={match.away_team.logo}
                    color={resolvedColors.ext.fond}
                    textColor={resolvedColors.ext.texte}
                    borderColor={resolvedColors.ext.bord}
                    size={54}
                    isFrench={match.away_team.is_french}
                  />
                  <Text
                    className="text-sm font-bold text-slate-100 text-center mt-2"
                    numberOfLines={2}
                  >
                    {match.away_team.name}
                  </Text>
                </Pressable>
              </View>

              {/* Venue & Attendance */}
              {(match.venue || formatAttendance(match.attendance)) && (
                <View className="flex-row flex-wrap items-center justify-center gap-3 mt-4 pt-3 border-t border-slate-800/80">
                  {match.venue ? (
                    <View className="flex-row items-center gap-1">
                      <MapPin size={12} color="#64748B" />
                      <Text className="text-xs text-slate-400" numberOfLines={1}>
                        {match.venue}
                      </Text>
                    </View>
                  ) : null}
                  {formatAttendance(match.attendance) ? (
                    <View className="flex-row items-center gap-1">
                      <Users size={12} color="#64748B" />
                      <Text className="text-xs text-slate-400">
                        {formatAttendance(match.attendance)}
                      </Text>
                    </View>
                  ) : null}
                </View>
              )}
            </View>
          </View>

          {/* 3 Internal Tabs */}
          <View className="flex-row bg-slate-900 border border-slate-800 rounded-xl p-1 mb-4">
            {(
              [
                { key: 'resume', label: 'Résumé & Timeline' },
                { key: 'stats', label: 'Stats & xG' },
                { key: 'compos', label: 'Compositions' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setActiveTab(tab.key)}
                  className={`flex-1 py-2 px-2 rounded-lg items-center ${
                    active ? 'bg-emerald-500/20 border border-emerald-500/40' : ''
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      active ? 'text-emerald-300' : 'text-slate-400'
                    }`}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* TAB 1: Résumé & Timeline */}
          {activeTab === 'resume' && (
            <View className="gap-4">
              {/* AI Summary */}
              {ctx.frenchFocus?.ai_summary ? (
                <View className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                  <View className="flex-row items-center justify-between mb-2.5">
                    <View className="flex-row items-center gap-1.5">
                      <Sparkles size={15} color="#10B981" />
                      <Text className="text-sm font-bold text-slate-100">Résumé du match</Text>
                    </View>
                    <View className="bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                      <Text className="text-[11px] font-semibold text-emerald-300">
                        {ctx.frenchFocus.summary_source?.toLowerCase().includes('gemini')
                          ? 'IA Gemini'
                          : 'Résumé officiel'}
                      </Text>
                    </View>
                  </View>

                  {hideSpoiler ? (
                    <Pressable
                      onPress={() => setSpoilerRevealed(true)}
                      className="bg-slate-950/80 border border-amber-500/30 rounded-xl p-4 items-center"
                    >
                      <Eye size={18} color="#F59E0B" />
                      <Text className="text-xs font-semibold text-amber-300 mt-1.5">
                        Résumé masqué (mode anti-spoiler)
                      </Text>
                      <Text className="text-[11px] text-slate-400 mt-0.5">
                        Appuyez pour révéler le score et le résumé
                      </Text>
                    </Pressable>
                  ) : (
                    <Text className="text-sm text-slate-300 leading-6">
                      {ctx.frenchFocus.ai_summary}
                    </Text>
                  )}
                </View>
              ) : null}

              {/* Player of the Match */}
              {match.player_of_match ? (
                <View className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-4 flex-row items-center">
                  <View className="w-10 h-10 rounded-full bg-emerald-500/15 border border-emerald-500/40 items-center justify-center mr-3">
                    <Award size={20} color="#10B981" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-[11px] uppercase tracking-wider text-emerald-400 font-semibold">
                      Homme du match
                    </Text>
                    <Text className="text-base font-bold text-slate-100 mt-0.5">
                      {hideSpoiler ? 'Masqué (anti-spoiler)' : match.player_of_match}
                    </Text>
                  </View>
                </View>
              ) : null}

              {/* Timeline */}
              <View className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <Text className="text-sm font-bold text-slate-100 mb-3">
                  Fil du match ({timelineEvents.length})
                </Text>

                {hideSpoiler ? (
                  <Pressable
                    onPress={() => setSpoilerRevealed(true)}
                    className="bg-slate-950/80 border border-amber-500/30 rounded-xl p-5 items-center"
                  >
                    <Eye size={20} color="#F59E0B" />
                    <Text className="text-sm font-semibold text-amber-300 mt-2">
                      Chronologie masquée
                    </Text>
                    <Text className="text-xs text-slate-400 mt-1 text-center">
                      Appuyez pour révéler le score et les événements du match.
                    </Text>
                  </Pressable>
                ) : timelineEvents.length === 0 ? (
                  <Text className="text-sm text-slate-400 text-center py-4">
                    Aucun événement enregistré pour cette rencontre.
                  </Text>
                ) : (
                  <View className="gap-2.5">
                    {timelineEvents.map((ev, idx) => {
                      const isHome = ev.team === 'home';
                      const accent = isHome ? resolvedColors.dom.fond : resolvedColors.ext.fond;
                      const teamShort = isHome ? match.home_team.short : match.away_team.short;
                      return (
                        <View
                          key={`${ev.minute}-${ev.type}-${ev.player}-${idx}`}
                          className="flex-row items-center bg-slate-950/70 border border-slate-800/80 rounded-xl px-3 py-2.5"
                        >
                          <Text className="w-11 text-xs font-bold text-slate-400">
                            {ev.minute_label || `${ev.minute}'`}
                          </Text>
                          <View className="mr-2.5">{renderEventIcon(ev.type)}</View>
                          <View className="flex-1 pr-2">
                            <Text className="text-sm font-semibold text-slate-100" numberOfLines={1}>
                              {ev.player}
                            </Text>
                            {ev.detail ? (
                              <Text className="text-xs text-slate-400 mt-0.5" numberOfLines={2}>
                                {ev.detail}
                              </Text>
                            ) : null}
                          </View>
                          <View className="flex-row items-center gap-1.5">
                            <Text className="text-[11px] font-semibold text-slate-400">
                              {teamShort}
                            </Text>
                            <View
                              style={{ backgroundColor: accent }}
                              className="w-2.5 h-2.5 rounded-full"
                            />
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            </View>
          )}

          {/* TAB 2: Stats & xG */}
          {activeTab === 'stats' && (
            <View className="gap-4">
              {/* Period switcher + Source badge */}
              <View className="flex-row items-center justify-between gap-2">
                <View className="flex-row bg-slate-900 border border-slate-800 rounded-xl p-1 flex-1">
                  {(
                    [
                      { key: 'all', label: 'Match' },
                      { key: '1st', label: '1ère MT' },
                      { key: '2nd', label: '2ème MT' },
                    ] as const
                  ).map((p) => {
                    const active = statsPeriod === p.key;
                    return (
                      <Pressable
                        key={p.key}
                        onPress={() => setStatsPeriod(p.key)}
                        className={`flex-1 py-1.5 rounded-lg items-center ${
                          active ? 'bg-slate-800' : ''
                        }`}
                      >
                        <Text
                          className={`text-xs font-semibold ${
                            active ? 'text-emerald-400' : 'text-slate-400'
                          }`}
                        >
                          {p.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {(match.xg_source || match.source) && (
                  <View className="bg-slate-900 border border-slate-800 px-2.5 py-2 rounded-xl">
                    <Text className="text-[11px] font-semibold text-slate-300">
                      {match.xg_source || match.source}
                    </Text>
                  </View>
                )}
              </View>

              {/* Stats Bars */}
              <View className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <View className="flex-row items-center justify-between mb-4 pb-2 border-b border-slate-800/80">
                  <View className="flex-row items-center gap-1.5">
                    <View
                      style={{ backgroundColor: resolvedColors.dom.fond }}
                      className="w-2.5 h-2.5 rounded-full"
                    />
                    <Text className="text-xs font-bold text-slate-200">
                      {match.home_team.short || match.home_team.name}
                    </Text>
                  </View>
                  <BarChart3 size={14} color="#64748B" />
                  <View className="flex-row items-center gap-1.5">
                    <Text className="text-xs font-bold text-slate-200">
                      {match.away_team.short || match.away_team.name}
                    </Text>
                    <View
                      style={{ backgroundColor: resolvedColors.ext.fond }}
                      className="w-2.5 h-2.5 rounded-full"
                    />
                  </View>
                </View>

                {periodStats.length === 0 ? (
                  <Text className="text-sm text-slate-400 text-center py-6">
                    Statistiques non disponibles pour cette période.
                  </Text>
                ) : (
                  <View className="gap-4">
                    {periodStats.map((st) => {
                      const total = Math.max(0, st.home) + Math.max(0, st.away);
                      const homePct = total > 0 ? (Math.max(0, st.home) / total) * 100 : 50;
                      const awayPct = 100 - homePct;
                      return (
                        <View key={st.key}>
                          <View className="flex-row items-center justify-between mb-1.5">
                            <Text className="text-sm font-bold text-slate-100 w-16">
                              {formatStatValue(st.home, st.key)}
                            </Text>
                            <Text
                              className="text-xs font-medium text-slate-400 flex-1 text-center px-2"
                              numberOfLines={1}
                            >
                              {st.label}
                            </Text>
                            <Text className="text-sm font-bold text-slate-100 w-16 text-right">
                              {formatStatValue(st.away, st.key)}
                            </Text>
                          </View>
                          <View className="flex-row h-2 rounded-full overflow-hidden bg-slate-800 gap-0.5">
                            <View
                              style={{
                                width: `${homePct}%`,
                                backgroundColor: resolvedColors.dom.fond,
                              }}
                              className="h-full rounded-l-full"
                            />
                            <View
                              style={{
                                width: `${awayPct}%`,
                                backgroundColor: resolvedColors.ext.fond,
                              }}
                              className="h-full rounded-r-full"
                            />
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>

              {/* Momentum Bar Chart */}
              {momentumPoints.length > 0 && (
                <View className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                  <View className="flex-row items-center justify-between mb-3">
                    <Text className="text-sm font-bold text-slate-100">Momentum</Text>
                    <View className="flex-row items-center gap-3">
                      <View className="flex-row items-center gap-1">
                        <View
                          style={{ backgroundColor: resolvedColors.dom.fond }}
                          className="w-2 h-2 rounded-full"
                        />
                        <Text className="text-[11px] text-slate-400">{match.home_team.short}</Text>
                      </View>
                      <View className="flex-row items-center gap-1">
                        <View
                          style={{ backgroundColor: resolvedColors.ext.fond }}
                          className="w-2 h-2 rounded-full"
                        />
                        <Text className="text-[11px] text-slate-400">{match.away_team.short}</Text>
                      </View>
                    </View>
                  </View>

                  {/* Vertical bars centered around 0 */}
                  <View className="h-28 justify-center bg-slate-950/70 border border-slate-800/80 rounded-xl px-2 py-2">
                    <View className="flex-1 flex-row items-center gap-[1px]">
                      {momentumPoints.map((pt, idx) => {
                        const ratio = Math.min(1, Math.abs(pt.value) / maxMomentumAbs);
                        const barHeight = Math.max(2, Math.round(ratio * 42));
                        const isHomeDom = pt.value >= 0;
                        return (
                          <View
                            key={`${pt.minute}-${idx}`}
                            className="flex-1 h-full items-center justify-center"
                          >
                            {/* Top half (Home) */}
                            <View className="flex-1 w-full justify-end items-center">
                              {isHomeDom && pt.value !== 0 && (
                                <View
                                  style={{
                                    height: barHeight,
                                    backgroundColor: resolvedColors.dom.fond,
                                  }}
                                  className="w-full rounded-t-[1px]"
                                />
                              )}
                            </View>
                            {/* Zero baseline */}
                            <View className="h-[1px] w-full bg-slate-700" />
                            {/* Bottom half (Away) */}
                            <View className="flex-1 w-full justify-start items-center">
                              {!isHomeDom && (
                                <View
                                  style={{
                                    height: barHeight,
                                    backgroundColor: resolvedColors.ext.fond,
                                  }}
                                  className="w-full rounded-b-[1px]"
                                />
                              )}
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  </View>
                  <View className="flex-row justify-between mt-1.5 px-1">
                    <Text className="text-[10px] text-slate-500">0&apos;</Text>
                    <Text className="text-[10px] text-slate-500">45&apos;</Text>
                    <Text className="text-[10px] text-slate-500">90&apos;</Text>
                  </View>
                </View>
              )}
            </View>
          )}

          {/* TAB 3: Compositions */}
          {activeTab === 'compos' && (
            <View className="gap-4">
              {/* Team selector */}
              <View className="flex-row bg-slate-900 border border-slate-800 rounded-xl p-1">
                <Pressable
                  onPress={() => {
                    setLineupSide('home');
                    setExpandedPlayerId(null);
                  }}
                  className={`flex-1 py-2 px-2 rounded-lg flex-row items-center justify-center gap-1.5 ${
                    lineupSide === 'home' ? 'bg-slate-800' : ''
                  }`}
                >
                  <View
                    style={{ backgroundColor: resolvedColors.dom.fond }}
                    className="w-2.5 h-2.5 rounded-full"
                  />
                  <Text
                    className={`text-xs font-semibold ${
                      lineupSide === 'home' ? 'text-white' : 'text-slate-400'
                    }`}
                    numberOfLines={1}
                  >
                    {match.home_team.short || match.home_team.name}
                  </Text>
                  {match.lineups?.home_formation ? (
                    <Text className="text-[11px] text-emerald-400 font-semibold">
                      {match.lineups.home_formation}
                    </Text>
                  ) : null}
                </Pressable>

                <Pressable
                  onPress={() => {
                    setLineupSide('away');
                    setExpandedPlayerId(null);
                  }}
                  className={`flex-1 py-2 px-2 rounded-lg flex-row items-center justify-center gap-1.5 ${
                    lineupSide === 'away' ? 'bg-slate-800' : ''
                  }`}
                >
                  <View
                    style={{ backgroundColor: resolvedColors.ext.fond }}
                    className="w-2.5 h-2.5 rounded-full"
                  />
                  <Text
                    className={`text-xs font-semibold ${
                      lineupSide === 'away' ? 'text-white' : 'text-slate-400'
                    }`}
                    numberOfLines={1}
                  >
                    {match.away_team.short || match.away_team.name}
                  </Text>
                  {match.lineups?.away_formation ? (
                    <Text className="text-[11px] text-emerald-400 font-semibold">
                      {match.lineups.away_formation}
                    </Text>
                  ) : null}
                </Pressable>
              </View>

              {(() => {
                const isHome = lineupSide === 'home';
                const team = isHome ? match.home_team : match.away_team;
                const formation = isHome
                  ? match.lineups?.home_formation
                  : match.lineups?.away_formation;
                const coach = isHome ? match.lineups?.home_coach : match.lineups?.away_coach;
                const starters = isHome ? match.lineups?.home ?? [] : match.lineups?.away ?? [];
                const subs = isHome ? match.lineups?.home_subs ?? [] : match.lineups?.away_subs ?? [];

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
                    {/* Coach & Formation header */}
                    {(coach || formation) && (
                      <View className="bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 flex-row items-center justify-between">
                        <View>
                          <Text className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
                            Entraîneur
                          </Text>
                          <Text className="text-sm font-semibold text-slate-200 mt-0.5">
                            {coach || 'Non renseigné'}
                          </Text>
                        </View>
                        {formation ? (
                          <View className="bg-emerald-500/15 border border-emerald-500/35 px-3 py-1 rounded-lg">
                            <Text className="text-xs font-bold text-emerald-300">{formation}</Text>
                          </View>
                        ) : null}
                      </View>
                    )}

                    {/* Starters */}
                    <View className="bg-slate-900 border border-slate-800 rounded-2xl px-4 py-3">
                      <Text className="text-xs uppercase tracking-wider text-emerald-400 font-bold mb-1">
                        Titulaires ({starters.length})
                      </Text>
                      {starters.map((p) => renderLineupRow(p, true, team.name))}
                    </View>

                    {/* Substitutes */}
                    {subs.length > 0 && (
                      <View className="bg-slate-900 border border-slate-800 rounded-2xl px-4 py-3">
                        <Text className="text-xs uppercase tracking-wider text-slate-400 font-bold mb-1">
                          Remplaçants entrés ({subs.length})
                        </Text>
                        {subs.map((p) => renderLineupRow(p, false, team.name))}
                      </View>
                    )}
                  </>
                );
              })()}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
