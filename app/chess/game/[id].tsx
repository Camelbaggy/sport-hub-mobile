import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowLeft,
  ArrowUpDown,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Pause,
  Play,
  Radio,
  Share2,
  SkipBack,
  SkipForward,
  Sparkles,
  Zap,
} from 'lucide-react-native';

import {
  buildPlayerDeepLink,
  fetchLiveTournamentMerged,
  fetchTournamentDetail,
  findGameInTournament,
  flagCodeToEmoji,
  formatDisplayName,
  parseGameCompositeId,
} from '@/portals/chess/api';
import {
  ChessBoardSvg,
  EvalBar,
  TitleBadge,
  WinProbChart,
} from '@/portals/chess/components';
import {
  buildBoardSnapshots,
  buildWinCurveFromMoves,
  formatClock,
  formatEval,
  getLastKnownClocks,
} from '@/portals/chess/pgn';
import type {
  ChessGameResult,
  ChessMove,
  ChessMoveQuality,
  ChessPlayerInGame,
  ChessSideAnalysis,
  ChessTournamentDetail,
  ChessTurningPoint,
} from '@/portals/chess/types';
import { usePreferences } from '@/store/preferences';
import { EmptyState } from '@/ui';

type GameSubTab = 'board' | 'analyse' | 'coups';

function paramStr(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0]?.trim() ?? '';
  return val?.trim() ?? '';
}

function formatResultLabel(result: ChessGameResult): string {
  if (result === '1/2-1/2') return '½–½';
  if (result === '*') return 'En cours';
  return result;
}

function getQualityBadge(quality?: ChessMoveQuality): {
  symbol: string;
  color: string;
} | null {
  switch (quality) {
    case 'gaffe':
      return { symbol: '??', color: '#F87171' };
    case 'erreur':
      return { symbol: '?', color: '#FBBF24' };
    case 'imprecision':
      return { symbol: '?!', color: '#38BDF8' };
    default:
      return null;
  }
}

function getTurningPointStyle(type: ChessTurningPoint['type']): {
  label: string;
  bg: string;
  border: string;
  text: string;
} {
  switch (type) {
    case 'gaffe':
      return {
        label: 'Gaffe ??',
        bg: 'rgba(239, 68, 68, 0.16)',
        border: 'rgba(239, 68, 68, 0.40)',
        text: '#FCA5A5',
      };
    case 'erreur':
      return {
        label: 'Erreur ?',
        bg: 'rgba(245, 158, 11, 0.16)',
        border: 'rgba(245, 158, 11, 0.40)',
        text: '#FCD34D',
      };
    case 'imprecision':
      return {
        label: 'Imprécision ?!',
        bg: 'rgba(56, 189, 248, 0.16)',
        border: 'rgba(56, 189, 248, 0.40)',
        text: '#7DD3FC',
      };
    case 'bascule':
    default:
      return {
        label: 'Bascule',
        bg: 'rgba(139, 92, 246, 0.18)',
        border: 'rgba(139, 92, 246, 0.45)',
        text: '#DDD6FE',
      };
  }
}

function formatThinkSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '—';
  const rounded = Math.round(sec);
  const m = Math.floor(rounded / 60);
  const s = rounded % 60;
  if (m === 0) return `${s}s`;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

function PlayerBar({
  player,
  side,
  clockSec,
  onPressPlayer,
}: {
  player: ChessPlayerInGame;
  side: 'white' | 'black';
  clockSec: number | null;
  onPressPlayer?: () => void;
}) {
  const flag = flagCodeToEmoji(player.drapeau || player.fed);
  const displayName = formatDisplayName(player.nom);
  const isLowClock = clockSec !== null && clockSec <= 60;
  const canNavigate = Boolean(player.fide_id && onPressPlayer);

  return (
    <View className="flex-row items-center justify-between px-3 py-2 rounded-xl bg-slate-900/85 border border-slate-800/90">
      <Pressable
        onPress={canNavigate ? onPressPlayer : undefined}
        disabled={!canNavigate}
        style={({ pressed }) => [
          pressed && canNavigate ? { opacity: 0.75 } : undefined,
        ]}
        className="flex-row items-center gap-1.5 flex-1 pr-2"
      >
        <View
          className={`w-3 h-3 rounded-sm border ${
            side === 'white'
              ? 'bg-slate-100 border-slate-400'
              : 'bg-slate-800 border-slate-500'
          }`}
        />
        {flag ? <Text className="text-xs">{flag}</Text> : null}
        <TitleBadge title={player.titre} compact />
        <Text
          className={`text-sm font-semibold flex-shrink ${
            player.francais ? 'text-blue-200' : 'text-slate-100'
          }`}
          numberOfLines={1}
        >
          {displayName}
        </Text>
        {player.elo != null ? (
          <Text className="text-xs font-mono text-slate-400">
            {player.elo}
          </Text>
        ) : null}
      </Pressable>

      <View
        className={`flex-row items-center gap-1 px-2.5 py-1 rounded-lg border ${
          isLowClock
            ? 'bg-rose-500/20 border-rose-500/50'
            : 'bg-slate-950/90 border-slate-800'
        }`}
      >
        <Clock size={11} color={isLowClock ? '#FB7185' : '#94A3B8'} />
        <Text
          className={`text-xs font-mono font-bold ${
            isLowClock ? 'text-rose-300' : 'text-slate-200'
          }`}
        >
          {formatClock(clockSec)}
        </Text>
      </View>
    </View>
  );
}

