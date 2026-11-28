import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  Calendar,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Flag,
  MapPin,
  Radio,
  Share2,
  Users,
} from 'lucide-react-native';

import {
  buildGameDeepLink,
  buildPlayerDeepLink,
  fetchLiveTournamentMerged,
  fetchTournamentDetail,
  flagCodeToEmoji,
  formatDisplayName,
  getCategoryMeta,
} from '@/portals/chess/api';
import {
  ChessCategoryBadge,
  FollowChessButton,
  GameRowCard,
  TitleBadge,
} from '@/portals/chess/components';
import type {
  ChessGame,
  ChessRound,
  ChessStandingEntry,
  ChessTournamentDetail,
  ChessTournamentStatus,
} from '@/portals/chess/types';
import { usePreferences } from '@/store/preferences';
import {
  Card,
  COLORS,
  EmptyState,
  FilterChips,
  type FilterChipOption,
  RADIUS,
  ScreenHeader,
  SectionHeader,
  TabsBar,
  type TabBarItem,
  TABULAR_NUMS,
} from '@/ui';

type TournamentTab = 'rondes' | 'classement' | 'francais';

function paramStr(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0]?.trim() ?? '';
  return val?.trim() ?? '';
}

function formatDateRange(debut?: string, fin?: string): string {
  const fmt = (iso?: string): string => {
    if (!iso) return '';
    const d = iso.slice(0, 10).split('-');
    if (d.length !== 3) return iso;
    return `${d[2]}/${d[1]}/${d[0]}`;
  };
  const start = fmt(debut);
  const end = fmt(fin);
  if (start && end && start !== end) return `${start} – ${end}`;
  return start || end || '';
}

