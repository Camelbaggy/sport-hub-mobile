import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Share,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Eye, EyeOff, Share2 } from 'lucide-react-native';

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
  FollowChessButton,
  GameRowCard,
  TitleBadge,
} from '@/portals/chess/components';
import type {
  ChessGame,
  ChessGameResult,
  ChessPlayerInGame,
  ChessRound,
  ChessStandingEntry,
  ChessTournamentDetail,
} from '@/portals/chess/types';
import { usePreferences } from '@/store/preferences';
import {
  COLORS,
  EmptyState,
  RADIUS,
  ScorePill,
  ScreenHeader,
  TABULAR_NUMS,
} from '@/ui';

function paramStr(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0]?.trim() ?? '';
  return val?.trim() ?? '';
}

function formatResultLabel(result: ChessGameResult): string {
  if (result === '1/2-1/2') return '½-½';
  if (result === '*') return 'LIVE';
  return result;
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
  const finished = rondes.filter((r) => r.statut === 'terminee');
  if (finished.length > 0) return finished[finished.length - 1].id;
  return rondes[0]?.id ?? null;
}

function SecHead({ title }: { title: string }) {
  return (
    <View style={{ marginTop: 18, marginBottom: 10 }}>
      <Text
        style={{
          fontSize: 13.5,
          fontWeight: '700',
          textTransform: 'uppercase',
          letterSpacing: 0.55,
          color: COLORS.textMuted,
        }}
      >
        {title}
      </Text>
    </View>
  );
}

function FocusPlayerLine({
  player,
  side,
}: {
  player: ChessPlayerInGame;
  side: 'white' | 'black';
}) {
  const flag = flagCodeToEmoji(player.drapeau || player.fed);
  const displayName = formatDisplayName(player.nom);

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 }}>
      <View
        style={{
          width: 9,
          height: 9,
          borderRadius: 2,
          borderWidth: 1,
          backgroundColor: side === 'white' ? '#F8FAFC' : '#1E293B',
          borderColor: '#475569',
        }}
      />
      {flag ? <Text style={{ fontSize: 12 }}>{flag}</Text> : null}
      <TitleBadge title={player.titre} compact />
      <Text
        style={{
          flex: 1,
          fontSize: 14,
          fontWeight: '600',
          color: COLORS.text,
        }}
        numberOfLines={1}
      >
        {displayName}
      </Text>
    </View>
  );
}

