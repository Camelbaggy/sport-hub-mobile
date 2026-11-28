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
  ArrowLeft,
  Calendar,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Flag,
  MapPin,
  Radio,
  Share2,
  Trophy,
  Users,
} from 'lucide-react-native';

import {
  buildGameDeepLink,
  buildPlayerDeepLink,
  fetchLiveTournamentMerged,
  fetchTournamentDetail,
  flagCodeToEmoji,
  formatDisplayName,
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
import { EmptyState } from '@/ui';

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
      bg: 'rgba(16, 185, 129, 0.16)',
      border: 'rgba(16, 185, 129, 0.45)',
      text: '#34D399',
      pulse: true,
    };
  }
  if (statut === 'termine') {
    return {
      label: 'Terminé',
      bg: 'rgba(148, 163, 184, 0.14)',
      border: 'rgba(148, 163, 184, 0.30)',
      text: '#CBD5E1',
      pulse: false,
    };
  }
  return {
    label: 'À venir',
    bg: 'rgba(139, 92, 246, 0.16)',
    border: 'rgba(139, 92, 246, 0.40)',
    text: '#C4B5FD',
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

  const renderStandingRow = (row: ChessStandingEntry, index: number) => {
    const flag = flagCodeToEmoji(row.drapeau || row.fed);
    const displayName = formatDisplayName(row.nom);
    const hasLink = Boolean(row.fide_id && row.fide_id.trim().length > 0);
    const diff = row.diff_elo;
    const diffColor =
      diff !== null && diff !== undefined
        ? diff > 0
          ? 'text-emerald-400'
          : diff < 0
            ? 'text-rose-400'
            : 'text-slate-400'
        : 'text-slate-500';
    const diffLabel =
      diff !== null && diff !== undefined
        ? `${diff > 0 ? '+' : ''}${diff}`
        : '—';

    return (
      <Pressable
        key={`${row.fide_id || row.nom}-${row.rang}-${index}`}
        onPress={hasLink ? () => handlePlayerPress(row.fide_id) : undefined}
        disabled={!hasLink}
        style={({ pressed }) => [
          pressed && hasLink ? { opacity: 0.78 } : undefined,
        ]}
        className={`flex-row items-center px-3 py-2.5 border-b border-slate-800/70 ${
          row.francais
            ? 'bg-blue-500/12 border-l-2 border-l-blue-400'
            : index % 2 === 0
              ? 'bg-slate-900/40'
              : 'bg-slate-900/15'
        }`}
      >
        <View className="w-9 items-center">
          <Text
            className={`text-xs font-bold ${
              row.rang <= 3 ? 'text-amber-300 text-sm' : 'text-slate-400'
            }`}
          >
            {formatRankDisplay(row.rang)}
          </Text>
        </View>

        <View className="flex-1 pr-2">
          <View className="flex-row items-center gap-1.5">
            {flag ? <Text className="text-xs">{flag}</Text> : null}
            <TitleBadge title={row.titre} compact />
            <Text
              className={`flex-1 text-sm ${
                row.francais
                  ? 'font-semibold text-blue-200'
                  : 'font-medium text-slate-100'
              }`}
              numberOfLines={1}
            >
              {displayName}
            </Text>
          </View>
          <View className="flex-row items-center gap-2 mt-0.5">
            {row.elo != null ? (
              <Text className="text-[11px] font-mono text-slate-400">
                Elo {row.elo}
              </Text>
            ) : null}
            {row.perf != null ? (
              <Text className="text-[11px] font-mono text-violet-300">
                Perf {row.perf}
              </Text>
            ) : null}
          </View>
        </View>

        <View className="w-16 items-end">
          <Text className="text-sm font-bold font-mono text-slate-100">
            {formatScore(row.score)}
            <Text className="text-[11px] font-normal text-slate-400">
              /{row.jouees}
            </Text>
          </Text>
        </View>

        <View className="w-12 items-end">
          <Text className={`text-xs font-mono font-semibold ${diffColor}`}>
            {diffLabel}
          </Text>
        </View>
      </Pressable>
    );
  };

  if (isLoading && !tournament) {
    return (
      <SafeAreaView className="flex-1 bg-[#0B1120]">
        <View className="flex-row items-center justify-between px-4 py-3 border-b border-slate-800/80">
          <Pressable
            onPress={handleBack}
            className="w-9 h-9 rounded-full bg-slate-900 border border-slate-800 items-center justify-center"
          >
            <ArrowLeft size={18} color="#E2E8F0" />
          </Pressable>
          <Text className="text-sm font-semibold text-slate-300">Tournoi</Text>
          <View className="w-9" />
        </View>
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#8B5CF6" />
          <Text className="text-xs text-slate-400 mt-3">
            Chargement du tournoi…
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (isError || !tournament) {
    return (
      <SafeAreaView className="flex-1 bg-[#0B1120]">
        <View className="flex-row items-center justify-between px-4 py-3 border-b border-slate-800/80">
          <Pressable
            onPress={handleBack}
            className="w-9 h-9 rounded-full bg-slate-900 border border-slate-800 items-center justify-center"
          >
            <ArrowLeft size={18} color="#E2E8F0" />
          </Pressable>
          <Text className="text-sm font-semibold text-slate-300">Tournoi</Text>
          <View className="w-9" />
        </View>
        <View className="flex-1 justify-center px-5">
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

  const statusBadge = getStatusBadge(
    tournament.statut,
    Boolean(tournament.isLiveMerged || isLiveParam),
  );
  const dateRange = formatDateRange(tournament.debut, tournament.fin);

  return (
    <SafeAreaView className="flex-1 bg-[#0B1120]" edges={['top', 'left', 'right']}>
      {/* Sticky top header */}
      <View className="px-4 py-3 border-b border-slate-800/80 bg-[#0B1120]">
        <View className="flex-row items-center justify-between gap-2">
          <Pressable
            onPress={handleBack}
            style={({ pressed }) => [pressed ? { opacity: 0.7 } : undefined]}
            className="w-9 h-9 rounded-full bg-slate-900 border border-slate-800 items-center justify-center"
            accessibilityLabel="Retour"
          >
            <ArrowLeft size={18} color="#E2E8F0" />
          </Pressable>

          <View className="flex-1 px-1">
            <Text
              className="text-base font-bold text-slate-50"
              numberOfLines={2}
            >
              {tournament.nom}
            </Text>
          </View>

          <Pressable
            onPress={handleShare}
            style={({ pressed }) => [pressed ? { opacity: 0.7 } : undefined]}
            className="w-9 h-9 rounded-full bg-slate-900 border border-slate-800 items-center justify-center"
            accessibilityLabel="Partager le tournoi"
          >
            <Share2 size={16} color="#C4B5FD" />
          </Pressable>
        </View>

        <View className="flex-row flex-wrap items-center gap-2 mt-2.5">
          <ChessCategoryBadge category={tournament.categorie} compact />
          <View
            style={{
              backgroundColor: statusBadge.bg,
              borderColor: statusBadge.border,
            }}
            className="flex-row items-center gap-1.5 px-2.5 py-0.5 rounded-full border"
          >
            {statusBadge.pulse ? (
              <Radio size={11} color={statusBadge.text} />
            ) : null}
            <Text
              style={{ color: statusBadge.text }}
              className="text-[11px] font-semibold"
            >
              {statusBadge.label}
            </Text>
          </View>
          {tournament.nb_joueurs ? (
            <View className="flex-row items-center gap-1 px-2 py-0.5 rounded-full bg-slate-900 border border-slate-800">
              <Users size={11} color="#94A3B8" />
              <Text className="text-[11px] text-slate-300">
                {tournament.nb_joueurs} joueurs
              </Text>
            </View>
          ) : null}
          {tournament.nb_francais > 0 ? (
            <View className="flex-row items-center gap-1 px-2 py-0.5 rounded-full bg-blue-500/15 border border-blue-400/30">
              <Text className="text-[11px]">🇫🇷</Text>
              <Text className="text-[11px] font-semibold text-blue-300">
                {tournament.nb_francais}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              void refetch();
            }}
            tintColor="#8B5CF6"
            colors={['#8B5CF6']}
          />
        }
      >
        {/* Spoiler toggle banner */}
        {spoilerBase ? (
          <View className="mx-4 mt-3 px-3.5 py-2.5 rounded-xl bg-violet-500/12 border border-violet-500/35 flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-2 flex-1">
              {spoilerActive ? (
                <EyeOff size={15} color="#C4B5FD" />
              ) : (
                <Eye size={15} color="#34D399" />
              )}
              <Text className="text-xs text-slate-200 flex-1">
                {spoilerActive
                  ? 'Mode anti-spoiler actif : résultats masqués'
                  : 'Résultats révélés pour cette session'}
              </Text>
            </View>
            <Pressable
              onPress={() => setSpoilerRevealed((prev) => !prev)}
              className="px-2.5 py-1 rounded-lg bg-violet-600/80"
            >
              <Text className="text-xs font-semibold text-white">
                {spoilerActive ? 'Révéler' : 'Masquer'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Metadata & action bar */}
        <View className="mx-4 mt-3 p-3.5 rounded-2xl bg-slate-900/75 border border-slate-800/90 gap-3">
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <FollowChessButton
              entityType="tournament"
              entityId={tournament.id}
              entityName={tournament.nom}
              ruleValue={tournament.categorie}
            />
            {tournament.url_lichess ? (
              <Pressable
                onPress={handleOpenLichess}
                style={({ pressed }) => [pressed ? { opacity: 0.8 } : undefined]}
                className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-800 border border-slate-700"
              >
                <ExternalLink size={13} color="#C4B5FD" />
                <Text className="text-xs font-semibold text-violet-300">
                  Lichess
                </Text>
              </Pressable>
            ) : null}
          </View>

          <View className="flex-row flex-wrap gap-x-4 gap-y-1.5">
            {tournament.lieu ? (
              <View className="flex-row items-center gap-1.5">
                <MapPin size={13} color="#94A3B8" />
                <Text className="text-xs text-slate-300">{tournament.lieu}</Text>
              </View>
            ) : null}
            {dateRange ? (
              <View className="flex-row items-center gap-1.5">
                <Calendar size={13} color="#94A3B8" />
                <Text className="text-xs text-slate-300">{dateRange}</Text>
              </View>
            ) : null}
            {tournament.cadence || tournament.cadence_fide ? (
              <View className="flex-row items-center gap-1.5">
                <Clock size={13} color="#94A3B8" />
                <Text className="text-xs text-slate-300">
                  {tournament.cadence || tournament.cadence_fide}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Main tabs */}
        <View className="mx-4 mt-4 flex-row bg-slate-900/90 p-1 rounded-xl border border-slate-800">
          {rondes.length > 0 ? (
            <Pressable
              onPress={() => setActiveTab('rondes')}
              className={`flex-1 py-2 rounded-lg items-center ${
                effectiveTab === 'rondes' ? 'bg-[#8B5CF6]' : 'bg-transparent'
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  effectiveTab === 'rondes' ? 'text-white' : 'text-slate-400'
                }`}
              >
                Rondes & Parties
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={() => setActiveTab('classement')}
            className={`flex-1 py-2 rounded-lg items-center ${
              effectiveTab === 'classement' ? 'bg-[#8B5CF6]' : 'bg-transparent'
            }`}
          >
            <Text
              className={`text-xs font-semibold ${
                effectiveTab === 'classement' ? 'text-white' : 'text-slate-400'
              }`}
            >
              Classement
            </Text>
          </Pressable>

          {hasFrenchTab ? (
            <Pressable
              onPress={() => setActiveTab('francais')}
              className={`flex-1 py-2 rounded-lg items-center ${
                effectiveTab === 'francais' ? 'bg-[#8B5CF6]' : 'bg-transparent'
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  effectiveTab === 'francais' ? 'text-white' : 'text-slate-400'
                }`}
              >
                🇫🇷 Français
              </Text>
            </Pressable>
          ) : null}
        </View>

        {/* Tab 1: Rondes & Parties */}
        {effectiveTab === 'rondes' ? (
          <View className="mt-4">
            {rondes.length > 0 ? (
              <>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
                >
                  {rondes.map((round) => {
                    const isSelected = round.id === effectiveRoundId;
                    const isOngoing = round.statut === 'en_cours';
                    return (
                      <Pressable
                        key={round.id}
                        onPress={() => setSelectedRoundId(round.id)}
                        className={`flex-row items-center gap-1.5 px-3 py-1.5 rounded-full border ${
                          isSelected
                            ? 'bg-[#8B5CF6]/25 border-[#8B5CF6]'
                            : 'bg-slate-900/80 border-slate-800'
                        }`}
                      >
                        {isOngoing ? (
                          <View className="w-2 h-2 rounded-full bg-emerald-400" />
                        ) : null}
                        <Text
                          className={`text-xs font-semibold ${
                            isSelected ? 'text-violet-200' : 'text-slate-300'
                          }`}
                        >
                          {round.nom}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <View className="mx-4 mt-3 flex-row items-center justify-between">
                  <Text className="text-xs font-medium text-slate-400">
                    {activeRound?.nom ?? 'Ronde'} · {displayedRoundGames.length}{' '}
                    {displayedRoundGames.length > 1 ? 'parties' : 'partie'}
                  </Text>
                  <Pressable
                    onPress={() => setFrenchOnly((prev) => !prev)}
                    className={`flex-row items-center gap-1.5 px-3 py-1 rounded-full border ${
                      frenchOnly
                        ? 'bg-blue-500/20 border-blue-400/60'
                        : 'bg-slate-900 border-slate-800'
                    }`}
                  >
                    <Flag
                      size={12}
                      color={frenchOnly ? '#60A5FA' : '#94A3B8'}
                    />
                    <Text
                      className={`text-xs font-semibold ${
                        frenchOnly ? 'text-blue-200' : 'text-slate-400'
                      }`}
                    >
                      Français uniquement
                    </Text>
                  </Pressable>
                </View>

                <View className="mx-4 mt-3 gap-2.5">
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
              <View className="mx-4">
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
          <View className="mx-4 mt-4">
            {spoilerActive ? (
              <View className="p-6 rounded-2xl bg-slate-900/70 border border-slate-800 items-center">
                <EyeOff size={24} color="#C4B5FD" />
                <Text className="text-sm font-semibold text-slate-100 mt-3 text-center">
                  Classement masqué (Mode anti-spoiler)
                </Text>
                <Text className="text-xs text-slate-400 mt-1 text-center">
                  Touchez le bouton ci-dessous pour afficher le classement.
                </Text>
                <Pressable
                  onPress={() => setSpoilerRevealed(true)}
                  className="mt-4 px-4 py-2 rounded-xl bg-[#8B5CF6]"
                >
                  <Text className="text-xs font-semibold text-white">
                    Révéler le classement
                  </Text>
                </Pressable>
              </View>
            ) : classement.length > 0 ? (
              <View className="rounded-2xl overflow-hidden border border-slate-800 bg-slate-900/50">
                <View className="flex-row items-center px-3 py-2 bg-slate-900 border-b border-slate-800">
                  <Text className="w-9 text-[10px] font-bold uppercase tracking-wider text-slate-400 text-center">
                    Rg
                  </Text>
                  <Text className="flex-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Joueur
                  </Text>
                  <Text className="w-16 text-[10px] font-bold uppercase tracking-wider text-slate-400 text-right">
                    Pts
                  </Text>
                  <Text className="w-12 text-[10px] font-bold uppercase tracking-wider text-slate-400 text-right">
                    Δ Elo
                  </Text>
                </View>
                {classement.map((row, idx) => renderStandingRow(row, idx))}
              </View>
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
          <View className="mx-4 mt-4 gap-5">
            {frenchStandings.length > 0 ? (
              <View>
                <View className="flex-row items-center gap-2 mb-2.5">
                  <Trophy size={15} color="#60A5FA" />
                  <Text className="text-sm font-bold text-slate-100">
                    Classement des Français ({frenchStandings.length})
                  </Text>
                </View>
                {spoilerActive ? (
                  <Pressable
                    onPress={() => setSpoilerRevealed(true)}
                    className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 flex-row items-center justify-center gap-2"
                  >
                    <EyeOff size={15} color="#C4B5FD" />
                    <Text className="text-xs font-semibold text-slate-200">
                      Classement masqué — toucher pour révéler
                    </Text>
                  </Pressable>
                ) : (
                  <View className="rounded-2xl overflow-hidden border border-slate-800 bg-slate-900/50">
                    <View className="flex-row items-center px-3 py-2 bg-slate-900 border-b border-slate-800">
                      <Text className="w-9 text-[10px] font-bold uppercase tracking-wider text-slate-400 text-center">
                        Rg
                      </Text>
                      <Text className="flex-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Joueur
                      </Text>
                      <Text className="w-16 text-[10px] font-bold uppercase tracking-wider text-slate-400 text-right">
                        Pts
                      </Text>
                      <Text className="w-12 text-[10px] font-bold uppercase tracking-wider text-slate-400 text-right">
                        Δ Elo
                      </Text>
                    </View>
                    {frenchStandings.map((row, idx) =>
                      renderStandingRow(row, idx),
                    )}
                  </View>
                )}
              </View>
            ) : null}

            <View>
              <Text className="text-sm font-bold text-slate-100 mb-2.5">
                Parties des Français ({allFrenchGames.length})
              </Text>
              {allFrenchGames.length > 0 ? (
                <View className="gap-2.5">
                  {allFrenchGames.map(({ game, round }) => (
                    <View key={`${round.id}-${game.id}`} className="gap-1">
                      <Text className="text-[11px] font-semibold text-violet-300 px-1">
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
