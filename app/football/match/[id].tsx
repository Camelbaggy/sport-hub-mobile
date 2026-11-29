import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronLeft,
  Eye,
  EyeOff,
  Share2,
  X,
} from 'lucide-react-native';

import {
  buildMatchDeepLink,
  fetchEuropeClubsIndex,
  findMatchByContext,
  flagCodeToEmoji,
} from '@/portals/football/api';
import { resolveMatchColors } from '@/portals/football/colors';
import {
  FootballPitch,
  MatchMomentumChart,
  MatchStatsSection,
  TeamBadge,
} from '@/portals/football/components';
import type {
  FootballMatch,
  FootballSourceKind,
  MatchEvent,
  MatchPlayerDetail,
  MatchTeam,
} from '@/portals/football/types';
import { usePreferences } from '@/store';
import {
  COLORS,
  EmptyState,
  RADIUS,
  ScorePill,
  TabsBar,
  TABULAR_NUMS,
} from '@/ui';

type MatchTab = 'events' | 'compos' | 'stats';

interface SelectedPlayerState {
  id?: string | null;
  name: string;
  side: 'home' | 'away';
}

const MATCH_TABS: Array<{ key: MatchTab; label: string }> = [
  { key: 'events', label: 'Déroulé' },
  { key: 'compos', label: 'Compos' },
  { key: 'stats', label: 'Stats' },
];

const EVENT_ICON_MAP: Record<string, string> = {
  goal: '⚽',
  yellow_card: '🟨',
  red_card: '🟥',
  sub: '🔄',
  var: '📺',
};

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
  const monthIdx = Number(m) - 1;
  const monthLabel = months[monthIdx] ?? m;
  return `${Number(d)} ${monthLabel} ${y}`;
}

function formatAttendance(attendance: number | null | undefined): string | null {
  if (!attendance || attendance <= 0) return null;
  return `${attendance.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f')} spectateurs`;
}

function getRatingColors(rating: number): { bg: string; fg: string } {
  if (rating >= 8) return { bg: '#38BDF8', fg: '#0B0F17' };
  if (rating >= 7) return { bg: '#22C55E', fg: '#0B0F17' };
  if (rating >= 6) return { bg: '#EAB308', fg: '#0B0F17' };
  if (rating >= 5) return { bg: '#F97316', fg: '#0B0F17' };
  return { bg: '#EF4444', fg: '#FFFFFF' };
}

function formatPlayerStatLabel(key: string): string {
  const labels: Record<string, string> = {
    goals: 'Buts',
    buts: 'Buts',
    assists: 'Passes déc.',
    passes_decisives: 'Passes déc.',
    attempts: 'Tirs',
    shots: 'Tirs',
    tirs: 'Tirs',
    attempts_on_target: 'Tirs cadrés',
    shots_on_target: 'Tirs cadrés',
    tirs_cadres: 'Tirs cadrés',
    xg: 'xG',
    xgot: 'xGOT',
    xa: 'xA',
    big_chances_created: 'Grosses occ. créées',
    big_chances_missed: 'Grosses occ. manquées',
    passes: 'Passes',
    passes_completed: 'Passes réussies',
    passes_attempted: 'Passes tentées',
    passes_accuracy: 'Précision (%)',
    passes_completed_forward: 'Passes vers l’avant',
    delivery_into_penalty_area: 'Passes surface',
    passes_reussies: 'Passes réussies',
    passes_cles: 'Passes clés',
    key_passes: 'Passes clés',
    progressive_carries: 'Conduites prog.',
    recovered_ball: 'Ballons récupérés',
    tackles: 'Tacles',
    tackles_won: 'Tacles gagnés',
    tacles: 'Tacles',
    clearance_completed: 'Dégagements',
    interceptions: 'Interceptions',
    duels_won: 'Duels gagnés',
    duels_gagnes: 'Duels gagnés',
    aerials_won: 'Duels aériens',
    lost_balls: 'Pertes de balle',
    saves: 'Arrêts',
    arrets: 'Arrêts',
    goals_conceded: 'Buts encaissés',
    goals_prevented: 'Buts évités',
    fouls: 'Fautes',
    fouls_committed: 'Fautes commises',
    fouls_suffered: 'Fautes obtenues',
    fautes: 'Fautes',
    touches: 'Ballons touchés',
    ballons: 'Ballons',
    dribbles: 'Dribbles',
    dribbling_successful: 'Dribbles réussis',
    cross_completed: 'Centres réussis',
    offsides: 'Hors-jeu',
    distance_covered: 'Distance (km)',
    top_speed: 'Vitesse max (km/h)',
    sprints: 'Sprints',
    yellow_cards: 'Cartons jaunes',
    red_cards: 'Cartons rouges',
  };
  return labels[key.toLowerCase()] ?? key.replace(/_/g, ' ');
}

