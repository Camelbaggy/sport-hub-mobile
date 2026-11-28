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
import {
  Badge,
  Card,
  COLORS,
  EmptyState,
  RADIUS,
  ScorePill,
  ScreenHeader,
  SectionHeader,
  TabsBar,
  type TabBarItem,
  TABULAR_NUMS,
} from '@/ui';

type GameSubTab = 'board' | 'analyse' | 'coups';

const GAME_TABS: TabBarItem<GameSubTab>[] = [
  { key: 'board', label: 'Échiquier' },
  { key: 'analyse', label: 'Analyse' },
  { key: 'coups', label: 'Coups' },
];

function paramStr(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0]?.trim() ?? '';
  return val?.trim() ?? '';
}

function formatResultLabel(result: ChessGameResult): string {
  if (result === '1/2-1/2') return '½–½';
  if (result === '*') return 'LIVE';
  return result;
}

function getQualityBadge(quality?: ChessMoveQuality): {
  symbol: string;
  color: string;
} | null {
  switch (quality) {
    case 'gaffe':
      return { symbol: '??', color: COLORS.lossText };
    case 'erreur':
      return { symbol: '?', color: COLORS.elo };
    case 'imprecision':
      return { symbol: '?!', color: COLORS.primary };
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
        bg: COLORS.liveSoft,
        border: COLORS.liveBorder,
        text: COLORS.liveText,
      };
    case 'erreur':
      return {
        label: 'Erreur ?',
        bg: COLORS.warnSoft,
        border: 'rgba(245, 158, 11, 0.40)',
        text: COLORS.warnText,
      };
    case 'imprecision':
      return {
        label: 'Imprécision ?!',
        bg: COLORS.primarySoft,
        border: 'rgba(56, 189, 248, 0.40)',
        text: COLORS.primary,
      };
    case 'bascule':
    default:
      return {
        label: 'Bascule',
        bg: 'rgba(167, 139, 250, 0.16)',
        border: 'rgba(167, 139, 250, 0.40)',
        text: '#C4B5FD',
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
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 11,
        paddingVertical: 8,
        borderRadius: RADIUS.tile,
        backgroundColor: player.francais ? '#162033' : COLORS.surface,
        borderWidth: 1,
        borderColor: player.francais ? COLORS.borderFrench : COLORS.border,
        ...(player.francais
          ? { borderLeftWidth: 3, borderLeftColor: COLORS.french }
          : {}),
      }}
    >
      <Pressable
        onPress={canNavigate ? onPressPlayer : undefined}
        disabled={!canNavigate}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          flex: 1,
          paddingRight: 8,
          opacity: pressed && canNavigate ? 0.75 : 1,
        })}
      >
        <View
          style={{
            width: 10,
            height: 10,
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
            fontSize: 13.5,
            fontWeight: '700',
            flexShrink: 1,
            color: player.francais ? '#BFDBFE' : COLORS.text,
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
      </Pressable>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          paddingHorizontal: 9,
          paddingVertical: 4.5,
          borderRadius: RADIUS.sm,
          borderWidth: 1,
          backgroundColor: isLowClock ? COLORS.liveSoft : COLORS.surfaceInset,
          borderColor: isLowClock ? COLORS.liveBorder : COLORS.border,
        }}
      >
        <Clock size={11} color={isLowClock ? COLORS.liveText : COLORS.textMuted} />
        <Text
          style={[
            TABULAR_NUMS,
            {
              fontSize: 12.5,
              fontWeight: '800',
              fontFamily: 'monospace',
              color: isLowClock ? COLORS.liveText : COLORS.text,
            },
          ]}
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
    <Card compact style={{ flex: 1 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          marginBottom: 4,
        }}
      >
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
        <Text
          style={{
            fontSize: 10.5,
            fontWeight: '700',
            textTransform: 'uppercase',
            letterSpacing: 0.6,
            color: COLORS.textMuted,
          }}
        >
          {label}
        </Text>
      </View>
      <Text
        style={{
          fontSize: 12.5,
          fontWeight: '700',
          color: COLORS.text,
          marginBottom: 8,
        }}
        numberOfLines={1}
      >
        {playerName}
      </Text>

      {stats ? (
        <View style={{ gap: 5 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'baseline',
              justifyContent: 'space-between',
            }}
          >
            <Text style={{ fontSize: 11.5, color: COLORS.textMuted }}>
              Précision
            </Text>
            <Text
              style={[
                TABULAR_NUMS,
                { fontSize: 18, fontWeight: '800', color: COLORS.primary },
              ]}
            >
              {stats.precision.toFixed(1)}%
            </Text>
          </View>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Text style={{ fontSize: 11.5, color: COLORS.textMuted }}>ACPL</Text>
            <Text
              style={[
                TABULAR_NUMS,
                { fontSize: 12, fontWeight: '700', color: COLORS.text },
              ]}
            >
              {Math.round(stats.acpl)}
            </Text>
          </View>
          <View
            style={{
              height: 1,
              backgroundColor: COLORS.borderSubtle,
              marginVertical: 4,
            }}
          />
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Text style={{ fontSize: 11.5, color: COLORS.primary }}>
              Imprécisions
            </Text>
            <Text
              style={[
                TABULAR_NUMS,
                { fontSize: 12, fontWeight: '800', color: COLORS.primary },
              ]}
            >
              {stats.imprecisions}
            </Text>
          </View>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Text style={{ fontSize: 11.5, color: COLORS.elo }}>Erreurs</Text>
            <Text
              style={[
                TABULAR_NUMS,
                { fontSize: 12, fontWeight: '800', color: COLORS.elo },
              ]}
            >
              {stats.erreurs}
            </Text>
          </View>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Text style={{ fontSize: 11.5, color: COLORS.lossText }}>
              Gaffes
            </Text>
            <Text
              style={[
                TABULAR_NUMS,
                { fontSize: 12, fontWeight: '800', color: COLORS.lossText },
              ]}
            >
              {stats.gaffes}
            </Text>
          </View>
        </View>
      ) : (
        <Text style={{ fontSize: 12, color: COLORS.placeholder }}>
          Non analysé
        </Text>
      )}
    </Card>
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
      <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }}>
        <ScreenHeader title="Partie" onBack={handleBack} />
        <View
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
        >
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text
            style={{ fontSize: 12.5, color: COLORS.textMuted, marginTop: 12 }}
          >
            Chargement de la partie…
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (isError || !tournament || !game) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }}>
        <ScreenHeader title="Partie" onBack={handleBack} />
        <View
          style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 18 }}
        >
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
  const isLiveGame = game.statut === 'en_cours';
  const headerSubtitle = `${round?.nom ?? game.ronde}${
    game.echiquier ? ` · Échiquier ${game.echiquier}` : ''
  }`;

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      edges={['top', 'left', 'right']}
    >
      {/* Compact ScreenHeader */}
      <ScreenHeader
        title={tournament.nom}
        subtitle={headerSubtitle}
        onBack={handleBack}
        accentColor={isLiveGame ? COLORS.live : COLORS.chess}
        bordered={false}
        rightSlot={
          <>
            {isLiveGame ? <Badge label="DIRECT" variant="live" /> : null}
            {game.url_lichess ? (
              <Pressable
                onPress={handleOpenLichess}
                hitSlop={8}
                style={({ pressed }) => ({
                  width: 36,
                  height: 36,
                  borderRadius: RADIUS.md,
                  backgroundColor: pressed
                    ? COLORS.surfaceElevated
                    : COLORS.surface,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                })}
                accessibilityLabel="Ouvrir sur Lichess"
              >
                <ExternalLink size={15} color={COLORS.textSecondary} />
              </Pressable>
            ) : null}
            <Pressable
              onPress={handleShare}
              hitSlop={8}
              style={({ pressed }) => ({
                width: 36,
                height: 36,
                borderRadius: RADIUS.md,
                backgroundColor: pressed
                  ? COLORS.surfaceElevated
                  : COLORS.surface,
                borderWidth: 1,
                borderColor: COLORS.border,
                alignItems: 'center',
                justifyContent: 'center',
              })}
              accessibilityLabel="Partager la partie"
            >
              <Share2 size={15} color={COLORS.primary} />
            </Pressable>
          </>
        }
      />

      {/* Underline TabsBar (#38BDF8) */}
      <TabsBar
        tabs={GAME_TABS}
        activeKey={activeTab}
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
        {/* Spoiler banner */}
        {spoilerBase ? (
          <View
            style={{
              marginHorizontal: 14,
              marginTop: 12,
              paddingHorizontal: 12,
              paddingVertical: 9,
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
                <EyeOff size={14} color={COLORS.warnText} />
              ) : (
                <Eye size={14} color={COLORS.winText} />
              )}
              <Text style={{ fontSize: 12, color: COLORS.text, flex: 1 }}>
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
                  fontSize: 11.5,
                  fontWeight: '700',
                  color: COLORS.onBright,
                }}
              >
                {spoilerActive ? 'Révéler le résultat' : 'Masquer'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* TAB 1: ÉCHIQUIER */}
        {activeTab === 'board' ? (
          <View style={{ paddingHorizontal: 14, marginTop: 12, gap: 9 }}>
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
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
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
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: RADIUS.tile,
                backgroundColor: COLORS.surface,
                borderWidth: 1,
                borderColor: COLORS.border,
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
                <Text
                  style={[
                    TABULAR_NUMS,
                    { fontSize: 12, color: COLORS.textMuted, fontWeight: '600' },
                  ]}
                >
                  Coup {safePly} / {maxPly}
                </Text>
                <Text
                  style={[
                    TABULAR_NUMS,
                    { fontSize: 13, fontWeight: '800', color: COLORS.text },
                  ]}
                >
                  {moveLabel}
                </Text>
                {currentMove &&
                (currentMove.e !== undefined || currentMove.m !== undefined) ? (
                  <View
                    style={{
                      paddingHorizontal: 6,
                      paddingVertical: 2,
                      borderRadius: 6,
                      backgroundColor: COLORS.surfaceElevated,
                      borderWidth: 1,
                      borderColor: COLORS.border,
                    }}
                  >
                    <Text
                      style={[
                        TABULAR_NUMS,
                        {
                          fontSize: 11,
                          fontWeight: '700',
                          color: COLORS.primary,
                        },
                      ]}
                    >
                      {formatEval(currentMove.e, currentMove.m)}
                    </Text>
                  </View>
                ) : null}
              </View>

              {!spoilerActive ? (
                <ScorePill
                  value={formatResultLabel(game.resultat)}
                  live={isLiveGame}
                  minWidth={48}
                />
              ) : null}
            </View>

            {/* Transport controls */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 7,
              }}
            >
              <Pressable
                onPress={() => goToPly(0)}
                disabled={safePly === 0}
                style={({ pressed }) => ({
                  flex: 1,
                  paddingVertical: 10,
                  borderRadius: RADIUS.tile,
                  alignItems: 'center',
                  borderWidth: 1,
                  backgroundColor: pressed
                    ? COLORS.surfaceHover
                    : COLORS.surface,
                  borderColor: COLORS.border,
                  opacity: safePly === 0 ? 0.35 : 1,
                })}
                accessibilityLabel="Début de la partie"
              >
                <SkipBack size={17} color={COLORS.text} />
              </Pressable>

              <Pressable
                onPress={handleStepPrev}
                disabled={safePly === 0}
                style={({ pressed }) => ({
                  flex: 1,
                  paddingVertical: 10,
                  borderRadius: RADIUS.tile,
                  alignItems: 'center',
                  borderWidth: 1,
                  backgroundColor: pressed
                    ? COLORS.surfaceHover
                    : COLORS.surface,
                  borderColor: COLORS.border,
                  opacity: safePly === 0 ? 0.35 : 1,
                })}
                accessibilityLabel="Coup précédent"
              >
                <ChevronLeft size={19} color={COLORS.text} />
              </Pressable>

              <Pressable
                onPress={handleTogglePlay}
                disabled={maxPly === 0}
                style={({ pressed }) => ({
                  flex: 1,
                  paddingVertical: 10,
                  borderRadius: RADIUS.tile,
                  alignItems: 'center',
                  backgroundColor: COLORS.primary,
                  borderWidth: 1,
                  borderColor: COLORS.primary,
                  opacity: maxPly === 0 ? 0.35 : pressed ? 0.85 : 1,
                })}
                accessibilityLabel={isPlaying ? 'Pause' : 'Lecture automatique'}
              >
                {isPlaying ? (
                  <Pause size={17} color={COLORS.onBright} />
                ) : (
                  <Play size={17} color={COLORS.onBright} />
                )}
              </Pressable>

              <Pressable
                onPress={handleStepNext}
                disabled={safePly >= maxPly}
                style={({ pressed }) => ({
                  flex: 1,
                  paddingVertical: 10,
                  borderRadius: RADIUS.tile,
                  alignItems: 'center',
                  borderWidth: 1,
                  backgroundColor: pressed
                    ? COLORS.surfaceHover
                    : COLORS.surface,
                  borderColor: COLORS.border,
                  opacity: safePly >= maxPly ? 0.35 : 1,
                })}
                accessibilityLabel="Coup suivant"
              >
                <ChevronRight size={19} color={COLORS.text} />
              </Pressable>

              <Pressable
                onPress={() => goToPly(maxPly)}
                disabled={safePly >= maxPly}
                style={({ pressed }) => ({
                  flex: 1,
                  paddingVertical: 10,
                  borderRadius: RADIUS.tile,
                  alignItems: 'center',
                  borderWidth: 1,
                  backgroundColor: pressed
                    ? COLORS.surfaceHover
                    : COLORS.surface,
                  borderColor: COLORS.border,
                  opacity: safePly >= maxPly ? 0.35 : 1,
                })}
                accessibilityLabel="Fin de la partie"
              >
                <SkipForward size={17} color={COLORS.text} />
              </Pressable>

              <Pressable
                onPress={() => setFlipped((prev) => !prev)}
                style={({ pressed }) => ({
                  flex: 1,
                  paddingVertical: 10,
                  borderRadius: RADIUS.tile,
                  alignItems: 'center',
                  borderWidth: 1,
                  backgroundColor: pressed
                    ? COLORS.surfaceHover
                    : COLORS.surface,
                  borderColor: COLORS.border,
                })}
                accessibilityLabel="Retourner l'échiquier"
              >
                <ArrowUpDown size={17} color={COLORS.primary} />
              </Pressable>
            </View>

            {/* Opening / ECO */}
            {game.eco || game.ouverture ? (
              <Card compact>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <BookOpen size={14} color={COLORS.primary} />
                  {game.eco ? (
                    <View
                      style={{
                        paddingHorizontal: 6,
                        paddingVertical: 2,
                        borderRadius: 6,
                        backgroundColor: COLORS.primarySoft,
                        borderWidth: 1,
                        borderColor: 'rgba(56, 189, 248, 0.35)',
                      }}
                    >
                      <Text
                        style={[
                          TABULAR_NUMS,
                          {
                            fontSize: 11,
                            fontWeight: '800',
                            color: COLORS.primary,
                          },
                        ]}
                      >
                        {game.eco}
                      </Text>
                    </View>
                  ) : null}
                  <Text
                    style={{
                      fontSize: 12.5,
                      color: COLORS.textSecondary,
                      flex: 1,
                    }}
                    numberOfLines={2}
                  >
                    {game.ouverture || 'Ouverture'}
                  </Text>
                </View>
              </Card>
            ) : null}

            {/* Turning points quick-jump pills */}
            {turningPoints.length > 0 ? (
              <View style={{ gap: 6, marginTop: 2 }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Zap size={13} color={COLORS.elo} />
                  <Text
                    style={{
                      fontSize: 11.5,
                      fontWeight: '700',
                      textTransform: 'uppercase',
                      letterSpacing: 0.6,
                      color: COLORS.textMuted,
                    }}
                  >
                    Tournants clés
                  </Text>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 7 }}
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
                          borderColor: isActive ? COLORS.primary : style.border,
                          borderWidth: isActive ? 1.5 : 1,
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: RADIUS.pill,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                        }}
                      >
                        <Text
                          style={[
                            TABULAR_NUMS,
                            {
                              color: style.text,
                              fontSize: 11.5,
                              fontWeight: '800',
                            },
                          ]}
                        >
                          {tp.coup}
                          {tp.camp === 'blancs' ? '.' : '…'}
                          {tp.san}
                        </Text>
                        <Text
                          style={[
                            TABULAR_NUMS,
                            { fontSize: 10.5, color: COLORS.textSecondary },
                          ]}
                        >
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
              <Card compact>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    marginBottom: 8,
                  }}
                >
                  <Sparkles size={14} color={COLORS.primary} />
                  <Text
                    style={{
                      fontSize: 11.5,
                      fontWeight: '700',
                      textTransform: 'uppercase',
                      letterSpacing: 0.6,
                      color: COLORS.primary,
                    }}
                  >
                    Résumé de la partie
                  </Text>
                </View>
                {spoilerActive ? (
                  <Pressable
                    onPress={() => setRevealed(true)}
                    style={({ pressed }) => ({
                      paddingVertical: 10,
                      paddingHorizontal: 12,
                      borderRadius: RADIUS.md,
                      backgroundColor: pressed
                        ? COLORS.surfaceHover
                        : COLORS.surfaceElevated,
                      borderWidth: 1,
                      borderColor: COLORS.border,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 7,
                    })}
                  >
                    <EyeOff size={14} color={COLORS.warnText} />
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '600',
                        color: COLORS.textSecondary,
                      }}
                    >
                      Résumé masqué — toucher pour révéler
                    </Text>
                  </Pressable>
                ) : (
                  <Text
                    style={{
                      fontSize: 13,
                      lineHeight: 20,
                      color: '#CBD5E1',
                    }}
                  >
                    {game.resume}
                  </Text>
                )}
              </Card>
            ) : null}
          </View>
        ) : null}

        {/* TAB 2: ANALYSE */}
        {activeTab === 'analyse' ? (
          <View style={{ paddingHorizontal: 14, marginTop: 12, gap: 12 }}>
            {/* WinProbChart */}
            <Card compact>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 8,
                }}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Activity size={14} color={COLORS.primary} />
                  <Text
                    style={{
                      fontSize: 11.5,
                      fontWeight: '700',
                      textTransform: 'uppercase',
                      letterSpacing: 0.6,
                      color: COLORS.text,
                    }}
                  >
                    Probabilité de gain
                  </Text>
                </View>
                <Text style={{ fontSize: 11, color: COLORS.textMuted }}>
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
                <Text
                  style={{
                    fontSize: 12,
                    color: COLORS.placeholder,
                    paddingVertical: 16,
                    textAlign: 'center',
                  }}
                >
                  Aucune évaluation disponible pour cette partie.
                </Text>
              )}
            </Card>

            {/* Side-by-side accuracy & mistakes */}
            <View style={{ flexDirection: 'row', gap: 10 }}>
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
              <Card compact>
                <View style={{ gap: 10 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <Clock size={14} color={COLORS.primary} />
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: '700',
                          textTransform: 'uppercase',
                          letterSpacing: 0.6,
                          color: COLORS.text,
                        }}
                      >
                        Gestion du temps
                      </Text>
                    </View>
                    {game.analyse.temps.increment > 0 ? (
                      <View
                        style={{
                          paddingHorizontal: 8,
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
                            {
                              fontSize: 10.5,
                              fontWeight: '700',
                              color: COLORS.textSecondary,
                            },
                          ]}
                        >
                          +{game.analyse.temps.increment}s / coup
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View
                      style={{
                        flex: 1,
                        padding: 10,
                        borderRadius: RADIUS.md,
                        backgroundColor: COLORS.surfaceInset,
                        borderWidth: 1,
                        borderColor: COLORS.border,
                      }}
                    >
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: 4,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: '700',
                            color: COLORS.textSecondary,
                          }}
                        >
                          Blancs
                        </Text>
                        {game.analyse.temps.zeitnot.blancs ? (
                          <View
                            style={{
                              paddingHorizontal: 5,
                              paddingVertical: 1.5,
                              borderRadius: 4,
                              backgroundColor: COLORS.liveSoft,
                              borderWidth: 1,
                              borderColor: COLORS.liveBorder,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 9,
                                fontWeight: '800',
                                color: COLORS.liveText,
                              }}
                            >
                              ZEITNOT
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      {game.analyse.temps.plus_long.blancs ? (
                        <Text
                          style={{
                            fontSize: 12,
                            color: COLORS.textSecondary,
                            lineHeight: 17,
                          }}
                        >
                          Plus longue réflexion :{' '}
                          <Text
                            style={[
                              TABULAR_NUMS,
                              { fontWeight: '800', color: COLORS.primary },
                            ]}
                          >
                            {formatThinkSeconds(
                              game.analyse.temps.plus_long.blancs.sec,
                            )}
                          </Text>{' '}
                          ({game.analyse.temps.plus_long.blancs.coup}.{' '}
                          {game.analyse.temps.plus_long.blancs.san})
                        </Text>
                      ) : (
                        <Text
                          style={{ fontSize: 11.5, color: COLORS.placeholder }}
                        >
                          Données non disponibles
                        </Text>
                      )}
                    </View>

                    <View
                      style={{
                        flex: 1,
                        padding: 10,
                        borderRadius: RADIUS.md,
                        backgroundColor: COLORS.surfaceInset,
                        borderWidth: 1,
                        borderColor: COLORS.border,
                      }}
                    >
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: 4,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: '700',
                            color: COLORS.textSecondary,
                          }}
                        >
                          Noirs
                        </Text>
                        {game.analyse.temps.zeitnot.noirs ? (
                          <View
                            style={{
                              paddingHorizontal: 5,
                              paddingVertical: 1.5,
                              borderRadius: 4,
                              backgroundColor: COLORS.liveSoft,
                              borderWidth: 1,
                              borderColor: COLORS.liveBorder,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 9,
                                fontWeight: '800',
                                color: COLORS.liveText,
                              }}
                            >
                              ZEITNOT
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      {game.analyse.temps.plus_long.noirs ? (
                        <Text
                          style={{
                            fontSize: 12,
                            color: COLORS.textSecondary,
                            lineHeight: 17,
                          }}
                        >
                          Plus longue réflexion :{' '}
                          <Text
                            style={[
                              TABULAR_NUMS,
                              { fontWeight: '800', color: COLORS.primary },
                            ]}
                          >
                            {formatThinkSeconds(
                              game.analyse.temps.plus_long.noirs.sec,
                            )}
                          </Text>{' '}
                          ({game.analyse.temps.plus_long.noirs.coup}…{' '}
                          {game.analyse.temps.plus_long.noirs.san})
                        </Text>
                      ) : (
                        <Text
                          style={{ fontSize: 11.5, color: COLORS.placeholder }}
                        >
                          Données non disponibles
                        </Text>
                      )}
                    </View>
                  </View>
                </View>
              </Card>
            ) : null}

            {/* Turning points detailed list */}
            {turningPoints.length > 0 ? (
              <View>
                <SectionHeader
                  title={`Tournants de la partie (${turningPoints.length})`}
                  accentColor={COLORS.elo}
                />
                <View style={{ gap: 8 }}>
                  {turningPoints.map((tp, idx) => {
                    const style = getTurningPointStyle(tp.type);
                    return (
                      <Card
                        key={`${tp.demi_coup}-${idx}`}
                        onPress={() => handleSelectPlyAndShowBoard(tp.demi_coup)}
                        compact
                      >
                        <View
                          style={{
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
                              gap: 10,
                              flex: 1,
                            }}
                          >
                            <View
                              style={{
                                backgroundColor: style.bg,
                                borderColor: style.border,
                                borderWidth: 1,
                                paddingHorizontal: 8,
                                paddingVertical: 4,
                                borderRadius: RADIUS.sm,
                              }}
                            >
                              <Text
                                style={{
                                  color: style.text,
                                  fontSize: 11,
                                  fontWeight: '700',
                                }}
                              >
                                {style.label}
                              </Text>
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text
                                style={[
                                  TABULAR_NUMS,
                                  {
                                    fontSize: 13.5,
                                    fontWeight: '800',
                                    color: COLORS.text,
                                  },
                                ]}
                              >
                                {tp.coup}
                                {tp.camp === 'blancs' ? '.' : '…'} {tp.san}
                              </Text>
                              <Text
                                style={[
                                  TABULAR_NUMS,
                                  {
                                    fontSize: 11,
                                    color: COLORS.textMuted,
                                    marginTop: 1,
                                  },
                                ]}
                              >
                                {Math.round(tp.avant_wp)}% →{' '}
                                {Math.round(tp.apres_wp)}% (Δ{' '}
                                {tp.delta_wp > 0 ? '+' : ''}
                                {Math.round(tp.delta_wp)}%)
                              </Text>
                            </View>
                          </View>
                          <View
                            style={{
                              paddingHorizontal: 8,
                              paddingVertical: 4,
                              borderRadius: RADIUS.sm,
                              backgroundColor: COLORS.surfaceElevated,
                              borderWidth: 1,
                              borderColor: COLORS.border,
                            }}
                          >
                            <Text
                              style={[
                                TABULAR_NUMS,
                                {
                                  fontSize: 12,
                                  fontWeight: '700',
                                  color: COLORS.primary,
                                },
                              ]}
                            >
                              {tp.eval}
                            </Text>
                          </View>
                        </View>
                      </Card>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* TAB 3: COUPS */}
        {activeTab === 'coups' ? (
          <View style={{ paddingHorizontal: 14, marginTop: 12 }}>
            {fullMoveRows.length > 0 ? (
              <Card noPadding style={{ overflow: 'hidden' }}>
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
                      width: 36,
                      fontSize: 10,
                      fontWeight: '700',
                      textTransform: 'uppercase',
                      color: COLORS.textMuted,
                    }}
                  >
                    #
                  </Text>
                  <Text
                    style={{
                      flex: 1,
                      fontSize: 10,
                      fontWeight: '700',
                      textTransform: 'uppercase',
                      color: COLORS.textMuted,
                    }}
                  >
                    Blancs
                  </Text>
                  <Text
                    style={{
                      flex: 1,
                      fontSize: 10,
                      fontWeight: '700',
                      textTransform: 'uppercase',
                      color: COLORS.textMuted,
                    }}
                  >
                    Noirs
                  </Text>
                </View>
                {fullMoveRows.map((row, idx) => {
                  const whiteBadge = getQualityBadge(row.white?.k);
                  const blackBadge = getQualityBadge(row.black?.k);
                  const isWhiteActive = safePly === row.whitePly;
                  const isBlackActive = safePly === row.blackPly;
                  const isLast = idx === fullMoveRows.length - 1;

                  return (
                    <View
                      key={row.moveNumber}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        borderBottomWidth: isLast ? 0 : 1,
                        borderBottomColor: COLORS.borderSubtle,
                        backgroundColor:
                          row.moveNumber % 2 === 0
                            ? COLORS.zebra
                            : 'transparent',
                      }}
                    >
                      <Text
                        style={[
                          TABULAR_NUMS,
                          {
                            width: 36,
                            paddingLeft: 12,
                            paddingVertical: 9,
                            fontSize: 12,
                            color: COLORS.placeholder,
                            fontWeight: '600',
                          },
                        ]}
                      >
                        {row.moveNumber}.
                      </Text>

                      {/* White move */}
                      <Pressable
                        onPress={() =>
                          handleSelectPlyAndShowBoard(row.whitePly)
                        }
                        style={{
                          flex: 1,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          paddingHorizontal: 9,
                          paddingVertical: 8,
                          borderRadius: RADIUS.sm,
                          marginVertical: 2,
                          marginRight: 4,
                          backgroundColor: isWhiteActive
                            ? COLORS.primarySoft
                            : 'transparent',
                        }}
                      >
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <Text
                            style={[
                              TABULAR_NUMS,
                              {
                                fontSize: 13.5,
                                fontWeight: isWhiteActive ? '800' : '600',
                                color: isWhiteActive
                                  ? COLORS.primary
                                  : COLORS.text,
                              },
                            ]}
                          >
                            {row.white?.s ?? ''}
                          </Text>
                          {whiteBadge ? (
                            <Text
                              style={{
                                color: whiteBadge.color,
                                fontSize: 12,
                                fontWeight: '800',
                              }}
                            >
                              {whiteBadge.symbol}
                            </Text>
                          ) : null}
                        </View>
                        {row.white &&
                        (row.white.e !== undefined ||
                          row.white.m !== undefined) ? (
                          <Text
                            style={[
                              TABULAR_NUMS,
                              { fontSize: 10.5, color: COLORS.textMuted },
                            ]}
                          >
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
                          style={{
                            flex: 1,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            paddingHorizontal: 9,
                            paddingVertical: 8,
                            borderRadius: RADIUS.sm,
                            marginVertical: 2,
                            marginRight: 6,
                            backgroundColor: isBlackActive
                              ? COLORS.primarySoft
                              : 'transparent',
                          }}
                        >
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <Text
                              style={[
                                TABULAR_NUMS,
                                {
                                  fontSize: 13.5,
                                  fontWeight: isBlackActive ? '800' : '600',
                                  color: isBlackActive
                                    ? COLORS.primary
                                    : COLORS.text,
                                },
                              ]}
                            >
                              {row.black.s}
                            </Text>
                            {blackBadge ? (
                              <Text
                                style={{
                                  color: blackBadge.color,
                                  fontSize: 12,
                                  fontWeight: '800',
                                }}
                              >
                                {blackBadge.symbol}
                              </Text>
                            ) : null}
                          </View>
                          {row.black.e !== undefined ||
                          row.black.m !== undefined ? (
                            <Text
                              style={[
                                TABULAR_NUMS,
                                { fontSize: 10.5, color: COLORS.textMuted },
                              ]}
                            >
                              {formatEval(row.black.e, row.black.m)}
                            </Text>
                          ) : null}
                        </Pressable>
                      ) : (
                        <View style={{ flex: 1 }} />
                      )}
                    </View>
                  );
                })}
              </Card>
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
