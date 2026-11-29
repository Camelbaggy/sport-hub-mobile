import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  RefreshControl,
  ScrollView,
  Share,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Eye, EyeOff, Share2 } from 'lucide-react-native';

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
  COLORS,
  EmptyState,
  RADIUS,
  ScreenHeader,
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
  if (result === '1/2-1/2') return '½-½';
  if (result === '*') return 'LIVE';
  return result;
}

function getQualityBadge(quality?: ChessMoveQuality): {
  symbol: string;
  color: string;
} | null {
  switch (quality) {
    case 'gaffe':
      return { symbol: '??', color: '#EF4444' };
    case 'erreur':
      return { symbol: '?', color: '#F59E0B' };
    case 'imprecision':
      return { symbol: '?!', color: '#38BDF8' };
    default:
      return null;
  }
}

function getTurningPointColor(type: ChessTurningPoint['type']): string {
  switch (type) {
    case 'gaffe':
      return '#EF4444';
    case 'erreur':
      return '#F59E0B';
    case 'imprecision':
      return '#38BDF8';
    default:
      return '#C4B5FD';
  }
}

function SecHead({
  title,
  rightText,
  first = false,
}: {
  title: string;
  rightText?: string;
  first?: boolean;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        marginTop: first ? 0 : 16,
        marginBottom: 8,
      }}
    >
      <Text
        style={{
          fontSize: 13,
          fontWeight: '700',
          textTransform: 'uppercase',
          letterSpacing: 0.55,
          color: COLORS.textMuted,
        }}
      >
        {title}
      </Text>
      {rightText ? (
        <Text style={{ fontSize: 11.5, color: COLORS.textMuted }}>
          {rightText}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Clean .player-strip matching Echecs/index.html:
 * no dot icon, no clock icon, clock box omitted when null.
 */
function PlayerStrip({
  player,
  clockSec,
  onPressPlayer,
}: {
  player: ChessPlayerInGame;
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
        gap: 8,
        paddingVertical: 6,
        paddingHorizontal: 8,
        backgroundColor: '#151C28',
        borderWidth: 1,
        borderColor: '#263248',
        borderRadius: 10,
      }}
    >
      <TouchableOpacity
        onPress={canNavigate ? onPressPlayer : undefined}
        disabled={!canNavigate}
        activeOpacity={0.78}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          flex: 1,
          minWidth: 0,
        }}
      >
        {flag ? <Text style={{ fontSize: 13 }}>{flag}</Text> : null}
        <TitleBadge title={player.titre} compact />
        <Text
          style={{
            fontSize: 13.5,
            fontWeight: '700',
            color: COLORS.text,
            flexShrink: 1,
          }}
          numberOfLines={1}
        >
          {displayName}
        </Text>
        {player.elo != null ? (
          <Text
            style={[
              TABULAR_NUMS,
              { fontSize: 12, color: COLORS.textMuted, flexShrink: 0 },
            ]}
          >
            {player.elo}
          </Text>
        ) : null}
      </TouchableOpacity>

      {clockSec !== null ? (
        <View
          style={{
            paddingHorizontal: 8,
            paddingVertical: 3,
            borderRadius: 6,
            backgroundColor: isLowClock
              ? 'rgba(239, 68, 68, 0.22)'
              : '#202B3D',
          }}
        >
          <Text
            style={[
              TABULAR_NUMS,
              {
                fontSize: 13,
                fontWeight: '700',
                fontFamily: 'monospace',
                color: isLowClock ? '#FCA5A5' : COLORS.text,
              },
            ]}
          >
            {formatClock(clockSec)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function SideAccuracyCard({
  label,
  playerName,
  stats,
}: {
  label: string;
  playerName: string;
  stats?: ChessSideAnalysis;
}) {
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: '#151C28',
        borderWidth: 1,
        borderColor: '#263248',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
      }}
    >
      <Text
        style={{ fontSize: 11.5, color: COLORS.textMuted }}
        numberOfLines={1}
      >
        {label} · {playerName}
      </Text>
      <Text
        style={[
          TABULAR_NUMS,
          {
            fontSize: 21,
            fontWeight: '800',
            color: COLORS.text,
            marginTop: 2,
          },
        ]}
      >
        {stats?.precision != null
          ? `${stats.precision.toFixed(1).replace('.', ',')} %`
          : '—'}
      </Text>
      <Text
        style={[
          TABULAR_NUMS,
          { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
        ]}
      >
        ACPL {stats?.acpl != null ? Math.round(stats.acpl) : '—'} ·{' '}
        {stats?.gaffes ?? 0} gaffe(s) · {stats?.erreurs ?? 0} err.
      </Text>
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

  useEffect(() => {
    if (!game) return;
    if (initializedGameRef.current !== game.id) {
      initializedGameRef.current = game.id;
      setFlipped(Boolean(game.noirs.francais && !game.blancs.francais));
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

  const boardSize = Math.max(220, Math.min(width - 60, 408));

  const goToPly = useCallback(
    (target: number) => {
      setPlyIdx(Math.min(Math.max(0, target), maxPly));
    },
    [maxPly],
  );

  const handleStepPrev = useCallback(() => {
    setPlyIdx((prev) => Math.max(0, prev - 1));
  }, []);

  const handleStepNext = useCallback(() => {
    setPlyIdx((prev) => Math.min(maxPly, prev + 1));
  }, [maxPly]);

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
    const title = `${whiteName} – ${blackName}`;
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

  const whiteName = formatDisplayName(game.blancs.nom);
  const blackName = formatDisplayName(game.noirs.nom);
  const headerTitle = spoilerActive
    ? `${whiteName} – ${blackName}`
    : `${whiteName} – ${blackName} (${formatResultLabel(game.resultat)})`;
  const headerSubtitle = [tournament.nom, round?.nom ?? game.ronde]
    .filter(Boolean)
    .join(' · ');

  const topPlayer = flipped ? game.blancs : game.noirs;
  const topClock = flipped ? clocks.white : clocks.black;

  const bottomPlayer = flipped ? game.noirs : game.blancs;
  const bottomClock = flipped ? clocks.black : clocks.white;

  const currentMoveNum = safePly > 0 ? Math.ceil(safePly / 2) : 0;
  const isWhiteMove = safePly > 0 && safePly % 2 === 1;
  const evalText =
    currentMove && (currentMove.e !== undefined || currentMove.m !== undefined)
      ? formatEval(currentMove.e, currentMove.m)
      : '';

  const turningPoints = game.analyse?.tournants ?? [];
  const isLiveGame = game.statut === 'en_cours';
  const srcLabel =
    game.eval_source === 'stockfish' ? 'Stockfish (CI)' : 'Lichess';

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      edges={['top', 'left', 'right']}
    >
      {/* Header: White – Black (result) */}
      <ScreenHeader
        title={headerTitle}
        subtitle={headerSubtitle}
        onBack={handleBack}
        accentColor={isLiveGame ? COLORS.live : COLORS.chess}
        bordered={false}
        rightSlot={
          <>
            {isLiveGame ? <Badge label="DIRECT" variant="live" /> : null}
            {game.url_lichess ? (
              <TouchableOpacity
                onPress={handleOpenLichess}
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
                accessibilityLabel="Ouvrir sur Lichess"
              >
                <ExternalLink size={15} color={COLORS.textSecondary} />
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              onPress={handleShare}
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
              accessibilityLabel="Partager la partie"
            >
              <Share2 size={15} color={COLORS.primary} />
            </TouchableOpacity>
          </>
        }
      />

      {/* #38BDF8 underline TabsBar */}
      <TabsBar
        tabs={GAME_TABS}
        activeKey={activeTab}
        onChange={setActiveTab}
        accentColor="#38BDF8"
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: 14,
          paddingTop: 12,
          paddingBottom: 40,
        }}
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
              marginBottom: 12,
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
            <TouchableOpacity
              onPress={() => {
                const nextRevealed = !revealed;
                setRevealed(nextRevealed);
                if (nextRevealed && safePly === 0 && maxPly > 0) {
                  setPlyIdx(maxPly);
                }
              }}
              activeOpacity={0.78}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: RADIUS.sm,
                backgroundColor: COLORS.primary,
              }}
            >
              <Text
                style={{
                  fontSize: 11.5,
                  fontWeight: '700',
                  color: COLORS.onBright,
                }}
              >
                {spoilerActive ? 'Révéler' : 'Masquer'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* TAB 1: ÉCHIQUIER */}
        {activeTab === 'board' ? (
          <View>
            {/* Top .player-strip */}
            <PlayerStrip
              player={topPlayer}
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
                marginVertical: 8,
              }}
            >
              <EvalBar
                evalCp={currentMove?.e}
                mate={currentMove?.m}
                flipped={flipped}
                height={boardSize}
                width={22}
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

            {/* Bottom .player-strip */}
            <PlayerStrip
              player={bottomPlayer}
              clockSec={bottomClock}
              onPressPlayer={
                bottomPlayer.fide_id
                  ? () => handlePlayerPress(bottomPlayer.fide_id)
                  : undefined
              }
            />

            {/* 5-button transport bar: ⏮ ◀ ▶ ⏭ ⇅ */}
            <View
              style={{
                flexDirection: 'row',
                gap: 6,
                marginTop: 10,
              }}
            >
              <TouchableOpacity
                onPress={() => goToPly(0)}
                disabled={safePly === 0}
                activeOpacity={0.78}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  borderRadius: 10,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: '#151C28',
                  borderWidth: 1,
                  borderColor: '#263248',
                  opacity: safePly === 0 ? 0.35 : 1,
                }}
                accessibilityLabel="Début"
              >
                <Text style={{ fontSize: 16, fontWeight: '700', color: COLORS.text }}>
                  ⏮
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleStepPrev}
                disabled={safePly === 0}
                activeOpacity={0.78}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  borderRadius: 10,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: '#151C28',
                  borderWidth: 1,
                  borderColor: '#263248',
                  opacity: safePly === 0 ? 0.35 : 1,
                }}
                accessibilityLabel="Précédent"
              >
                <Text style={{ fontSize: 16, fontWeight: '700', color: COLORS.text }}>
                  ◀
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleStepNext}
                disabled={safePly >= maxPly}
                activeOpacity={0.78}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  borderRadius: 10,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: '#151C28',
                  borderWidth: 1,
                  borderColor: '#263248',
                  opacity: safePly >= maxPly ? 0.35 : 1,
                }}
                accessibilityLabel="Suivant"
              >
                <Text style={{ fontSize: 16, fontWeight: '700', color: COLORS.text }}>
                  ▶
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => goToPly(maxPly)}
                disabled={safePly >= maxPly}
                activeOpacity={0.78}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  borderRadius: 10,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: '#151C28',
                  borderWidth: 1,
                  borderColor: '#263248',
                  opacity: safePly >= maxPly ? 0.35 : 1,
                }}
                accessibilityLabel="Fin"
              >
                <Text style={{ fontSize: 16, fontWeight: '700', color: COLORS.text }}>
                  ⏭
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setFlipped((prev) => !prev)}
                activeOpacity={0.78}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  borderRadius: 10,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: '#151C28',
                  borderWidth: 1,
                  borderColor: '#263248',
                }}
                accessibilityLabel="Retourner"
              >
                <Text style={{ fontSize: 16, fontWeight: '700', color: COLORS.text }}>
                  ⇅
                </Text>
              </TouchableOpacity>
            </View>

            {/* Single unified info card: current move + ECO + opening + summary */}
            <View
              style={{
                marginTop: 12,
                backgroundColor: '#151C28',
                borderWidth: 1,
                borderColor: '#263248',
                borderRadius: 14,
                paddingVertical: 12,
                paddingHorizontal: 14,
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                {currentMove && safePly > 0 ? (
                  <Text
                    style={[
                      TABULAR_NUMS,
                      { fontSize: 13, color: COLORS.text, flex: 1 },
                    ]}
                  >
                    Coup {currentMoveNum}
                    {isWhiteMove ? '.' : '…'}{' '}
                    <Text style={{ fontWeight: '800', color: COLORS.text }}>
                      {currentMove.s}
                    </Text>
                    {evalText ? ` · ${evalText}` : ''}
                  </Text>
                ) : (
                  <Text style={{ fontSize: 13, color: COLORS.text }}>
                    Position initiale
                  </Text>
                )}

                {game.eco ? (
                  <Text
                    style={[
                      TABULAR_NUMS,
                      { fontSize: 12.5, color: COLORS.textMuted },
                    ]}
                  >
                    {game.eco}
                  </Text>
                ) : null}
              </View>

              {game.ouverture ? (
                <Text
                  style={{
                    marginTop: 4,
                    fontSize: 11.5,
                    color: COLORS.textMuted,
                  }}
                >
                  {game.ouverture}
                </Text>
              ) : null}

              {game.resume ? (
                spoilerActive ? (
                  <TouchableOpacity
                    onPress={() => setRevealed(true)}
                    activeOpacity={0.78}
                    style={{
                      marginTop: 8,
                      paddingVertical: 8,
                      paddingHorizontal: 10,
                      borderRadius: 8,
                      backgroundColor: '#202B3D',
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                  >
                    <EyeOff size={13} color={COLORS.warnText} />
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '600',
                        color: COLORS.textSecondary,
                      }}
                    >
                      Résumé masqué — toucher pour révéler
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <Text
                    style={{
                      marginTop: 8,
                      fontSize: 13,
                      lineHeight: 19.5,
                      color: '#CBD5E1',
                    }}
                  >
                    {game.resume}
                  </Text>
                )
              ) : null}
            </View>
          </View>
        ) : null}

        {/* TAB 2: ANALYSE */}
        {activeTab === 'analyse' ? (
          winCurve.length === 0 && !game.analyse ? (
            <EmptyState
              title="Aucune analyse moteur"
              description="Aucune analyse moteur disponible pour cette partie."
            />
          ) : (
            <View>
              {/* 1. Chances de gain -> WinProbChart */}
              <SecHead title="Chances de gain" rightText={srcLabel} first />
              <View
                style={{
                  backgroundColor: '#151C28',
                  borderWidth: 1,
                  borderColor: '#263248',
                  borderRadius: 12,
                  padding: 10,
                  marginBottom: 12,
                }}
              >
                {winCurve.length > 0 ? (
                  <WinProbChart
                    curve={winCurve}
                    turningPoints={turningPoints}
                    currentPly={safePly}
                    onSelectPly={handleSelectPlyAndShowBoard}
                    height={130}
                  />
                ) : (
                  <Text
                    style={{
                      fontSize: 12,
                      color: COLORS.textMuted,
                      textAlign: 'center',
                      paddingVertical: 16,
                    }}
                  >
                    Courbe d’évaluation indisponible.
                  </Text>
                )}
              </View>

              {/* 2. 2-col Accuracy / ACPL cards */}
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 4 }}>
                <SideAccuracyCard
                  label="Blancs"
                  playerName={whiteName}
                  stats={game.analyse?.blancs}
                />
                <SideAccuracyCard
                  label="Noirs"
                  playerName={blackName}
                  stats={game.analyse?.noirs}
                />
              </View>

              {/* 3. Tournants objectifs */}
              {turningPoints.length > 0 ? (
                <View>
                  <SecHead title="Tournants objectifs" />
                  <View style={{ gap: 10 }}>
                    {turningPoints.map((tp, idx) => (
                      <TouchableOpacity
                        key={`${tp.demi_coup}-${idx}`}
                        onPress={() =>
                          handleSelectPlyAndShowBoard(tp.demi_coup)
                        }
                        activeOpacity={0.78}
                        style={{
                          backgroundColor: '#151C28',
                          borderWidth: 1,
                          borderColor: '#263248',
                          borderRadius: 14,
                          paddingVertical: 12,
                          paddingHorizontal: 14,
                        }}
                      >
                        <View
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <Text
                            style={[
                              TABULAR_NUMS,
                              {
                                fontSize: 13.5,
                                fontWeight: '700',
                                color: COLORS.text,
                              },
                            ]}
                          >
                            Coup {tp.coup}
                            {tp.camp === 'blancs' ? '.' : '…'} {tp.san}
                          </Text>
                          <Text
                            style={[
                              TABULAR_NUMS,
                              {
                                fontSize: 11.5,
                                fontWeight: '800',
                                color: getTurningPointColor(tp.type),
                              },
                            ]}
                          >
                            {tp.type} ({tp.eval})
                          </Text>
                        </View>
                        <Text
                          style={[
                            TABULAR_NUMS,
                            {
                              marginTop: 3,
                              fontSize: 11.5,
                              color: COLORS.textMuted,
                            },
                          ]}
                        >
                          Chute de chances de gain : −
                          {Math.abs(tp.delta_wp).toFixed(1).replace('.', ',')}{' '}
                          pts
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              ) : null}

              {/* 4. Gestion du temps */}
              {game.analyse?.temps ? (
                <View>
                  <SecHead title="Gestion du temps" />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View
                      style={{
                        flex: 1,
                        backgroundColor: '#151C28',
                        borderWidth: 1,
                        borderColor: '#263248',
                        borderRadius: 12,
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                      }}
                    >
                      <Text style={{ fontSize: 11.5, color: COLORS.textMuted }}>
                        Plus longue réflexion (B)
                      </Text>
                      <Text
                        style={[
                          TABULAR_NUMS,
                          {
                            fontSize: 13,
                            fontWeight: '700',
                            color: COLORS.text,
                            marginTop: 3,
                          },
                        ]}
                      >
                        {game.analyse.temps.plus_long?.blancs
                          ? `${formatClock(
                              game.analyse.temps.plus_long.blancs.sec,
                            )} (${game.analyse.temps.plus_long.blancs.coup}. ${
                              game.analyse.temps.plus_long.blancs.san
                            })`
                          : '—'}
                      </Text>
                    </View>

                    <View
                      style={{
                        flex: 1,
                        backgroundColor: '#151C28',
                        borderWidth: 1,
                        borderColor: '#263248',
                        borderRadius: 12,
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                      }}
                    >
                      <Text style={{ fontSize: 11.5, color: COLORS.textMuted }}>
                        Plus longue réflexion (N)
                      </Text>
                      <Text
                        style={[
                          TABULAR_NUMS,
                          {
                            fontSize: 13,
                            fontWeight: '700',
                            color: COLORS.text,
                            marginTop: 3,
                          },
                        ]}
                      >
                        {game.analyse.temps.plus_long?.noirs
                          ? `${formatClock(
                              game.analyse.temps.plus_long.noirs.sec,
                            )} (${game.analyse.temps.plus_long.noirs.coup}… ${
                              game.analyse.temps.plus_long.noirs.san
                            })`
                          : '—'}
                      </Text>
                    </View>
                  </View>
                </View>
              ) : null}
            </View>
          )
        ) : null}

        {/* TAB 3: COUPS — flat 3-column .moves-grid pill buttons, no outer table card */}
        {activeTab === 'coups' ? (
          fullMoveRows.length > 0 ? (
            <View style={{ gap: 4 }}>
              {fullMoveRows.map((row) => {
                const whiteBadge = getQualityBadge(row.white?.k);
                const blackBadge = getQualityBadge(row.black?.k);
                const isWhiteCur = safePly === row.whitePly;
                const isBlackCur = safePly === row.blackPly;

                return (
                  <View
                    key={row.moveNumber}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    {/* Move number: 36px right-aligned */}
                    <Text
                      style={[
                        TABULAR_NUMS,
                        {
                          width: 36,
                          textAlign: 'right',
                          paddingVertical: 5,
                          paddingHorizontal: 4,
                          fontSize: 13,
                          color: COLORS.textMuted,
                        },
                      ]}
                    >
                      {row.moveNumber}.
                    </Text>

                    {/* White move pill */}
                    <TouchableOpacity
                      onPress={() => handleSelectPlyAndShowBoard(row.whitePly)}
                      activeOpacity={0.78}
                      style={{
                        flex: 1,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 4,
                        backgroundColor: isWhiteCur ? '#202B3D' : '#151C28',
                        borderWidth: 1,
                        borderColor: isWhiteCur ? '#38BDF8' : 'transparent',
                        borderRadius: 7,
                        paddingVertical: 6,
                        paddingHorizontal: 8,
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
                              fontWeight: '600',
                              color: COLORS.text,
                            },
                          ]}
                        >
                          {row.white?.s ?? ''}
                        </Text>
                        {whiteBadge ? (
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: '800',
                              color: whiteBadge.color,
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
                            {
                              fontSize: 11,
                              fontWeight: '500',
                              color: COLORS.textMuted,
                            },
                          ]}
                        >
                          {formatEval(row.white.e, row.white.m)}
                        </Text>
                      ) : null}
                    </TouchableOpacity>

                    {/* Black move pill */}
                    {row.black ? (
                      <TouchableOpacity
                        onPress={() =>
                          handleSelectPlyAndShowBoard(row.blackPly)
                        }
                        activeOpacity={0.78}
                        style={{
                          flex: 1,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 4,
                          backgroundColor: isBlackCur ? '#202B3D' : '#151C28',
                          borderWidth: 1,
                          borderColor: isBlackCur ? '#38BDF8' : 'transparent',
                          borderRadius: 7,
                          paddingVertical: 6,
                          paddingHorizontal: 8,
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
                                fontWeight: '600',
                                color: COLORS.text,
                              },
                            ]}
                          >
                            {row.black.s}
                          </Text>
                          {blackBadge ? (
                            <Text
                              style={{
                                fontSize: 11,
                                fontWeight: '800',
                                color: blackBadge.color,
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
                              {
                                fontSize: 11,
                                fontWeight: '500',
                                color: COLORS.textMuted,
                              },
                            ]}
                          >
                            {formatEval(row.black.e, row.black.m)}
                          </Text>
                        ) : null}
                      </TouchableOpacity>
                    ) : (
                      <View style={{ flex: 1 }} />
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
          )
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