function formatPlayerStatValue(key: string, val: number): string {
  const k = key.toLowerCase();
  if (k === 'xg' || k === 'xgot' || k === 'xa') {
    return val.toFixed(2).replace('.', ',');
  }
  if (k.includes('accuracy') || k.includes('ratio')) {
    return `${Math.round(val)}%`;
  }
  if (Number.isInteger(val)) {
    return String(val);
  }
  return val.toFixed(1).replace(/\.0$/, '').replace('.', ',');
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

function resolveStatusInfo(match: FootballMatch): {
  label: string;
  isLive: boolean;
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
      isLive: false,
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
    return {
      label: statusUpper === 'HT' ? 'Mi-temps' : match.status,
      isLive: true,
    };
  }
  return {
    label: match.kickoff || match.status || 'À venir',
    isLive: false,
  };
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
  const isFootballSpoilerFree = isSpoilerHidden('football');
  const [spoilerRevealed, setSpoilerRevealed] = useState(false);
  const spoilerHidden = isFootballSpoilerFree && !spoilerRevealed;

  const [activeTab, setActiveTab] = useState<MatchTab>('events');
  const [selectedPlayer, setSelectedPlayer] = useState<SelectedPlayerState | null>(null);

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

  const statusInfo = useMemo(
    () => (match ? resolveStatusInfo(match) : { label: '', isLive: false }),
    [match],
  );

  const hasScore =
    match != null && match.home_team.score !== null && match.away_team.score !== null;

  const topMetaLine = useMemo(() => {
    if (!match || !ctx) return 'Fiche Match';
    const round =
      match.tour_court ||
      match.matchday_short ||
      match.matchday ||
      match.stage ||
      match.round?.name ||
      '';
    const datePart = formatDateFr(match.date || ctx.date);
    const dateTime = [datePart, match.kickoff].filter(Boolean).join(' ');
    return [ctx.competitionName, round, dateTime, statusInfo.label]
      .filter(Boolean)
      .join(' · ');
  }, [match, ctx, statusInfo.label]);

  const eventsMetaNote = useMemo(() => {
    if (!match) return '';
    const parts: string[] = [];
    if (match.venue) parts.push(`🏟️ ${match.venue}`);
    const att = formatAttendance(match.attendance);
    if (att) parts.push(att);
    if (!spoilerHidden) {
      if (match.player_of_match) {
        parts.push(`⭐ Homme du match : ${match.player_of_match}`);
      }
      if (match.penalties) {
        parts.push(`Tirs au but : ${match.penalties}`);
      }
    }
    return parts.join(' · ');
  }, [match, spoilerHidden]);

  const aiSummary = useMemo(() => {
    if (!match) return '';
    const matchWithSummary = match as FootballMatch & { ai_summary?: string };
    return (matchWithSummary.ai_summary || ctx?.frenchFocus?.ai_summary || '').trim();
  }, [match, ctx]);

  const hasLineups = Boolean(
    match?.lineups &&
      ((match.lineups.home?.length ?? 0) > 0 || (match.lineups.away?.length ?? 0) > 0),
  );

  const hasOpta = useMemo(
    () => Boolean(match?.stats?.all?.some((s) => s.key.includes('xg'))),
    [match],
  );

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

  const isInternationalSource = (ctx?.source ?? source) === 'international';

  const navigateToTeam = (team: MatchTeam) => {
    const countryTrimmed = team.country?.trim() ?? '';
    const isSelection =
      isInternationalSource &&
      !team.id.toLowerCase().startsWith('espn-') &&
      countryTrimmed.length === 3;

    if (isSelection) {
      router.push(`/football/selection/${encodeURIComponent(countryTrimmed.toUpperCase())}`);
    } else if (!isInternationalSource && team.id) {
      router.push(`/football/club/${encodeURIComponent(team.id)}`);
    }
  };

  const handleSelectPlayer = (
    playerId: string | null | undefined,
    playerName: string,
    side: 'home' | 'away',
  ) => {
    if (!playerName && !playerId) return;
    setSelectedPlayer({ id: playerId, name: playerName, side });
  };

  const navigateToPlayerProfile = (
    playerId: string,
    playerName: string,
    pos?: string,
    flag?: string,
    teamName?: string,
  ) => {
    setSelectedPlayer(null);
    const query: string[] = [];
    if (playerName) query.push(`name=${encodeURIComponent(playerName)}`);
    if (pos) query.push(`pos=${encodeURIComponent(pos)}`);
    if (flag) query.push(`flag=${encodeURIComponent(flag)}`);
    if (teamName) query.push(`team=${encodeURIComponent(teamName)}`);
    const qs = query.length > 0 ? `?${query.join('&')}` : '';
    router.push(`/football/player/${encodeURIComponent(playerId)}${qs}`);
  };

  const selectedPlayerDetail: MatchPlayerDetail | undefined = useMemo(() => {
    if (!selectedPlayer || !match?.players) return undefined;
    if (selectedPlayer.id && match.players[selectedPlayer.id]) {
      return match.players[selectedPlayer.id];
    }
    const targetName = selectedPlayer.name.trim().toLowerCase();
    if (!targetName) return undefined;
    return Object.values(match.players).find(
      (p) =>
        p.name.trim().toLowerCase() === targetName ||
        p.short?.trim().toLowerCase() === targetName,
    );
  }, [selectedPlayer, match]);

  const selectedPlayerTeam: MatchTeam | undefined = useMemo(() => {
    if (!match || !selectedPlayer) return undefined;
    const side = selectedPlayerDetail?.team ?? selectedPlayer.side;
    return side === 'away' ? match.away_team : match.home_team;
  }, [match, selectedPlayer, selectedPlayerDetail]);

  const selectedPlayerFactors = useMemo(() => {
    if (!selectedPlayerDetail) return [];
    const ext = selectedPlayerDetail as MatchPlayerDetail & {
      rating_factors?: Array<{ label: string; value: number }>;
    };
    const list = ext.rating_factors ?? selectedPlayerDetail.factors;
    return Array.isArray(list) ? list : [];
  }, [selectedPlayerDetail]);

  const selectedPlayerStats = useMemo(() => {
    if (!selectedPlayerDetail?.stats) return [];
    return Object.entries(selectedPlayerDetail.stats).filter(
      ([, v]) => typeof v === 'number' && Number.isFinite(v) && v !== 0,
    );
  }, [selectedPlayerDetail]);

  const scoreValue = hasScore
    ? `${match.home_team.score} - ${match.away_team.score}`
    : match?.kickoff || 'vs';

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      {/* Sticky Top Bar (always pinned outside ScrollView) */}
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={handleBack}
          activeOpacity={0.78}
          hitSlop={8}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel="Retour"
        >
          <ChevronLeft size={20} color={COLORS.text} />
        </TouchableOpacity>

        <Text style={styles.topMetaText} numberOfLines={1}>
          {topMetaLine}
        </Text>

        <View style={styles.topBarActions}>
          {isFootballSpoilerFree && (
            <TouchableOpacity
              onPress={() => setSpoilerRevealed((prev) => !prev)}
              activeOpacity={0.78}
              hitSlop={6}
              style={[
                styles.spoilerToggleBtn,
                spoilerHidden ? styles.spoilerToggleActive : null,
              ]}
              accessibilityRole="button"
              accessibilityLabel={
                spoilerHidden ? 'Révéler le score' : 'Masquer le score'
              }
            >
              {spoilerHidden ? (
                <Eye size={14} color={COLORS.warnText} />
              ) : (
                <EyeOff size={14} color={COLORS.textMuted} />
              )}
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={() => void handleShare()}
            activeOpacity={0.78}
            hitSlop={8}
            style={styles.iconBtn}
            accessibilityRole="button"
            accessibilityLabel="Partager le match"
          >
            <Share2 size={16} color={COLORS.text} />
          </TouchableOpacity>
        </View>
      </View>

      {matchQuery.isLoading ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Chargement de la fiche match...</Text>
        </View>
      ) : !match || !ctx ? (
        <View style={styles.errorWrap}>
          <EmptyState
            title="Match introuvable"
            description="Impossible de charger les données de cette rencontre. Vérifiez votre connexion ou réessayez."
            actionLabel="Réessayer"
            onAction={() => void matchQuery.refetch()}
          />
        </View>
      ) : (
        <>
          {/* Sticky Centered .fr-scoreline */}
          <View style={styles.scorelineBox}>
            <TouchableOpacity
              onPress={() => navigateToTeam(match.home_team)}
              activeOpacity={0.78}
              style={styles.scorelineHomeSide}
            >
              <TeamBadge
                name={match.home_team.name}
                shortName={match.home_team.short}
                logo={match.home_team.logo}
                color={resolvedColors.dom.fond}
                textColor={resolvedColors.dom.texte}
                borderColor={resolvedColors.dom.bord}
                size={24}
                isFrench={match.home_team.is_french}
              />
              <Text style={styles.scorelineTeamHome} numberOfLines={2}>
                {match.home_team.name}
              </Text>
              {ctx.source !== 'league' &&
                Boolean(
                  flagCodeToEmoji(match.home_team.country) ||
                    flagCodeToEmoji(match.home_team.flag),
                ) && (
                  <Text style={styles.scorelineFlag}>
                    {flagCodeToEmoji(match.home_team.country) ||
                      flagCodeToEmoji(match.home_team.flag)}
                  </Text>
                )}
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.78}
              disabled={!(spoilerHidden && hasScore)}
              onPress={() => setSpoilerRevealed(true)}
            >
              <ScorePill
                value={scoreValue}
                live={statusInfo.isLive}
                spoilerHidden={spoilerHidden && hasScore}
                minWidth={56}
              />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => navigateToTeam(match.away_team)}
              activeOpacity={0.78}
              style={styles.scorelineAwaySide}
            >
              <TeamBadge
                name={match.away_team.name}
                shortName={match.away_team.short}
                logo={match.away_team.logo}
                color={resolvedColors.ext.fond}
                textColor={resolvedColors.ext.texte}
                borderColor={resolvedColors.ext.bord}
                size={24}
                isFrench={match.away_team.is_french}
              />
              <Text style={styles.scorelineTeamAway} numberOfLines={2}>
                {match.away_team.name}
              </Text>
              {ctx.source !== 'league' &&
                Boolean(
                  flagCodeToEmoji(match.away_team.country) ||
                    flagCodeToEmoji(match.away_team.flag),
                ) && (
                  <Text style={styles.scorelineFlag}>
                    {flagCodeToEmoji(match.away_team.country) ||
                      flagCodeToEmoji(match.away_team.flag)}
                  </Text>
                )}
            </TouchableOpacity>
          </View>

          {/* 4px .duo-bar */}
          <View style={styles.duoBar}>
            <View
              style={[
                styles.duoBarHalf,
                {
                  backgroundColor: resolvedColors.dom.fond,
                  borderColor: resolvedColors.dom.bord ?? 'transparent',
                  borderWidth: resolvedColors.dom.bord ? 0.5 : 0,
                },
              ]}
            />
            <View
              style={[
                styles.duoBarHalf,
                {
                  backgroundColor: resolvedColors.ext.fond,
                  borderColor: resolvedColors.ext.bord ?? 'transparent',
                  borderWidth: resolvedColors.ext.bord ? 0.5 : 0,
                },
              ]}
            />
          </View>

          {/* Sticky TabsBar */}
          <TabsBar
            tabs={MATCH_TABS}
            activeKey={activeTab}
            onChange={setActiveTab}
            accentColor="#38BDF8"
          />

          {/* Scrollable Tab Content */}
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {activeTab === 'events' && (
              <View>
                {eventsMetaNote.length > 0 && (
                  <Text style={styles.metaNote}>{eventsMetaNote}</Text>
                )}

                {spoilerHidden && hasScore ? (
                  <View style={styles.spoilerCard}>
                    <EyeOff size={20} color={COLORS.warnText} />
                    <Text style={styles.spoilerCardTitle}>Mode sans spoiler actif</Text>
                    <Text style={styles.spoilerCardDesc}>
                      Les événements et le résumé du match sont masqués.
                    </Text>
                    <TouchableOpacity
                      onPress={() => setSpoilerRevealed(true)}
                      activeOpacity={0.78}
                      style={styles.revealBtn}
                    >
                      <Eye size={14} color={COLORS.onBright} />
                      <Text style={styles.revealBtnText}>Révéler le déroulé</Text>
                    </TouchableOpacity>
                  </View>
                ) : timelineEvents.length === 0 ? (
                  <EmptyState
                    title="Aucun événement enregistré"
                    description="Les faits marquants apparaîtront ici dès le début de la rencontre."
                  />
                ) : (
                  <View style={styles.timelineList}>
                    {timelineEvents.map((ev, idx) => {
                      const side = ev.team as string;
                      const isAway = side === 'away';
                      const isNeutral = side === 'neutral';
                      const icon = EVENT_ICON_MAP[ev.type.toLowerCase()] ?? '•';
                      const minLabel = ev.minute_label || `${ev.minute}'`;
                      const canTapPlayer = Boolean(ev.player || ev.player_id);

                      if (isNeutral) {
                        return (
                          <View
                            key={`ev-${idx}-${ev.minute}-${ev.type}`}
                            style={styles.eventRowNeutral}
                          >
                            <Text style={[styles.eventMinNeutral, TABULAR_NUMS]}>
                              {minLabel}
                            </Text>
                            <Text style={styles.eventIcon}>{icon}</Text>
                            <View style={styles.eventBodyNeutral}>
                              {ev.player ? (
                                <Text style={styles.eventPlayerNeutral}>
                                  {ev.player}
                                </Text>
                              ) : null}
                              {ev.detail ? (
                                <Text style={styles.eventDetailNeutral}>
                                  {ev.detail}
                                </Text>
                              ) : null}
                            </View>
                          </View>
                        );
                      }

                      return (
                        <View
                          key={`ev-${idx}-${ev.minute}-${ev.type}-${ev.player}`}
                          style={[
                            styles.eventRow,
                            isAway ? styles.eventRowAway : styles.eventRowHome,
                          ]}
                        >
                          <Text
                            style={[
                              styles.eventMin,
                              TABULAR_NUMS,
                              isAway ? styles.textRight : styles.textLeft,
                            ]}
                          >
                            {minLabel}
                          </Text>
                          <Text style={styles.eventIcon}>{icon}</Text>
                          <View
                            style={[
                              styles.eventBody,
                              isAway ? styles.eventBodyAway : styles.eventBodyHome,
                            ]}
                          >
                            {canTapPlayer ? (
                              <TouchableOpacity
                                activeOpacity={0.78}
                                onPress={() =>
                                  handleSelectPlayer(
                                    ev.player_id,
                                    ev.player,
                                    isAway ? 'away' : 'home',
                                  )
                                }
                              >
                                <Text
                                  style={[
                                    styles.eventPlayer,
                                    isAway ? styles.textRight : styles.textLeft,
                                  ]}
                                >
                                  {ev.player}
                                </Text>
                              </TouchableOpacity>
                            ) : null}
                            {ev.detail ? (
                              <Text
                                style={[
                                  styles.eventDetail,
                                  isAway ? styles.textRight : styles.textLeft,
                                ]}
                              >
                                {ev.detail}
                              </Text>
                            ) : null}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}

                {aiSummary.length > 0 && !spoilerHidden && (
                  <View style={styles.aiSummaryBox}>
                    <Text style={styles.aiSummaryTitle}>Résumé du match</Text>
                    <Text style={styles.aiSummaryText}>{aiSummary}</Text>
                  </View>
                )}
              </View>
            )}

            {activeTab === 'compos' && (
              <View>
                {hasLineups ? (
                  <FootballPitch
                    homeTeam={match.home_team}
                    awayTeam={match.away_team}
                    homeFormation={
                      match.lineups?.home_formation || match.home_team.formation
                    }
                    awayFormation={
                      match.lineups?.away_formation || match.away_team.formation
                    }
                    homeStarters={match.lineups?.home ?? []}
                    awayStarters={match.lineups?.away ?? []}
                    homeSubs={match.lineups?.home_subs ?? []}
                    awaySubs={match.lineups?.away_subs ?? []}
                    homeCoach={match.lineups?.home_coach}
                    awayCoach={match.lineups?.away_coach}
                    colors={{
                      home: resolvedColors.dom,
                      away: resolvedColors.ext,
                    }}
                    spoilerHidden={spoilerHidden}
                    onSelectPlayer={handleSelectPlayer}
                  />
                ) : (
                  <EmptyState
                    title="Compositions indisponibles"
                    description="Les feuilles de match ne sont pas encore disponibles pour cette rencontre."
                  />
                )}
              </View>
            )}

            {activeTab === 'stats' && (
              <View>
                {match.momentum && match.momentum.length > 0 && (
                  <View style={styles.momentumWrap}>
                    <MatchMomentumChart
                      momentum={match.momentum}
                      events={timelineEvents}
                      homeTeam={match.home_team}
                      awayTeam={match.away_team}
                      colors={{
                        home: resolvedColors.dom,
                        away: resolvedColors.ext,
                      }}
                      spoilerHidden={spoilerHidden}
                    />
                  </View>
                )}

                <MatchStatsSection
                  statsByPeriod={match.stats ?? {}}
                  homeTeam={match.home_team}
                  awayTeam={match.away_team}
                  colors={{
                    home: resolvedColors.dom,
                    away: resolvedColors.ext,
                  }}
                  hasOpta={hasOpta}
                />
              </View>
            )}
          </ScrollView>
        </>
      )}

      {/* Player Detail Bottom Sheet Modal */}
      <Modal
        visible={selectedPlayer !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedPlayer(null)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={styles.modalDismissArea}
            activeOpacity={1}
            onPress={() => setSelectedPlayer(null)}
          />
          <View style={styles.modalSheet}>
            <View style={styles.dragHandleWrap}>
              <View style={styles.dragHandle} />
            </View>

            {/* Header */}
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderInfo}>
                <View style={styles.modalNameRow}>
                  {selectedPlayerDetail?.number ? (
                    <Text style={[styles.modalNumber, TABULAR_NUMS]}>
                      #{selectedPlayerDetail.number}
                    </Text>
                  ) : null}
                  <Text style={styles.modalPlayerName} numberOfLines={2}>
                    {selectedPlayerDetail?.name || selectedPlayer?.name || ''}
                  </Text>
                </View>

                <Text style={styles.modalSubMeta} numberOfLines={1}>
                  {[
                    selectedPlayerDetail?.pos_fr || selectedPlayerDetail?.pos,
                    selectedPlayerTeam?.name,
                    selectedPlayerDetail?.flag
                      ? `${flagCodeToEmoji(selectedPlayerDetail.flag)} ${selectedPlayerDetail.nationality || ''}`.trim()
                      : selectedPlayerDetail?.nationality,
                    selectedPlayerDetail?.age ? `${selectedPlayerDetail.age} ans` : '',
                    selectedPlayerDetail?.minutes
                      ? `${selectedPlayerDetail.minutes}' jouées`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>

              <View style={styles.modalHeaderRight}>
                {selectedPlayerDetail?.rating != null && !spoilerHidden ? (
                  (() => {
                    const rc = getRatingColors(selectedPlayerDetail.rating);
                    return (
                      <View style={[styles.modalRatingPill, { backgroundColor: rc.bg }]}>
                        <Text
                          style={[
                            styles.modalRatingText,
                            TABULAR_NUMS,
                            { color: rc.fg },
                          ]}
                        >
                          {Number(selectedPlayerDetail.rating).toFixed(1)}/10
                        </Text>
                      </View>
                    );
                  })()
                ) : null}

                <TouchableOpacity
                  onPress={() => setSelectedPlayer(null)}
                  activeOpacity={0.78}
                  hitSlop={8}
                  style={styles.modalCloseBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Fermer"
                >
                  <X size={16} color={COLORS.textMuted} />
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={styles.modalScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {selectedPlayerDetail ? (
                <>
                  {/* Ce qui fait la note */}
                  {selectedPlayerFactors.length > 0 && !spoilerHidden && (
                    <View style={styles.modalSection}>
                      <Text style={styles.modalSectionTitle}>Ce qui fait la note</Text>
                      <View style={styles.factorsWrap}>
                        {selectedPlayerFactors.map((factor, idx) => {
                          const isPos = factor.value >= 0;
                          return (
                            <View
                              key={`${factor.label}-${idx}`}
                              style={styles.factorChip}
                            >
                              <Text style={styles.factorLabel}>{factor.label}</Text>
                              <Text
                                style={[
                                  styles.factorVal,
                                  TABULAR_NUMS,
                                  isPos ? styles.factorValPos : styles.factorValNeg,
                                ]}
                              >
                                {isPos
                                  ? `+${factor.value.toFixed(2)}`
                                  : `−${Math.abs(factor.value).toFixed(2)}`}
                              </Text>
                            </View>
                          );
                        })}
                      </View>
                    </View>
                  )}

                  {/* 2-column stats grid */}
                  {selectedPlayerStats.length > 0 ? (
                    <View style={styles.modalSection}>
                      <Text style={styles.modalSectionTitle}>
                        Statistiques du match
                      </Text>
                      <View style={styles.statsGrid}>
                        {selectedPlayerStats.map(([statKey, statVal]) => (
                          <View key={statKey} style={styles.statGridItem}>
                            <Text style={styles.statGridLabel} numberOfLines={1}>
                              {formatPlayerStatLabel(statKey)}
                            </Text>
                            <Text style={[styles.statGridVal, TABULAR_NUMS]}>
                              {formatPlayerStatValue(statKey, statVal)}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  ) : (
                    <Text style={styles.modalEmptyText}>
                      Statistiques individuelles indisponibles pour cette rencontre.
                    </Text>
                  )}
                </>
              ) : (
                <Text style={styles.modalEmptyText}>
                  Statistiques individuelles indisponibles pour ce joueur.
                </Text>
              )}

              {(selectedPlayerDetail?.id || selectedPlayer?.id) ? (
                <TouchableOpacity
                  onPress={() =>
                    navigateToPlayerProfile(
                      selectedPlayerDetail?.id || selectedPlayer?.id || '',
                      selectedPlayerDetail?.name || selectedPlayer?.name || '',
                      selectedPlayerDetail?.pos_fr || selectedPlayerDetail?.pos,
                      selectedPlayerDetail?.flag,
                      selectedPlayerTeam?.name,
                    )
                  }
                  activeOpacity={0.78}
                  style={styles.profileActionBtn}
                >
                  <Text style={styles.profileActionText}>
                    Voir la fiche complète →
                  </Text>
                </TouchableOpacity>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#0B0F17',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#0B0F17',
    gap: 10,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topMetaText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#94A3B8',
  },
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  spoilerToggleBtn: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spoilerToggleActive: {
    backgroundColor: COLORS.warnSoft,
    borderColor: 'rgba(245, 158, 11, 0.4)',
  },
  scorelineBox: {
    marginHorizontal: 14,
    marginBottom: 8,
    backgroundColor: '#0E1420',
    borderWidth: 1,
    borderColor: '#263248',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  scorelineHomeSide: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  scorelineAwaySide: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 6,
  },
  scorelineTeamHome: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'right',
    lineHeight: 16,
  },
  scorelineTeamAway: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'left',
    lineHeight: 16,
  },
  scorelineFlag: {
    fontSize: 13,
  },
  duoBar: {
    marginHorizontal: 14,
    marginBottom: 8,
    flexDirection: 'row',
    gap: 2,
    height: 4,
    borderRadius: 99,
    overflow: 'hidden',
  },
  duoBarHalf: {
    flex: 1,
    height: '100%',
    borderRadius: 99,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 40,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  loadingText: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: 12,
  },
  errorWrap: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  metaNote: {
    fontSize: 12,
    color: '#94A3B8',
    lineHeight: 17,
    marginBottom: 12,
  },
  spoilerCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.tile,
    padding: 20,
    alignItems: 'center',
    gap: 6,
  },
  spoilerCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 4,
  },
  spoilerCardDesc: {
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  revealBtn: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  revealBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.onBright,
  },
  timelineList: {
    gap: 2,
  },
  eventRow: {
    alignItems: 'flex-start',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  eventRowHome: {
    flexDirection: 'row',
  },
  eventRowAway: {
    flexDirection: 'row-reverse',
  },
  eventRowNeutral: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginVertical: 3,
    borderRadius: 8,
    backgroundColor: 'rgba(250, 204, 21, 0.07)',
  },
  eventMin: {
    width: 34,
    fontSize: 12,
    fontWeight: '800',
    color: '#38BDF8',
    marginTop: 1,
  },
  eventMinNeutral: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FACC15',
  },
  eventIcon: {
    fontSize: 14,
    lineHeight: 18,
  },
  eventBody: {
    flex: 1,
  },
  eventBodyHome: {
    alignItems: 'flex-start',
  },
  eventBodyAway: {
    alignItems: 'flex-end',
  },
  eventBodyNeutral: {
    flexShrink: 1,
    alignItems: 'center',
  },
  eventPlayer: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.text,
    lineHeight: 18,
  },
  eventPlayerNeutral: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
  },
  eventDetail: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 1,
    lineHeight: 16,
  },
  eventDetailNeutral: {
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  textLeft: {
    textAlign: 'left',
  },
  textRight: {
    textAlign: 'right',
  },
  aiSummaryBox: {
    marginTop: 14,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.16)',
    borderRadius: 10,
    padding: 12,
  },
  aiSummaryTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: '#38BDF8',
    marginBottom: 6,
  },
  aiSummaryText: {
    fontSize: 13,
    color: '#DBEAFE',
    lineHeight: 19,
  },
  momentumWrap: {
    marginBottom: 14,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    justifyContent: 'flex-end',
  },
  modalDismissArea: {
    flex: 1,
  },
  modalSheet: {
    backgroundColor: '#111827',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    borderColor: '#263248',
    maxHeight: '82%',
    paddingBottom: 24,
  },
  dragHandleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 6,
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#334155',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  modalHeaderInfo: {
    flex: 1,
  },
  modalNameRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 6,
  },
  modalNumber: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textMuted,
  },
  modalPlayerName: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
    flexShrink: 1,
  },
  modalSubMeta: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 3,
  },
  modalHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalRatingPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  modalRatingText: {
    fontSize: 12,
    fontWeight: '800',
  },
  modalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScroll: {
    flexGrow: 0,
  },
  modalScrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 8,
  },
  modalSection: {
    marginBottom: 16,
  },
  modalSectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    color: COLORS.textMuted,
    marginBottom: 8,
  },
  factorsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  factorChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surfaceInset,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  factorLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  factorVal: {
    fontSize: 12,
    fontWeight: '800',
  },
  factorValPos: {
    color: COLORS.winText,
  },
  factorValNeg: {
    color: COLORS.lossText,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  statGridItem: {
    width: '48.5%',
    backgroundColor: COLORS.surfaceInset,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  statGridLabel: {
    flex: 1,
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  statGridVal: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.text,
  },
  modalEmptyText: {
    fontSize: 12.5,
    color: COLORS.textMuted,
    textAlign: 'center',
    paddingVertical: 14,
  },
  profileActionBtn: {
    marginTop: 6,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    borderRadius: RADIUS.md,
    paddingVertical: 11,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileActionText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#38BDF8',
  },
});