export default function ChessTournamentDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    id: string;
    roundId?: string;
    live?: string;
  }>();

  const tournamentId = paramStr(params.id);
  const paramRoundId = paramStr(params.roundId);
  const isLiveParam = paramStr(params.live) === '1';

  const { isSpoilerHidden } = usePreferences();
  const spoilerBase = isSpoilerHidden('chess');
  const [spoilerRevealed, setSpoilerRevealed] = useState(false);
  const spoilerActive = spoilerBase && !spoilerRevealed;

  const [selectedRoundId, setSelectedRoundId] = useState<string>(paramRoundId);
  const [roundMenuOpen, setRoundMenuOpen] = useState(false);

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
    () => rondes.find((r) => r.id === effectiveRoundId) ?? rondes[0] ?? null,
    [rondes, effectiveRoundId],
  );

  const reversedRounds = useMemo(() => [...rondes].reverse(), [rondes]);

  const roundGames = useMemo<ChessGame[]>(
    () => (Array.isArray(activeRound?.parties) ? activeRound.parties : []),
    [activeRound?.parties],
  );

  const focusFrenchGames = useMemo<ChessGame[]>(
    () => roundGames.filter((p) => p.est_francais && Boolean(p.resume)),
    [roundGames],
  );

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

    return (
      <TouchableOpacity
        key={`${row.fide_id || row.nom}-${row.rang}-${index}`}
        onPress={hasLink ? () => handlePlayerPress(row.fide_id) : undefined}
        disabled={!hasLink}
        activeOpacity={0.78}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 10,
          paddingVertical: 9,
          backgroundColor: '#151C28',
          borderBottomWidth: isLast ? 0 : 1,
          borderBottomColor: 'rgba(38, 50, 72, 0.55)',
          borderLeftWidth: row.francais ? 3 : 0,
          borderLeftColor: row.francais ? '#60A5FA' : 'transparent',
        }}
      >
        {/* # */}
        <Text
          style={[
            TABULAR_NUMS,
            {
              width: 28,
              fontSize: 12.5,
              color: COLORS.text,
            },
          ]}
          numberOfLines={1}
        >
          {row.rang}
        </Text>

        {/* Joueur */}
        <View
          style={{
            flex: 1,
            minWidth: 0,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            paddingRight: 6,
          }}
        >
          {flag ? <Text style={{ fontSize: 12 }}>{flag}</Text> : null}
          <TitleBadge title={row.titre} compact />
          <Text
            style={{
              flex: 1,
              fontSize: 12.5,
              fontWeight: '500',
              color: COLORS.text,
            }}
            numberOfLines={1}
          >
            {displayName}
          </Text>
        </View>

        {/* Elo */}
        <Text
          style={[
            TABULAR_NUMS,
            {
              width: 44,
              textAlign: 'right',
              fontSize: 12.5,
              color: COLORS.text,
            },
          ]}
        >
          {row.elo ?? '—'}
        </Text>

        {/* Pts */}
        <Text
          style={[
            TABULAR_NUMS,
            {
              width: 48,
              textAlign: 'right',
              fontSize: 12.5,
              fontWeight: '700',
              color: COLORS.text,
            },
          ]}
        >
          {row.score != null ? String(row.score) : '—'}
          {row.jouees ? (
            <Text style={{ fontSize: 11, fontWeight: '400', color: COLORS.textMuted }}>
              /{row.jouees}
            </Text>
          ) : null}
        </Text>

        {/* Perf */}
        <Text
          style={[
            TABULAR_NUMS,
            {
              width: 44,
              textAlign: 'right',
              fontSize: 12.5,
              color: COLORS.text,
            },
          ]}
        >
          {row.perf ?? '—'}
        </Text>
      </TouchableOpacity>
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
          <Text
            style={{ fontSize: 12.5, color: COLORS.textMuted, marginTop: 12 }}
          >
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
  const isLive = Boolean(tournament.isLiveMerged || isLiveParam);
  const cadenceLabel = tournament.cadence || tournament.cadence_fide;
  const standingsSlice = classement.slice(0, 100);

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      edges={['top', 'left', 'right']}
    >
      <ScreenHeader
        title={tournament.nom}
        onBack={handleBack}
        accentColor={categoryMeta.color}
        rightSlot={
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
            accessibilityLabel="Partager le tournoi"
          >
            <Share2 size={16} color={COLORS.primary} />
          </TouchableOpacity>
        }
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: 14,
          paddingTop: 12,
          paddingBottom: 44,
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
        {/* Spoiler toggle banner */}
        {spoilerBase ? (
          <View
            style={{
              marginBottom: 12,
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
              <Text style={{ fontSize: 12, color: COLORS.text, flex: 1 }}>
                {spoilerActive
                  ? 'Mode anti-spoiler actif : résultats masqués'
                  : 'Résultats révélés pour cette session'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setSpoilerRevealed((prev) => !prev)}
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
                  fontSize: 12,
                  fontWeight: '700',
                  color: COLORS.onBright,
                }}
              >
                {spoilerActive ? 'Révéler' : 'Masquer'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* 1. Clean borderless .tour-hero */}
        <View style={{ marginBottom: 12 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <Text
              style={{
                flex: 1,
                fontSize: 18.5,
                fontWeight: '800',
                color: COLORS.text,
                letterSpacing: -0.3,
              }}
            >
              {tournament.nom}
            </Text>
            <FollowChessButton
              entityType="tournament"
              entityId={tournament.id}
              entityName={tournament.nom}
              ruleValue={tournament.categorie}
              compact
            />
          </View>

          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 8,
              marginTop: 6,
            }}
          >
            {isLive ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: RADIUS.pill,
                  backgroundColor: 'rgba(220, 38, 38, 0.18)',
                  borderWidth: 1,
                  borderColor: 'rgba(220, 38, 38, 0.4)',
                }}
              >
                <View
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: '#EF4444',
                  }}
                />
                <Text
                  style={{ fontSize: 11, fontWeight: '700', color: '#FCA5A5' }}
                >
                  En direct · maj 30 s
                </Text>
              </View>
            ) : null}

            {tournament.isArchiveOnly ? (
              <View
                style={{
                  borderRadius: 6,
                  backgroundColor: '#202B3D',
                  paddingHorizontal: 7,
                  paddingVertical: 2.5,
                }}
              >
                <Text style={{ fontSize: 11, color: COLORS.textMuted }}>
                  Archive du circuit · Classement final
                </Text>
              </View>
            ) : null}

            {tournament.lieu ? (
              <Text style={{ fontSize: 12.5, color: COLORS.textMuted }}>
                📍 {tournament.lieu}
              </Text>
            ) : null}

            {cadenceLabel ? (
              <Text style={{ fontSize: 12.5, color: COLORS.textMuted }}>
                ⏱ {cadenceLabel}
              </Text>
            ) : null}

            {tournament.debut ? (
              <Text
                style={[
                  TABULAR_NUMS,
                  { fontSize: 12.5, color: COLORS.textMuted },
                ]}
              >
                📅 {tournament.debut}
                {tournament.fin ? ` → ${tournament.fin}` : ''}
              </Text>
            ) : null}
          </View>
        </View>

        {/* 2. Collapsible .ronde-btn dropdown */}
        {activeRound ? (
          <View style={{ marginBottom: 4 }}>
            <TouchableOpacity
              onPress={() => setRoundMenuOpen((prev) => !prev)}
              activeOpacity={0.78}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: '#151C28',
                borderWidth: 1,
                borderColor: '#263248',
                borderRadius: 12,
                paddingVertical: 10,
                paddingHorizontal: 14,
              }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text
                  style={{
                    fontSize: 14.5,
                    fontWeight: '700',
                    color: COLORS.text,
                  }}
                  numberOfLines={1}
                >
                  {activeRound.nom}
                </Text>
                <Text
                  style={[
                    TABULAR_NUMS,
                    { fontSize: 12, color: COLORS.textMuted, marginTop: 1 },
                  ]}
                >
                  {roundGames.length > 0
                    ? `${roundGames.length} parties`
                    : activeRound.statut === 'a_venir'
                      ? 'À venir'
                      : 'Aucune partie'}
                </Text>
              </View>
              <Text
                style={{
                  fontSize: 15,
                  color: COLORS.textMuted,
                  marginLeft: 10,
                }}
              >
                {roundMenuOpen ? '▴' : '▾'}
              </Text>
            </TouchableOpacity>

            {roundMenuOpen && reversedRounds.length > 0 ? (
              <View
                style={{
                  marginTop: 6,
                  backgroundColor: '#151C28',
                  borderWidth: 1,
                  borderColor: '#263248',
                  borderRadius: 12,
                  overflow: 'hidden',
                }}
              >
                {reversedRounds.map((r, idx) => {
                  const isCurrent = r.id === activeRound.id;
                  const isLast = idx === reversedRounds.length - 1;
                  const statusLabel =
                    r.statut === 'terminee'
                      ? 'Terminée'
                      : r.statut === 'en_cours'
                        ? 'En cours'
                        : 'À venir';
                  const countLabel =
                    r.parties && r.parties.length > 0
                      ? ` · ${r.parties.length} parties`
                      : '';
                  return (
                    <TouchableOpacity
                      key={r.id}
                      onPress={() => {
                        setSelectedRoundId(r.id);
                        setRoundMenuOpen(false);
                      }}
                      activeOpacity={0.78}
                      style={{
                        paddingVertical: 10,
                        paddingHorizontal: 14,
                        backgroundColor: isCurrent ? '#202B3D' : '#151C28',
                        borderLeftWidth: 3,
                        borderLeftColor: isCurrent ? '#38BDF8' : 'transparent',
                        borderBottomWidth: isLast ? 0 : 1,
                        borderBottomColor: 'rgba(38, 50, 72, 0.5)',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 13.5,
                          fontWeight: '700',
                          color: COLORS.text,
                        }}
                      >
                        {r.nom}
                      </Text>
                      <Text
                        style={[
                          TABULAR_NUMS,
                          { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
                        ]}
                      >
                        {statusLabel}
                        {countLabel}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}

            {/* 3. Focus Français summary cards */}
            {!spoilerActive && focusFrenchGames.length > 0 ? (
              <View>
                <SecHead title="Focus Français" />
                <View style={{ gap: 10 }}>
                  {focusFrenchGames.map((p) => (
                    <TouchableOpacity
                      key={`focus-${p.id}`}
                      onPress={() => handleGamePress(p.id, activeRound.id)}
                      activeOpacity={0.78}
                      style={{
                        backgroundColor: '#151C28',
                        borderWidth: 1,
                        borderColor: '#263248',
                        borderLeftWidth: 3,
                        borderLeftColor: '#60A5FA',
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
                        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                          <FocusPlayerLine player={p.blancs} side="white" />
                          <FocusPlayerLine player={p.noirs} side="black" />
                        </View>
                        <ScorePill
                          value={formatResultLabel(p.resultat)}
                          live={p.statut === 'en_cours'}
                          minWidth={48}
                        />
                      </View>
                      {p.resume ? (
                        <Text
                          style={{
                            marginTop: 8,
                            fontSize: 13,
                            lineHeight: 19.5,
                            color: '#CBD5E1',
                          }}
                        >
                          {p.resume}
                        </Text>
                      ) : null}
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : null}

            {/* 4. Parties · ronde */}
            <SecHead title={`Parties · ${activeRound.nom}`} />
            {roundGames.length === 0 ? (
              <View style={{ paddingVertical: 22, alignItems: 'center' }}>
                <Text style={{ fontSize: 13, color: COLORS.textMuted }}>
                  {activeRound.statut === 'a_venir'
                    ? 'Ronde programmée à venir.'
                    : 'Aucune partie publiée pour cette ronde.'}
                </Text>
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                {roundGames.map((game) => (
                  <GameRowCard
                    key={game.id}
                    game={game}
                    spoilerHidden={spoilerActive}
                    onPress={() => handleGamePress(game.id, activeRound.id)}
                  />
                ))}
              </View>
            )}
          </View>
        ) : null}

        {/* 5. Classement (N) — 5-column table (# | Joueur | Elo | Pts | Perf) */}
        {classement.length > 0 ? (
          <View>
            <SecHead title={`Classement (${classement.length})`} />
            {spoilerActive ? (
              <View
                style={{
                  backgroundColor: '#151C28',
                  borderWidth: 1,
                  borderColor: '#263248',
                  borderRadius: 14,
                  padding: 16,
                  alignItems: 'center',
                }}
              >
                <EyeOff size={22} color={COLORS.warnText} />
                <Text
                  style={{
                    fontSize: 13.5,
                    fontWeight: '700',
                    color: COLORS.text,
                    marginTop: 8,
                    textAlign: 'center',
                  }}
                >
                  Classement masqué (Mode anti-spoiler)
                </Text>
                <TouchableOpacity
                  onPress={() => setSpoilerRevealed(true)}
                  activeOpacity={0.78}
                  style={{
                    marginTop: 12,
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderRadius: RADIUS.md,
                    backgroundColor: COLORS.primary,
                  }}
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
                </TouchableOpacity>
              </View>
            ) : (
              <View
                style={{
                  backgroundColor: '#151C28',
                  borderWidth: 1,
                  borderColor: '#263248',
                  borderRadius: 14,
                  overflow: 'hidden',
                }}
              >
                {/* 5-col Table Header */}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingHorizontal: 10,
                    paddingVertical: 9,
                    borderBottomWidth: 1,
                    borderBottomColor: '#263248',
                  }}
                >
                  <Text
                    style={{
                      width: 28,
                      fontSize: 10.5,
                      fontWeight: '700',
                      textTransform: 'uppercase',
                      letterSpacing: 0.4,
                      color: COLORS.textMuted,
                    }}
                  >
                    #
                  </Text>
                  <Text
                    style={{
                      flex: 1,
                      fontSize: 10.5,
                      fontWeight: '700',
                      textTransform: 'uppercase',
                      letterSpacing: 0.4,
                      color: COLORS.textMuted,
                    }}
                  >
                    Joueur
                  </Text>
                  <Text
                    style={{
                      width: 44,
                      textAlign: 'right',
                      fontSize: 10.5,
                      fontWeight: '700',
                      textTransform: 'uppercase',
                      letterSpacing: 0.4,
                      color: COLORS.textMuted,
                    }}
                  >
                    Elo
                  </Text>
                  <Text
                    style={{
                      width: 48,
                      textAlign: 'right',
                      fontSize: 10.5,
                      fontWeight: '700',
                      textTransform: 'uppercase',
                      letterSpacing: 0.4,
                      color: COLORS.textMuted,
                    }}
                  >
                    Pts
                  </Text>
                  <Text
                    style={{
                      width: 44,
                      textAlign: 'right',
                      fontSize: 10.5,
                      fontWeight: '700',
                      textTransform: 'uppercase',
                      letterSpacing: 0.4,
                      color: COLORS.textMuted,
                    }}
                  >
                    Perf
                  </Text>
                </View>

                {standingsSlice.map((row, idx) =>
                  renderStandingRow(
                    row,
                    idx,
                    idx === standingsSlice.length - 1,
                  ),
                )}
              </View>
            )}
          </View>
        ) : !activeRound ? (
          <EmptyState
            title="Aucune donnée disponible"
            description="Ce tournoi ne contient pas encore de parties ou de classement."
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