function formatScore(score: number | null | undefined): string {
  if (score === null || score === undefined || !Number.isFinite(score)) {
    return '—';
  }
  const rounded = Math.round(score * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function formatRankDisplay(rank: number): string {
  if (rank === 1) return '🥇';
  if (rank === 2) return '🥈';
  if (rank === 3) return '🥉';
  return `#${rank}`;
}

function getStatusBadge(
  statut: ChessTournamentStatus,
  isLive: boolean,
): { label: string; bg: string; border: string; text: string; pulse: boolean } {
  if (statut === 'en_cours') {
    return {
      label: isLive ? 'En direct' : 'En cours',
      bg: COLORS.winSoft,
      border: 'rgba(16, 185, 129, 0.42)',
      text: COLORS.winText,
      pulse: true,
    };
  }
  if (statut === 'termine') {
    return {
      label: 'Terminé',
      bg: COLORS.surfaceElevated,
      border: COLORS.border,
      text: COLORS.textMuted,
      pulse: false,
    };
  }
  return {
    label: 'À venir',
    bg: COLORS.primarySoft,
    border: 'rgba(56, 189, 248, 0.38)',
    text: COLORS.primary,
    pulse: false,
  };
}

function pickDefaultRoundId(
  rondes: ChessRound[],
  preferredRoundId: string,
): string | null {
  if (rondes.length === 0) return null;
  if (preferredRoundId && rondes.some((r) => r.id === preferredRoundId)) {
    return preferredRoundId;
  }
  const ongoing = rondes.find((r) => r.statut === 'en_cours');
  if (ongoing) return ongoing.id;
  for (let i = rondes.length - 1; i >= 0; i--) {
    if (Array.isArray(rondes[i].parties) && rondes[i].parties.length > 0) {
      return rondes[i].id;
    }
  }
  return rondes[rondes.length - 1]?.id ?? null;
}

export default function ChessTournamentDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    id: string;
    roundId?: string;
    tab?: string;
    live?: string;
  }>();

  const tournamentId = paramStr(params.id);
  const paramRoundId = paramStr(params.roundId);
  const paramTab = paramStr(params.tab);
  const isLiveParam = paramStr(params.live) === '1';

  const { isSpoilerHidden } = usePreferences();
  const spoilerBase = isSpoilerHidden('chess');
  const [spoilerRevealed, setSpoilerRevealed] = useState(false);
  const spoilerActive = spoilerBase && !spoilerRevealed;

  const [selectedRoundId, setSelectedRoundId] = useState<string>(paramRoundId);
  const [activeTab, setActiveTab] = useState<TournamentTab | null>(() => {
    if (
      paramTab === 'rondes' ||
      paramTab === 'classement' ||
      paramTab === 'francais'
    ) {
      return paramTab;
    }
    return null;
  });
  const [frenchOnly, setFrenchOnly] = useState(false);

  const {
    data: tournament,
    isLoading,
    isError,
    isRefetching,
    refetch,
  } = useQuery<ChessTournamentDetail | null>({
    queryKey: [
      'chess',
      'tournament',
      tournamentId,
      isLiveParam ? 'live' : 'auto',
      selectedRoundId || paramRoundId || '',
    ],
    enabled: tournamentId.length > 0,
    queryFn: async () => {
      const targetRound = selectedRoundId || paramRoundId || undefined;
      if (isLiveParam) {
        return fetchLiveTournamentMerged(tournamentId, targetRound);
      }
      const detail = await fetchTournamentDetail(tournamentId);
      if (detail && detail.statut === 'en_cours') {
        const merged = await fetchLiveTournamentMerged(
          tournamentId,
          targetRound,
        );
        return merged ?? detail;
      }
      return detail;
    },
    refetchInterval: (query) =>
      query.state.data?.statut === 'en_cours' ? 30_000 : false,
  });

  const rondes = useMemo(
    () => (Array.isArray(tournament?.rondes) ? tournament.rondes : []),
    [tournament?.rondes],
  );
  const classement = useMemo(
    () => (Array.isArray(tournament?.classement) ? tournament.classement : []),
    [tournament?.classement],
  );

  // Resolve active round
  const effectiveRoundId = useMemo(() => {
    if (selectedRoundId && rondes.some((r) => r.id === selectedRoundId)) {
      return selectedRoundId;
    }
    return pickDefaultRoundId(rondes, paramRoundId);
  }, [selectedRoundId, rondes, paramRoundId]);

  useEffect(() => {
    if (!selectedRoundId && effectiveRoundId) {
      setSelectedRoundId(effectiveRoundId);
    }
  }, [selectedRoundId, effectiveRoundId]);

  const activeRound = useMemo(
    () => rondes.find((r) => r.id === effectiveRoundId) ?? null,
    [rondes, effectiveRoundId],
  );

  const frenchStandings = useMemo(
    () => classement.filter((row) => row.francais),
    [classement],
  );

  const allFrenchGames = useMemo(() => {
    const list: Array<{ game: ChessGame; round: ChessRound }> = [];
    for (const round of rondes) {
      const games = Array.isArray(round.parties) ? round.parties : [];
      for (const game of games) {
        if (
          game.est_francais ||
          game.blancs?.francais ||
          game.noirs?.francais
        ) {
          list.push({ game, round });
        }
      }
    }
    return list;
  }, [rondes]);

  const hasFrenchTab =
    (tournament?.nb_francais ?? 0) > 0 ||
    frenchStandings.length > 0 ||
    allFrenchGames.length > 0;

  const effectiveTab: TournamentTab = useMemo(() => {
    if (activeTab === 'francais' && !hasFrenchTab) {
      return rondes.length > 0 ? 'rondes' : 'classement';
    }
    if (activeTab) return activeTab;
    if (tournament?.isArchiveOnly || rondes.length === 0) {
      return 'classement';
    }
    return 'rondes';
  }, [activeTab, hasFrenchTab, rondes.length, tournament?.isArchiveOnly]);

  const displayedRoundGames = useMemo(() => {
    const games = Array.isArray(activeRound?.parties)
      ? activeRound.parties
      : [];
    if (!frenchOnly) return games;
    return games.filter(
      (g) => g.est_francais || g.blancs?.francais || g.noirs?.francais,
    );
  }, [activeRound?.parties, frenchOnly]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/chess' as Href);
    }
  };

  const handleShare = async () => {
    const url = `sporthub://chess/tournament/${encodeURIComponent(tournamentId)}`;
    const title = tournament?.nom ?? 'Tournoi d’échecs';
    try {
      await Share.share({
        title,
        message: `${title}\n${url}`,
        url,
      });
    } catch {
      // User cancelled share sheet
    }
  };

  const handleOpenLichess = () => {
    if (!tournament?.url_lichess) return;
    Linking.openURL(tournament.url_lichess).catch(() => {});
  };

  const handlePlayerPress = (fideId?: string | null) => {
    if (!fideId) return;
    router.push(buildPlayerDeepLink(fideId) as Href);
  };

  const handleGamePress = (gameId: string, roundId: string) => {
    router.push(
      buildGameDeepLink(gameId, {
        tournamentId,
        roundId,
      }) as Href,
    );
  };

  const renderStandingRow = (
    row: ChessStandingEntry,
    index: number,
    isLast: boolean,
  ) => {
    const flag = flagCodeToEmoji(row.drapeau || row.fed);
    const displayName = formatDisplayName(row.nom);
    const hasLink = Boolean(row.fide_id && row.fide_id.trim().length > 0);
    const diff = row.diff_elo;
    const diffColor =
      diff !== null && diff !== undefined
        ? diff > 0
          ? COLORS.winText
          : diff < 0
            ? COLORS.lossText
            : COLORS.textMuted
        : COLORS.placeholder;
    const diffLabel =
      diff !== null && diff !== undefined
        ? `${diff > 0 ? '+' : ''}${diff}`
        : '—';

    return (
      <Pressable
        key={`${row.fide_id || row.nom}-${row.rang}-${index}`}
        onPress={hasLink ? () => handlePlayerPress(row.fide_id) : undefined}
        disabled={!hasLink}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 12,
          paddingVertical: 10,
          borderBottomWidth: isLast ? 0 : 1,
          borderBottomColor: COLORS.borderSubtle,
          borderLeftWidth: row.francais ? 3 : 0,
          borderLeftColor: row.francais ? COLORS.french : 'transparent',
          backgroundColor:
            pressed && hasLink
              ? COLORS.surfaceHover
              : row.francais
                ? '#162033'
                : index % 2 === 1
                  ? COLORS.zebra
                  : 'transparent',
        })}
      >
        <View style={{ width: 34, alignItems: 'center' }}>
          <Text
            style={[
              TABULAR_NUMS,
              {
                fontSize: row.rang <= 3 ? 14 : 12,
                fontWeight: '800',
                color: row.rang <= 3 ? COLORS.gold : COLORS.textMuted,
              },
            ]}
          >
            {formatRankDisplay(row.rang)}
          </Text>
        </View>

        <View style={{ flex: 1, paddingRight: 8, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            {flag ? <Text style={{ fontSize: 12 }}>{flag}</Text> : null}
            <TitleBadge title={row.titre} compact />
            <Text
              style={{
                flex: 1,
                fontSize: 13.5,
                fontWeight: row.francais ? '700' : '600',
                color: row.francais ? '#BFDBFE' : COLORS.text,
              }}
              numberOfLines={1}
            >
              {displayName}
            </Text>
          </View>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              marginTop: 2,
            }}
          >
            {row.elo != null ? (
              <Text
                style={[
                  TABULAR_NUMS,
                  { fontSize: 11, color: COLORS.textMuted },
                ]}
              >
                Elo {row.elo}
              </Text>
            ) : null}
            {row.perf != null ? (
              <Text
                style={[
                  TABULAR_NUMS,
                  { fontSize: 11, fontWeight: '600', color: COLORS.primary },
                ]}
              >
                Perf {row.perf}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={{ width: 60, alignItems: 'flex-end' }}>
          <Text
            style={[
              TABULAR_NUMS,
              { fontSize: 13.5, fontWeight: '800', color: COLORS.text },
            ]}
          >
            {formatScore(row.score)}
            <Text
              style={{
                fontSize: 11,
                fontWeight: '500',
                color: COLORS.textMuted,
              }}
            >
              /{row.jouees}
            </Text>
          </Text>
        </View>

        <View style={{ width: 46, alignItems: 'flex-end' }}>
          <Text
            style={[
              TABULAR_NUMS,
              { fontSize: 12, fontWeight: '700', color: diffColor },
            ]}
          >
            {diffLabel}
          </Text>
        </View>
      </Pressable>
    );
  };

  if (isLoading && !tournament) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }}>
        <ScreenHeader title="Tournoi" onBack={handleBack} />
        <View
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
        >
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={{ fontSize: 12.5, color: COLORS.textMuted, marginTop: 12 }}>
            Chargement du tournoi…
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (isError || !tournament) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }}>
        <ScreenHeader title="Tournoi" onBack={handleBack} />
        <View
          style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 18 }}
        >
          <EmptyState
            title="Tournoi introuvable"
            description="Impossible de charger les données de ce tournoi d’échecs."
            actionLabel="Réessayer"
            onAction={() => {
              void refetch();
            }}
          />
        </View>
      </SafeAreaView>
    );
  }

  const categoryMeta = getCategoryMeta(tournament.categorie);
  const statusBadge = getStatusBadge(
    tournament.statut,
    Boolean(tournament.isLiveMerged || isLiveParam),
  );
  const dateRange = formatDateRange(tournament.debut, tournament.fin);

  const tabs: TabBarItem<TournamentTab>[] = [
    ...(rondes.length > 0
      ? [{ key: 'rondes' as const, label: 'Rondes & Parties', badge: rondes.length }]
      : []),
    { key: 'classement', label: 'Classement', badge: classement.length || undefined },
    ...(hasFrenchTab
      ? [
          {
            key: 'francais' as const,
            label: '🇫🇷 Français',
            accentColor: COLORS.french,
          },
        ]
      : []),
  ];

  const roundChipOptions: FilterChipOption<string>[] = rondes.map((round) => ({
    key: round.id,
    label: round.statut === 'en_cours' ? `● ${round.nom}` : round.nom,
    accentColor: round.statut === 'en_cours' ? COLORS.win : COLORS.primary,
  }));

  const tableHeader = (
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
          textAlign: 'center',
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
          width: 60,
          fontSize: 10,
          fontWeight: '700',
          textTransform: 'uppercase',
          letterSpacing: 0.6,
          color: COLORS.textMuted,
          textAlign: 'right',
        }}
      >
        Pts
      </Text>
      <Text
        style={{
          width: 46,
          fontSize: 10,
          fontWeight: '700',
          textTransform: 'uppercase',
          letterSpacing: 0.6,
          color: COLORS.textMuted,
          textAlign: 'right',
        }}
      >
        Δ Elo
      </Text>
    </View>
  );

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      edges={['top', 'left', 'right']}
    >
      {/* Compact ScreenHeader */}
      <ScreenHeader
        title={tournament.nom}
        subtitle={[tournament.lieu, dateRange].filter(Boolean).join(' · ') || undefined}
        onBack={handleBack}
        accentColor={categoryMeta.color}
        bordered={false}
        rightSlot={
          <Pressable
            onPress={handleShare}
            hitSlop={8}
            style={({ pressed }) => ({
              width: 36,
              height: 36,
              borderRadius: RADIUS.md,
              backgroundColor: pressed ? COLORS.surfaceElevated : COLORS.surface,
              borderWidth: 1,
              borderColor: COLORS.border,
              alignItems: 'center',
              justifyContent: 'center',
            })}
            accessibilityLabel="Partager le tournoi"
          >
            <Share2 size={16} color={COLORS.primary} />
          </Pressable>
        }
      />

      {/* Underline TabsBar */}
      <TabsBar
        tabs={tabs}
        activeKey={effectiveTab}
        onChange={setActiveTab}
        accentColor={COLORS.primary}
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              void refetch();
            }}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      >
        {/* Spoiler toggle banner */}
        {spoilerBase ? (
          <View
            style={{
              marginHorizontal: 14,
              marginTop: 12,
              paddingHorizontal: 12,
              paddingVertical: 10,
              borderRadius: RADIUS.tile,
              backgroundColor: COLORS.warnSoft,
              borderWidth: 1,
              borderColor: 'rgba(245, 158, 11, 0.38)',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                flex: 1,
              }}
            >
              {spoilerActive ? (
                <EyeOff size={15} color={COLORS.warnText} />
              ) : (
                <Eye size={15} color={COLORS.winText} />
              )}
              <Text
                style={{ fontSize: 12, color: COLORS.text, flex: 1 }}
              >
                {spoilerActive
                  ? 'Mode anti-spoiler actif : résultats masqués'
                  : 'Résultats révélés pour cette session'}
              </Text>
            </View>
            <Pressable
              onPress={() => setSpoilerRevealed((prev) => !prev)}
              style={({ pressed }) => ({
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: RADIUS.sm,
                backgroundColor: COLORS.primary,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '700',
                  color: COLORS.onBright,
                }}
              >
                {spoilerActive ? 'Révéler' : 'Masquer'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Metadata & action card */}
        <View style={{ marginHorizontal: 14, marginTop: 12 }}>
          <Card accentColor={categoryMeta.color} compact>
            <View style={{ gap: 10 }}>
              {/* Badges row */}
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <ChessCategoryBadge category={tournament.categorie} compact />
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    paddingHorizontal: 8,
                    paddingVertical: 2.5,
                    borderRadius: RADIUS.pill,
                    borderWidth: 1,
                    backgroundColor: statusBadge.bg,
                    borderColor: statusBadge.border,
                  }}
                >
                  {statusBadge.pulse ? (
                    <Radio size={10} color={statusBadge.text} />
                  ) : null}
                  <Text
                    style={{
                      color: statusBadge.text,
                      fontSize: 10.5,
                      fontWeight: '700',
                      textTransform: 'uppercase',
                      letterSpacing: 0.4,
                    }}
                  >
                    {statusBadge.label}
                  </Text>
                </View>
                {tournament.nb_joueurs ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      paddingHorizontal: 8,
                      paddingVertical: 2.5,
                      borderRadius: RADIUS.pill,
                      backgroundColor: COLORS.surfaceElevated,
                      borderWidth: 1,
                      borderColor: COLORS.border,
                    }}
                  >
                    <Users size={11} color={COLORS.textMuted} />
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 11, color: COLORS.textSecondary },
                      ]}
                    >
                      {tournament.nb_joueurs} joueurs
                    </Text>
                  </View>
                ) : null}
                {tournament.nb_francais > 0 ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      paddingHorizontal: 8,
                      paddingVertical: 2.5,
                      borderRadius: RADIUS.pill,
                      backgroundColor: COLORS.frenchSoft,
                      borderWidth: 1,
                      borderColor: 'rgba(96, 165, 250, 0.38)',
                    }}
                  >
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 11, fontWeight: '700', color: COLORS.french },
                      ]}
                    >
                      🇫🇷 {tournament.nb_francais}
                    </Text>
                  </View>
                ) : null}
              </View>

              {/* Location / dates / cadence */}
              {(tournament.lieu ||
                dateRange ||
                tournament.cadence ||
                tournament.cadence_fide) && (
                <View
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    columnGap: 14,
                    rowGap: 5,
                  }}
                >
                  {tournament.lieu ? (
                    <View
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
                    >
                      <MapPin size={12} color={COLORS.textMuted} />
                      <Text style={{ fontSize: 12, color: COLORS.textSecondary }}>
                        {tournament.lieu}
                      </Text>
                    </View>
                  ) : null}
                  {dateRange ? (
                    <View
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
                    >
                      <Calendar size={12} color={COLORS.textMuted} />
                      <Text
                        style={[
                          TABULAR_NUMS,
                          { fontSize: 12, color: COLORS.textSecondary },
                        ]}
                      >
                        {dateRange}
                      </Text>
                    </View>
                  ) : null}
                  {tournament.cadence || tournament.cadence_fide ? (
                    <View
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
                    >
                      <Clock size={12} color={COLORS.textMuted} />
                      <Text style={{ fontSize: 12, color: COLORS.textSecondary }}>
                        {tournament.cadence || tournament.cadence_fide}
                      </Text>
                    </View>
                  ) : null}
                </View>
              )}

              {/* Actions */}
              <View
                style={{
                  paddingTop: 8,
                  borderTopWidth: 1,
                  borderTopColor: COLORS.borderSubtle,
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <FollowChessButton
                  entityType="tournament"
                  entityId={tournament.id}
                  entityName={tournament.nom}
                  ruleValue={tournament.categorie}
                  compact
                />
                {tournament.url_lichess ? (
                  <Pressable
                    onPress={handleOpenLichess}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      paddingHorizontal: 11,
                      paddingVertical: 6,
                      borderRadius: RADIUS.pill,
                      backgroundColor: pressed
                        ? COLORS.surfaceHover
                        : COLORS.surfaceElevated,
                      borderWidth: 1,
                      borderColor: COLORS.border,
                    })}
                  >
                    <ExternalLink size={12} color={COLORS.primary} />
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: COLORS.primary,
                      }}
                    >
                      Lichess
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </Card>
        </View>

        {/* Tab 1: Rondes & Parties */}
        {effectiveTab === 'rondes' ? (
          <View style={{ marginTop: 14 }}>
            {rondes.length > 0 ? (
              <>
                <FilterChips
                  options={roundChipOptions}
                  activeKey={effectiveRoundId ?? ''}
                  onChange={setSelectedRoundId}
                  accentColor={COLORS.primary}
                />

                <View
                  style={{
                    marginHorizontal: 14,
                    marginTop: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <Text
                    style={[
                      TABULAR_NUMS,
                      {
                        fontSize: 12,
                        fontWeight: '600',
                        color: COLORS.textMuted,
                      },
                    ]}
                  >
                    {activeRound?.nom ?? 'Ronde'} · {displayedRoundGames.length}{' '}
                    {displayedRoundGames.length > 1 ? 'parties' : 'partie'}
                  </Text>
                  <Pressable
                    onPress={() => setFrenchOnly((prev) => !prev)}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: RADIUS.pill,
                      borderWidth: 1,
                      backgroundColor: frenchOnly
                        ? COLORS.frenchSoft
                        : pressed
                          ? COLORS.surfaceHover
                          : COLORS.surface,
                      borderColor: frenchOnly
                        ? 'rgba(96, 165, 250, 0.55)'
                        : COLORS.border,
                    })}
                  >
                    <Flag
                      size={11}
                      color={frenchOnly ? COLORS.french : COLORS.textMuted}
                    />
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: '700',
                        color: frenchOnly ? COLORS.french : COLORS.textSecondary,
                      }}
                    >
                      Français uniquement
                    </Text>
                  </Pressable>
                </View>

                <View style={{ marginHorizontal: 14, marginTop: 10, gap: 9 }}>
                  {displayedRoundGames.length > 0 && activeRound ? (
                    displayedRoundGames.map((game) => (
                      <GameRowCard
                        key={game.id}
                        game={game}
                        spoilerHidden={spoilerActive}
                        showBoardNumber
                        onPress={() => handleGamePress(game.id, activeRound.id)}
                      />
                    ))
                  ) : (
                    <EmptyState
                      title={
                        frenchOnly
                          ? 'Aucune partie française'
                          : 'Aucune partie disponible'
                      }
                      description={
                        frenchOnly
                          ? 'Aucun joueur français n’est engagé dans cette ronde.'
                          : 'Les parties de cette ronde ne sont pas encore publiées.'
                      }
                    />
                  )}
                </View>
              </>
            ) : (
              <View style={{ marginHorizontal: 14 }}>
                <EmptyState
                  title="Aucune ronde disponible"
                  description="Ce tournoi est issu des archives : consultez le classement final."
                />
              </View>
            )}
          </View>
        ) : null}

        {/* Tab 2: Classement */}
        {effectiveTab === 'classement' ? (
          <View style={{ marginHorizontal: 14, marginTop: 14 }}>
            {spoilerActive ? (
              <Card>
                <View style={{ alignItems: 'center', paddingVertical: 14 }}>
                  <EyeOff size={24} color={COLORS.warnText} />
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: '700',
                      color: COLORS.text,
                      marginTop: 10,
                      textAlign: 'center',
                    }}
                  >
                    Classement masqué (Mode anti-spoiler)
                  </Text>
                  <Text
                    style={{
                      fontSize: 12.5,
                      color: COLORS.textMuted,
                      marginTop: 4,
                      textAlign: 'center',
                    }}
                  >
                    Touchez le bouton ci-dessous pour afficher le classement.
                  </Text>
                  <Pressable
                    onPress={() => setSpoilerRevealed(true)}
                    style={({ pressed }) => ({
                      marginTop: 14,
                      paddingHorizontal: 16,
                      paddingVertical: 9,
                      borderRadius: RADIUS.md,
                      backgroundColor: COLORS.primary,
                      opacity: pressed ? 0.85 : 1,
                    })}
                  >
                    <Text
                      style={{
                        fontSize: 12.5,
                        fontWeight: '700',
                        color: COLORS.onBright,
                      }}
                    >
                      Révéler le classement
                    </Text>
                  </Pressable>
                </View>
              </Card>
            ) : classement.length > 0 ? (
              <Card noPadding style={{ overflow: 'hidden' }}>
                {tableHeader}
                {classement.map((row, idx) =>
                  renderStandingRow(row, idx, idx === classement.length - 1),
                )}
              </Card>
            ) : (
              <EmptyState
                title="Classement indisponible"
                description="Le classement de ce tournoi n’a pas encore été publié."
              />
            )}
          </View>
        ) : null}

        {/* Tab 3: Français */}
        {effectiveTab === 'francais' ? (
          <View style={{ marginHorizontal: 14, marginTop: 14, gap: 18 }}>
            {frenchStandings.length > 0 ? (
              <View>
                <SectionHeader
                  title={`Classement des Français (${frenchStandings.length})`}
                  accentColor={COLORS.french}
                />
                {spoilerActive ? (
                  <Card onPress={() => setSpoilerRevealed(true)} compact>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        paddingVertical: 6,
                      }}
                    >
                      <EyeOff size={15} color={COLORS.warnText} />
                      <Text
                        style={{
                          fontSize: 12.5,
                          fontWeight: '600',
                          color: COLORS.textSecondary,
                        }}
                      >
                        Classement masqué — toucher pour révéler
                      </Text>
                    </View>
                  </Card>
                ) : (
                  <Card noPadding style={{ overflow: 'hidden' }}>
                    {tableHeader}
                    {frenchStandings.map((row, idx) =>
                      renderStandingRow(
                        row,
                        idx,
                        idx === frenchStandings.length - 1,
                      ),
                    )}
                  </Card>
                )}
              </View>
            ) : null}

            <View>
              <SectionHeader
                title={`Parties des Français (${allFrenchGames.length})`}
                accentColor={COLORS.french}
              />
              {allFrenchGames.length > 0 ? (
                <View style={{ gap: 10 }}>
                  {allFrenchGames.map(({ game, round }) => (
                    <View key={`${round.id}-${game.id}`} style={{ gap: 4 }}>
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '700',
                          color: COLORS.primary,
                          paddingHorizontal: 2,
                        }}
                      >
                        {round.nom}
                      </Text>
                      <GameRowCard
                        game={game}
                        spoilerHidden={spoilerActive}
                        showBoardNumber
                        onPress={() => handleGamePress(game.id, round.id)}
                      />
                    </View>
                  ))}
                </View>
              ) : (
                <EmptyState
                  title="Aucune partie française"
                  description="Aucune partie impliquant un joueur français n’est enregistrée."
                />
              )}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