function SideAnalysisCard({
  label,
  playerName,
  side,
  stats,
}: {
  label: string;
  playerName: string;
  side: 'white' | 'black';
  stats?: ChessSideAnalysis;
}) {
  return (
    <View className="flex-1 p-3 rounded-2xl bg-slate-900/80 border border-slate-800/90">
      <View className="flex-row items-center gap-1.5 mb-1">
        <View
          className={`w-2.5 h-2.5 rounded-sm border ${
            side === 'white'
              ? 'bg-slate-100 border-slate-400'
              : 'bg-slate-800 border-slate-500'
          }`}
        />
        <Text className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          {label}
        </Text>
      </View>
      <Text
        className="text-xs font-semibold text-slate-100 mb-2"
        numberOfLines={1}
      >
        {playerName}
      </Text>

      {stats ? (
        <View className="gap-1.5">
          <View className="flex-row items-baseline justify-between">
            <Text className="text-xs text-slate-400">Précision</Text>
            <Text className="text-lg font-extrabold font-mono text-violet-300">
              {stats.precision.toFixed(1)}%
            </Text>
          </View>
          <View className="flex-row items-center justify-between">
            <Text className="text-xs text-slate-400">ACPL</Text>
            <Text className="text-xs font-mono font-semibold text-slate-200">
              {Math.round(stats.acpl)}
            </Text>
          </View>
          <View className="h-px bg-slate-800 my-1" />
          <View className="flex-row items-center justify-between">
            <Text className="text-xs text-sky-300">Imprécisions</Text>
            <Text className="text-xs font-mono font-bold text-sky-300">
              {stats.imprecisions}
            </Text>
          </View>
          <View className="flex-row items-center justify-between">
            <Text className="text-xs text-amber-300">Erreurs</Text>
            <Text className="text-xs font-mono font-bold text-amber-300">
              {stats.erreurs}
            </Text>
          </View>
          <View className="flex-row items-center justify-between">
            <Text className="text-xs text-rose-300">Gaffes</Text>
            <Text className="text-xs font-mono font-bold text-rose-300">
              {stats.gaffes}
            </Text>
          </View>
        </View>
      ) : (
        <Text className="text-xs text-slate-500">Non analysé</Text>
      )}
    </View>
  );
}

export default function ChessGameViewerScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{
    id: string;
    tournamentId?: string;
    roundId?: string;
    live?: string;
  }>();

  const gameId = paramStr(params.id);
  const composite = useMemo(() => parseGameCompositeId(gameId), [gameId]);
  const resolvedTournamentId =
    paramStr(params.tournamentId) || composite?.tournamentId || '';
  const resolvedRoundId =
    paramStr(params.roundId) || composite?.roundId || '';
  const isLiveParam = paramStr(params.live) === '1';

  const { isSpoilerHidden } = usePreferences();
  const spoilerBase = isSpoilerHidden('chess');
  const [revealed, setRevealed] = useState(false);
  const spoilerActive = spoilerBase && !revealed;

  const [activeTab, setActiveTab] = useState<GameSubTab>('board');
  const [flipped, setFlipped] = useState(false);
  const [plyIdx, setPlyIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const initializedGameRef = useRef<string | null>(null);
  const prevSnapshotsLenRef = useRef<number>(0);

  const {
    data: tournament,
    isLoading,
    isError,
    isRefetching,
    refetch,
  } = useQuery<ChessTournamentDetail | null>({
    queryKey: [
      'chess',
      'game-tournament',
      resolvedTournamentId,
      resolvedRoundId,
      isLiveParam ? 'live' : 'auto',
    ],
    enabled: resolvedTournamentId.length > 0,
    queryFn: async () => {
      if (isLiveParam) {
        return fetchLiveTournamentMerged(
          resolvedTournamentId,
          resolvedRoundId || undefined,
        );
      }
      const detail = await fetchTournamentDetail(resolvedTournamentId);
      if (detail && detail.statut === 'en_cours') {
        const merged = await fetchLiveTournamentMerged(
          resolvedTournamentId,
          resolvedRoundId || undefined,
        );
        return merged ?? detail;
      }
      return detail;
    },
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return false;
      const found = findGameInTournament(
        data,
        gameId,
        resolvedRoundId || undefined,
      );
      if (found?.game.statut === 'en_cours') {
        return 30_000;
      }
      return false;
    },
  });

  const resolved = useMemo(() => {
    if (!tournament) return null;
    return findGameInTournament(
      tournament,
      gameId,
      resolvedRoundId || undefined,
    );
  }, [tournament, gameId, resolvedRoundId]);

  const game = resolved?.game ?? null;
  const round = resolved?.round ?? null;

  const snapshots = useMemo(
    () => buildBoardSnapshots(game?.coups ?? []),
    [game?.coups],
  );
  const maxPly = Math.max(0, snapshots.length - 1);

  // Initialize flip & initial ply when game loads, and auto-advance on live moves
  useEffect(() => {
    if (!game) return;
    if (initializedGameRef.current !== game.id) {
      initializedGameRef.current = game.id;
      setFlipped(Boolean(game.noirs.francais && !game.blancs.francais));
      setIsPlaying(false);
      setPlyIdx(spoilerActive ? 0 : Math.max(0, snapshots.length - 1));
      prevSnapshotsLenRef.current = snapshots.length;
      return;
    }

    const prevLen = prevSnapshotsLenRef.current;
    if (snapshots.length > prevLen && !spoilerActive) {
      setPlyIdx((current) => {
        if (current >= Math.max(0, prevLen - 1)) {
          return snapshots.length - 1;
        }
        return current;
      });
    } else if (plyIdx > maxPly) {
      setPlyIdx(maxPly);
    }
    prevSnapshotsLenRef.current = snapshots.length;
  }, [game, snapshots.length, spoilerActive, maxPly, plyIdx]);

  // Auto-play timer (900ms interval)
  useEffect(() => {
    if (!isPlaying) return;
    if (plyIdx >= maxPly) {
      setIsPlaying(false);
      return;
    }
    const timer = setInterval(() => {
      setPlyIdx((prev) => {
        if (prev >= maxPly) {
          setIsPlaying(false);
          return prev;
        }
        const next = prev + 1;
        if (next >= maxPly) {
          setIsPlaying(false);
        }
        return next;
      });
    }, 900);
    return () => clearInterval(timer);
  }, [isPlaying, maxPly, plyIdx]);

  const safePly = Math.min(Math.max(0, plyIdx), maxPly);
  const currentSnapshot = snapshots[safePly] ?? snapshots[0];
  const currentMove: ChessMove | undefined =
    safePly > 0 ? game?.coups[safePly - 1] : undefined;

  const clocks = useMemo(
    () => getLastKnownClocks(game?.coups ?? [], safePly),
    [game?.coups, safePly],
  );

  const winCurve = useMemo(() => {
    if (game?.analyse?.courbe && game.analyse.courbe.length > 0) {
      return game.analyse.courbe;
    }
    return buildWinCurveFromMoves(game?.coups ?? []);
  }, [game?.analyse?.courbe, game?.coups]);

  const fullMoveRows = useMemo(() => {
    const coups = game?.coups ?? [];
    const rows: Array<{
      moveNumber: number;
      white?: ChessMove;
      whitePly: number;
      black?: ChessMove;
      blackPly: number;
    }> = [];
    for (let i = 0; i < coups.length; i += 2) {
      rows.push({
        moveNumber: Math.floor(i / 2) + 1,
        white: coups[i],
        whitePly: i + 1,
        black: coups[i + 1],
        blackPly: i + 2,
      });
    }
    return rows;
  }, [game?.coups]);

  const boardSize = Math.max(220, Math.min(width - 64, 380));

  const goToPly = useCallback(
    (target: number) => {
      setIsPlaying(false);
      setPlyIdx(Math.min(Math.max(0, target), maxPly));
    },
    [maxPly],
  );

  const handleStepPrev = useCallback(() => {
    setIsPlaying(false);
    setPlyIdx((prev) => Math.max(0, prev - 1));
  }, []);

  const handleStepNext = useCallback(() => {
    setIsPlaying(false);
    setPlyIdx((prev) => Math.min(maxPly, prev + 1));
  }, [maxPly]);

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      if (!prev && safePly >= maxPly) {
        setPlyIdx(0);
      }
      return !prev;
    });
  }, [safePly, maxPly]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/chess' as Href);
    }
  };

  const handleShare = async () => {
    const url = `sporthub://chess/game/${encodeURIComponent(gameId)}`;
    const whiteName = game ? formatDisplayName(game.blancs.nom) : 'Blancs';
    const blackName = game ? formatDisplayName(game.noirs.nom) : 'Noirs';
    const title = `${whiteName} vs ${blackName}`;
    try {
      await Share.share({
        title,
        message: `${title}\n${url}`,
        url,
      });
    } catch {
      // Cancelled
    }
  };

  const handleOpenLichess = () => {
    if (!game?.url_lichess) return;
    Linking.openURL(game.url_lichess).catch(() => {});
  };

  const handlePlayerPress = (fideId?: string | null) => {
    if (!fideId) return;
    router.push(buildPlayerDeepLink(fideId) as Href);
  };

  const handleSelectPlyAndShowBoard = (ply: number) => {
    setIsPlaying(false);
    setPlyIdx(Math.min(Math.max(0, ply), maxPly));
    setActiveTab('board');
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
          <Text className="text-sm font-semibold text-slate-300">Partie</Text>
          <View className="w-9" />
        </View>
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#8B5CF6" />
          <Text className="text-xs text-slate-400 mt-3">
            Chargement de la partie…
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (isError || !tournament || !game) {
    return (
      <SafeAreaView className="flex-1 bg-[#0B1120]">
        <View className="flex-row items-center justify-between px-4 py-3 border-b border-slate-800/80">
          <Pressable
            onPress={handleBack}
            className="w-9 h-9 rounded-full bg-slate-900 border border-slate-800 items-center justify-center"
          >
            <ArrowLeft size={18} color="#E2E8F0" />
          </Pressable>
          <Text className="text-sm font-semibold text-slate-300">Partie</Text>
          <View className="w-9" />
        </View>
        <View className="flex-1 justify-center px-5">
          <EmptyState
            title="Partie introuvable"
            description="Impossible de retrouver cette partie dans le tournoi demandé."
            actionLabel="Réessayer"
            onAction={() => {
              void refetch();
            }}
          />
        </View>
      </SafeAreaView>
    );
  }

  const topPlayer = flipped ? game.blancs : game.noirs;
  const topSide: 'white' | 'black' = flipped ? 'white' : 'black';
  const topClock = flipped ? clocks.white : clocks.black;

  const bottomPlayer = flipped ? game.noirs : game.blancs;
  const bottomSide: 'white' | 'black' = flipped ? 'black' : 'white';
  const bottomClock = flipped ? clocks.black : clocks.white;

  const currentMoveNum = safePly > 0 ? Math.ceil(safePly / 2) : 0;
  const isWhiteMove = safePly > 0 && safePly % 2 === 1;
  const moveLabel =
    currentMove && safePly > 0
      ? `${currentMoveNum}${isWhiteMove ? '.' : '…'} ${currentMove.s}`
      : 'Position initiale';

  const turningPoints = game.analyse?.tournants ?? [];

  return (
    <SafeAreaView className="flex-1 bg-[#0B1120]" edges={['top', 'left', 'right']}>
      {/* Header */}
      <View className="px-4 py-2.5 border-b border-slate-800/80 bg-[#0B1120]">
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
              className="text-sm font-bold text-slate-50"
              numberOfLines={1}
            >
              {tournament.nom}
            </Text>
            <View className="flex-row items-center gap-1.5 mt-0.5">
              <Text className="text-[11px] text-slate-400" numberOfLines={1}>
                {round?.nom ?? game.ronde}
                {game.echiquier ? ` · Échiquier ${game.echiquier}` : ''}
              </Text>
              {game.statut === 'en_cours' ? (
                <View className="flex-row items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40">
                  <Radio size={9} color="#34D399" />
                  <Text className="text-[9px] font-bold uppercase text-emerald-300">
                    Direct
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          <View className="flex-row items-center gap-1.5">
            {game.url_lichess ? (
              <Pressable
                onPress={handleOpenLichess}
                style={({ pressed }) => [pressed ? { opacity: 0.7 } : undefined]}
                className="w-9 h-9 rounded-full bg-slate-900 border border-slate-800 items-center justify-center"
                accessibilityLabel="Ouvrir sur Lichess"
              >
                <ExternalLink size={15} color="#CBD5E1" />
              </Pressable>
            ) : null}
            <Pressable
              onPress={handleShare}
              style={({ pressed }) => [pressed ? { opacity: 0.7 } : undefined]}
              className="w-9 h-9 rounded-full bg-slate-900 border border-slate-800 items-center justify-center"
              accessibilityLabel="Partager la partie"
            >
              <Share2 size={15} color="#C4B5FD" />
            </Pressable>
          </View>
        </View>
      </View>

      {/* Sub-tabs */}
      <View className="mx-4 mt-3 flex-row bg-slate-900/90 p-1 rounded-xl border border-slate-800">
        {(
          [
            { id: 'board', label: 'Échiquier' },
            { id: 'analyse', label: 'Analyse' },
            { id: 'coups', label: 'Coups' },
          ] as const
        ).map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setActiveTab(tab.id)}
              className={`flex-1 py-2 rounded-lg items-center ${
                isSelected ? 'bg-[#8B5CF6]' : 'bg-transparent'
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  isSelected ? 'text-white' : 'text-slate-400'
                }`}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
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
        {/* Spoiler banner */}
        {spoilerBase ? (
          <View className="mx-4 mt-3 px-3.5 py-2 rounded-xl bg-violet-500/12 border border-violet-500/35 flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-2 flex-1">
              {spoilerActive ? (
                <EyeOff size={14} color="#C4B5FD" />
              ) : (
                <Eye size={14} color="#34D399" />
              )}
              <Text className="text-xs text-slate-200 flex-1">
                {spoilerActive
                  ? 'Résultat masqué (mode anti-spoiler)'
                  : `Résultat : ${formatResultLabel(game.resultat)}`}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                const nextRevealed = !revealed;
                setRevealed(nextRevealed);
                if (nextRevealed && safePly === 0 && maxPly > 0) {
                  setPlyIdx(maxPly);
                }
              }}
              className="px-2.5 py-1 rounded-lg bg-[#8B5CF6]"
            >
              <Text className="text-xs font-semibold text-white">
                {spoilerActive ? 'Révéler le résultat' : 'Masquer'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* TAB 1: ÉCHIQUIER */}
        {activeTab === 'board' ? (
          <View className="px-4 mt-3 gap-2.5">
            {/* Top player bar */}
            <PlayerBar
              player={topPlayer}
              side={topSide}
              clockSec={topClock}
              onPressPlayer={
                topPlayer.fide_id
                  ? () => handlePlayerPress(topPlayer.fide_id)
                  : undefined
              }
            />

            {/* EvalBar + ChessBoardSvg */}
            <View className="flex-row items-center justify-center gap-2">
              <EvalBar
                evalCp={currentMove?.e}
                mate={currentMove?.m}
                flipped={flipped}
                height={boardSize}
                width={24}
              />
              <ChessBoardSvg
                grid={currentSnapshot.grid}
                lastMove={currentSnapshot.lastMove}
                flipped={flipped}
                size={boardSize}
                onSwipePrev={handleStepPrev}
                onSwipeNext={handleStepNext}
              />
            </View>

            {/* Bottom player bar */}
            <PlayerBar
              player={bottomPlayer}
              side={bottomSide}
              clockSec={bottomClock}
              onPressPlayer={
                bottomPlayer.fide_id
                  ? () => handlePlayerPress(bottomPlayer.fide_id)
                  : undefined
              }
            />

            {/* Ply status + Result pill */}
            <View className="flex-row items-center justify-between px-3 py-2 rounded-xl bg-slate-900/75 border border-slate-800/80">
              <View className="flex-row items-center gap-2 flex-1">
                <Text className="text-xs font-mono text-slate-400">
                  Coup {safePly} / {maxPly}
                </Text>
                <Text className="text-xs font-bold text-slate-100">
                  {moveLabel}
                </Text>
                {currentMove &&
                (currentMove.e !== undefined || currentMove.m !== undefined) ? (
                  <View className="px-1.5 py-0.5 rounded bg-slate-800">
                    <Text className="text-[11px] font-mono font-semibold text-violet-300">
                      {formatEval(currentMove.e, currentMove.m)}
                    </Text>
                  </View>
                ) : null}
              </View>

              {!spoilerActive ? (
                <View className="px-2 py-0.5 rounded-md bg-violet-500/20 border border-violet-500/35">
                  <Text className="text-xs font-mono font-bold text-violet-200">
                    {formatResultLabel(game.resultat)}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Transport controls */}
            <View className="flex-row items-center justify-between gap-2">
              <Pressable
                onPress={() => goToPly(0)}
                disabled={safePly === 0}
                style={({ pressed }) => [pressed ? { opacity: 0.7 } : undefined]}
                className={`flex-1 py-2.5 rounded-xl items-center border ${
                  safePly === 0
                    ? 'bg-slate-900/40 border-slate-800/50 opacity-40'
                    : 'bg-slate-900 border-slate-800'
                }`}
                accessibilityLabel="Début de la partie"
              >
                <SkipBack size={17} color="#E2E8F0" />
              </Pressable>

              <Pressable
                onPress={handleStepPrev}
                disabled={safePly === 0}
                style={({ pressed }) => [pressed ? { opacity: 0.7 } : undefined]}
                className={`flex-1 py-2.5 rounded-xl items-center border ${
                  safePly === 0
                    ? 'bg-slate-900/40 border-slate-800/50 opacity-40'
                    : 'bg-slate-900 border-slate-800'
                }`}
                accessibilityLabel="Coup précédent"
              >
                <ChevronLeft size={19} color="#E2E8F0" />
              </Pressable>

              <Pressable
                onPress={handleTogglePlay}
                disabled={maxPly === 0}
                style={({ pressed }) => [pressed ? { opacity: 0.8 } : undefined]}
                className="flex-1 py-2.5 rounded-xl items-center bg-[#8B5CF6] border border-violet-400/50"
                accessibilityLabel={isPlaying ? 'Pause' : 'Lecture automatique'}
              >
                {isPlaying ? (
                  <Pause size={17} color="#FFFFFF" />
                ) : (
                  <Play size={17} color="#FFFFFF" />
                )}
              </Pressable>

              <Pressable
                onPress={handleStepNext}
                disabled={safePly >= maxPly}
                style={({ pressed }) => [pressed ? { opacity: 0.7 } : undefined]}
                className={`flex-1 py-2.5 rounded-xl items-center border ${
                  safePly >= maxPly
                    ? 'bg-slate-900/40 border-slate-800/50 opacity-40'
                    : 'bg-slate-900 border-slate-800'
                }`}
                accessibilityLabel="Coup suivant"
              >
                <ChevronRight size={19} color="#E2E8F0" />
              </Pressable>

              <Pressable
                onPress={() => goToPly(maxPly)}
                disabled={safePly >= maxPly}
                style={({ pressed }) => [pressed ? { opacity: 0.7 } : undefined]}
                className={`flex-1 py-2.5 rounded-xl items-center border ${
                  safePly >= maxPly
                    ? 'bg-slate-900/40 border-slate-800/50 opacity-40'
                    : 'bg-slate-900 border-slate-800'
                }`}
                accessibilityLabel="Fin de la partie"
              >
                <SkipForward size={17} color="#E2E8F0" />
              </Pressable>

              <Pressable
                onPress={() => setFlipped((prev) => !prev)}
                style={({ pressed }) => [pressed ? { opacity: 0.7 } : undefined]}
                className="flex-1 py-2.5 rounded-xl items-center bg-slate-900 border border-slate-800"
                accessibilityLabel="Retourner l'échiquier"
              >
                <ArrowUpDown size={17} color="#C4B5FD" />
              </Pressable>
            </View>

            {/* Opening / ECO */}
            {game.eco || game.ouverture ? (
              <View className="flex-row items-center gap-2 px-3 py-2 rounded-xl bg-slate-900/65 border border-slate-800/80">
                <BookOpen size={14} color="#A78BFA" />
                {game.eco ? (
                  <View className="px-1.5 py-0.5 rounded bg-violet-500/20 border border-violet-500/35">
                    <Text className="text-[11px] font-mono font-bold text-violet-300">
                      {game.eco}
                    </Text>
                  </View>
                ) : null}
                <Text
                  className="text-xs text-slate-200 flex-1"
                  numberOfLines={2}
                >
                  {game.ouverture || 'Ouverture'}
                </Text>
              </View>
            ) : null}

            {/* Turning points quick-jump pills */}
            {turningPoints.length > 0 ? (
              <View className="gap-1.5">
                <View className="flex-row items-center gap-1.5">
                  <Zap size={13} color="#FBBF24" />
                  <Text className="text-xs font-semibold text-slate-300">
                    Tournants clés
                  </Text>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8 }}
                >
                  {turningPoints.map((tp, idx) => {
                    const style = getTurningPointStyle(tp.type);
                    const isActive = safePly === tp.demi_coup;
                    return (
                      <Pressable
                        key={`${tp.demi_coup}-${idx}`}
                        onPress={() => goToPly(tp.demi_coup)}
                        style={{
                          backgroundColor: style.bg,
                          borderColor: isActive ? '#8B5CF6' : style.border,
                        }}
                        className="px-2.5 py-1.5 rounded-full border flex-row items-center gap-1.5"
                      >
                        <Text
                          style={{ color: style.text }}
                          className="text-[11px] font-mono font-bold"
                        >
                          {tp.coup}
                          {tp.camp === 'blancs' ? '.' : '…'}
                          {tp.san}
                        </Text>
                        <Text className="text-[10px] text-slate-300">
                          {tp.eval}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            {/* Deterministic French summary card */}
            {game.resume ? (
              <View className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800/90">
                <View className="flex-row items-center gap-1.5 mb-2">
                  <Sparkles size={14} color="#A78BFA" />
                  <Text className="text-xs font-bold uppercase tracking-wider text-violet-300">
                    Résumé de la partie
                  </Text>
                </View>
                {spoilerActive ? (
                  <Pressable
                    onPress={() => setRevealed(true)}
                    className="py-2.5 px-3 rounded-xl bg-slate-800/90 border border-slate-700 flex-row items-center justify-center gap-2"
                  >
                    <EyeOff size={14} color="#C4B5FD" />
                    <Text className="text-xs font-medium text-slate-200">
                      Résumé masqué — toucher pour révéler
                    </Text>
                  </Pressable>
                ) : (
                  <Text className="text-xs leading-5 text-slate-200">
                    {game.resume}
                  </Text>
                )}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* TAB 2: ANALYSE */}
        {activeTab === 'analyse' ? (
          <View className="px-4 mt-3 gap-4">
            {/* WinProbChart */}
            <View className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800/90">
              <View className="flex-row items-center justify-between mb-2">
                <View className="flex-row items-center gap-1.5">
                  <Activity size={14} color="#A78BFA" />
                  <Text className="text-xs font-bold uppercase tracking-wider text-slate-200">
                    Probabilité de gain
                  </Text>
                </View>
                <Text className="text-[11px] text-slate-400">
                  Touchez pour sauter au coup
                </Text>
              </View>
              {winCurve.length > 0 ? (
                <WinProbChart
                  curve={winCurve}
                  turningPoints={turningPoints}
                  currentPly={safePly}
                  onSelectPly={handleSelectPlyAndShowBoard}
                  height={120}
                />
              ) : (
                <Text className="text-xs text-slate-500 py-4 text-center">
                  Aucune évaluation disponible pour cette partie.
                </Text>
              )}
            </View>

            {/* Side-by-side accuracy & mistakes */}
            <View className="flex-row gap-2.5">
              <SideAnalysisCard
                label="Blancs"
                playerName={formatDisplayName(game.blancs.nom)}
                side="white"
                stats={game.analyse?.blancs}
              />
              <SideAnalysisCard
                label="Noirs"
                playerName={formatDisplayName(game.noirs.nom)}
                side="black"
                stats={game.analyse?.noirs}
              />
            </View>

            {/* Time management card */}
            {game.analyse?.temps ? (
              <View className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800/90 gap-2.5">
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-1.5">
                    <Clock size={14} color="#A78BFA" />
                    <Text className="text-xs font-bold uppercase tracking-wider text-slate-200">
                      Gestion du temps
                    </Text>
                  </View>
                  {game.analyse.temps.increment > 0 ? (
                    <View className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700">
                      <Text className="text-[10px] font-mono text-slate-300">
                        +{game.analyse.temps.increment}s / coup
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View className="flex-row gap-2.5">
                  <View className="flex-1 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                    <View className="flex-row items-center justify-between mb-1">
                      <Text className="text-[11px] font-semibold text-slate-300">
                        Blancs
                      </Text>
                      {game.analyse.temps.zeitnot.blancs ? (
                        <View className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/40">
                          <Text className="text-[9px] font-bold text-rose-300">
                            ZEITNOT
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    {game.analyse.temps.plus_long.blancs ? (
                      <Text className="text-xs text-slate-200">
                        Plus longue réflexion :{' '}
                        <Text className="font-mono font-bold text-violet-300">
                          {formatThinkSeconds(
                            game.analyse.temps.plus_long.blancs.sec,
                          )}
                        </Text>{' '}
                        ({game.analyse.temps.plus_long.blancs.coup}.{' '}
                        {game.analyse.temps.plus_long.blancs.san})
                      </Text>
                    ) : (
                      <Text className="text-xs text-slate-500">
                        Données non disponibles
                      </Text>
                    )}
                  </View>

                  <View className="flex-1 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                    <View className="flex-row items-center justify-between mb-1">
                      <Text className="text-[11px] font-semibold text-slate-300">
                        Noirs
                      </Text>
                      {game.analyse.temps.zeitnot.noirs ? (
                        <View className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/40">
                          <Text className="text-[9px] font-bold text-rose-300">
                            ZEITNOT
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    {game.analyse.temps.plus_long.noirs ? (
                      <Text className="text-xs text-slate-200">
                        Plus longue réflexion :{' '}
                        <Text className="font-mono font-bold text-violet-300">
                          {formatThinkSeconds(
                            game.analyse.temps.plus_long.noirs.sec,
                          )}
                        </Text>{' '}
                        ({game.analyse.temps.plus_long.noirs.coup}…{' '}
                        {game.analyse.temps.plus_long.noirs.san})
                      </Text>
                    ) : (
                      <Text className="text-xs text-slate-500">
                        Données non disponibles
                      </Text>
                    )}
                  </View>
                </View>
              </View>
            ) : null}

            {/* Turning points detailed list */}
            {turningPoints.length > 0 ? (
              <View className="gap-2">
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 px-1">
                  Tournants de la partie ({turningPoints.length})
                </Text>
                {turningPoints.map((tp, idx) => {
                  const style = getTurningPointStyle(tp.type);
                  return (
                    <Pressable
                      key={`${tp.demi_coup}-${idx}`}
                      onPress={() => handleSelectPlyAndShowBoard(tp.demi_coup)}
                      style={({ pressed }) => [
                        pressed ? { opacity: 0.8 } : undefined,
                      ]}
                      className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex-row items-center justify-between gap-2"
                    >
                      <View className="flex-row items-center gap-2.5 flex-1">
                        <View
                          style={{
                            backgroundColor: style.bg,
                            borderColor: style.border,
                          }}
                          className="px-2 py-1 rounded-lg border"
                        >
                          <Text
                            style={{ color: style.text }}
                            className="text-[11px] font-bold"
                          >
                            {style.label}
                          </Text>
                        </View>
                        <View className="flex-1">
                          <Text className="text-sm font-mono font-bold text-slate-100">
                            {tp.coup}
                            {tp.camp === 'blancs' ? '.' : '…'} {tp.san}
                          </Text>
                          <Text className="text-[11px] text-slate-400">
                            {Math.round(tp.avant_wp)}% →{' '}
                            {Math.round(tp.apres_wp)}% (Δ{' '}
                            {tp.delta_wp > 0 ? '+' : ''}
                            {Math.round(tp.delta_wp)}%)
                          </Text>
                        </View>
                      </View>
                      <View className="px-2 py-1 rounded bg-slate-800">
                        <Text className="text-xs font-mono font-semibold text-violet-300">
                          {tp.eval}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* TAB 3: COUPS */}
        {activeTab === 'coups' ? (
          <View className="px-4 mt-3">
            {fullMoveRows.length > 0 ? (
              <View className="rounded-2xl overflow-hidden border border-slate-800 bg-slate-900/50">
                <View className="flex-row items-center px-3 py-2 bg-slate-900 border-b border-slate-800">
                  <Text className="w-10 text-[10px] font-bold uppercase text-slate-400">
                    #
                  </Text>
                  <Text className="flex-1 text-[10px] font-bold uppercase text-slate-400">
                    Blancs
                  </Text>
                  <Text className="flex-1 text-[10px] font-bold uppercase text-slate-400">
                    Noirs
                  </Text>
                </View>
                {fullMoveRows.map((row) => {
                  const whiteBadge = getQualityBadge(row.white?.k);
                  const blackBadge = getQualityBadge(row.black?.k);
                  const isWhiteActive = safePly === row.whitePly;
                  const isBlackActive = safePly === row.blackPly;

                  return (
                    <View
                      key={row.moveNumber}
                      className={`flex-row items-center border-b border-slate-800/60 ${
                        row.moveNumber % 2 === 0
                          ? 'bg-slate-900/35'
                          : 'bg-slate-900/15'
                      }`}
                    >
                      <Text className="w-10 px-3 py-2.5 text-xs font-mono text-slate-500">
                        {row.moveNumber}.
                      </Text>

                      {/* White move */}
                      <Pressable
                        onPress={() =>
                          handleSelectPlyAndShowBoard(row.whitePly)
                        }
                        className={`flex-1 flex-row items-center justify-between px-2.5 py-2.5 rounded-lg my-0.5 mr-1 ${
                          isWhiteActive ? 'bg-[#8B5CF6]/30' : 'bg-transparent'
                        }`}
                      >
                        <View className="flex-row items-center gap-1">
                          <Text
                            className={`text-sm font-mono ${
                              isWhiteActive
                                ? 'font-bold text-white'
                                : 'font-medium text-slate-100'
                            }`}
                          >
                            {row.white?.s ?? ''}
                          </Text>
                          {whiteBadge ? (
                            <Text
                              style={{ color: whiteBadge.color }}
                              className="text-xs font-mono font-bold"
                            >
                              {whiteBadge.symbol}
                            </Text>
                          ) : null}
                        </View>
                        {row.white &&
                        (row.white.e !== undefined ||
                          row.white.m !== undefined) ? (
                          <Text className="text-[10px] font-mono text-slate-400">
                            {formatEval(row.white.e, row.white.m)}
                          </Text>
                        ) : null}
                      </Pressable>

                      {/* Black move */}
                      {row.black ? (
                        <Pressable
                          onPress={() =>
                            handleSelectPlyAndShowBoard(row.blackPly)
                          }
                          className={`flex-1 flex-row items-center justify-between px-2.5 py-2.5 rounded-lg my-0.5 mr-1.5 ${
                            isBlackActive ? 'bg-[#8B5CF6]/30' : 'bg-transparent'
                          }`}
                        >
                          <View className="flex-row items-center gap-1">
                            <Text
                              className={`text-sm font-mono ${
                                isBlackActive
                                  ? 'font-bold text-white'
                                  : 'font-medium text-slate-100'
                              }`}
                            >
                              {row.black.s}
                            </Text>
                            {blackBadge ? (
                              <Text
                                style={{ color: blackBadge.color }}
                                className="text-xs font-mono font-bold"
                              >
                                {blackBadge.symbol}
                              </Text>
                            ) : null}
                          </View>
                          {row.black.e !== undefined ||
                          row.black.m !== undefined ? (
                            <Text className="text-[10px] font-mono text-slate-400">
                              {formatEval(row.black.e, row.black.m)}
                            </Text>
                          ) : null}
                        </Pressable>
                      ) : (
                        <View className="flex-1" />
                      )}
                    </View>
                  );
                })}
              </View>
            ) : (
              <EmptyState
                title="Aucun coup enregistré"
                description="Les coups de cette partie ne sont pas encore disponibles."
              />
            )}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
