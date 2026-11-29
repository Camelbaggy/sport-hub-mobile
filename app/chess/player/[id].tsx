import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  RefreshControl,
  ScrollView,
  Share,
  Text,
  TouchableOpacity,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Eye, EyeOff, Share2 } from 'lucide-react-native';

import {
  buildGameDeepLink,
  buildTournamentDeepLink,
  fetchJoueurDetail,
  flagCodeToEmoji,
  formatDisplayName,
  getCategoryMeta,
  normalizeWikimediaPhotoUrl,
} from '@/portals/chess/api';
import { FollowChessButton, TitleBadge } from '@/portals/chess/components';
import type {
  ChessGameResult,
  ChessPlayerDetail,
  ChessPlayerGameEntry,
  ChessPlayerTournamentResult,
} from '@/portals/chess/types';
import { usePreferences } from '@/store/preferences';
import {
  COLORS,
  EmptyState,
  RADIUS,
  ScorePill,
  ScreenHeader,
  SpoilerText,
  TABULAR_NUMS,
} from '@/ui';

type TournamentFilter =
  | 'tous'
  | 'podiums'
  | 'fide'
  | 'super'
  | 'europe'
  | 'france';

const ALL_TOURNAMENT_FILTERS: Array<{ key: TournamentFilter; label: string }> = [
  { key: 'tous', label: 'Tous' },
  { key: 'podiums', label: 'Podiums' },
  { key: 'fide', label: 'FIDE' },
  { key: 'super', label: 'Super' },
  { key: 'europe', label: 'Europe' },
  { key: 'france', label: 'France' },
];

const MINI_PILL_STYLE: ViewStyle = {
  borderRadius: 6,
  backgroundColor: '#202B3D',
  paddingHorizontal: 7,
  paddingVertical: 2.5,
};

function paramStr(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0]?.trim() ?? '';
  return val?.trim() ?? '';
}

function getInitials(displayName: string): string {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function extractBirthYear(
  anneeNaissance?: number,
  wikidataNaissance?: string,
): number | null {
  if (
    anneeNaissance &&
    Number.isFinite(anneeNaissance) &&
    anneeNaissance > 1800
  ) {
    return anneeNaissance;
  }
  if (wikidataNaissance) {
    const match = /^(\d{4})/.exec(wikidataNaissance.trim());
    if (match) {
      const y = Number.parseInt(match[1], 10);
      if (Number.isFinite(y) && y > 1800) return y;
    }
  }
  return null;
}

function formatMedal(rank?: number): string {
  if (rank === 1) return '🥇';
  if (rank === 2) return '🥈';
  if (rank === 3) return '🥉';
  return rank ? `#${rank}` : '—';
}

function formatGameResult(result: ChessGameResult): string {
  if (result === '1/2-1/2') return '½-½';
  if (result === '*') return 'LIVE';
  return result;
}

function extractYear(t: ChessPlayerTournamentResult): string {
  if (t.annee && Number.isFinite(t.annee)) return String(t.annee);
  if (t.debut && t.debut.length >= 4) return t.debut.slice(0, 4);
  return '';
}

function getIssueBorderColor(issue: ChessPlayerGameEntry['issue']): string {
  switch (issue) {
    case 'v':
      return '#10B981';
    case 'd':
      return '#EF4444';
    case 'n':
    default:
      return '#94A3B8';
  }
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

export default function ChessPlayerDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const fideId = paramStr(params.id);

  const { isSpoilerHidden } = usePreferences();
  const spoilerBase = isSpoilerHidden('chess');
  const [spoilerRevealed, setSpoilerRevealed] = useState(false);
  const spoilerActive = spoilerBase && !spoilerRevealed;

  const [photoError, setPhotoError] = useState(false);
  const [tournamentFilter, setTournamentFilter] =
    useState<TournamentFilter>('tous');
  const [showAllPalmares, setShowAllPalmares] = useState(false);

  const {
    data: player,
    isLoading,
    isError,
    isRefetching,
    refetch,
  } = useQuery<ChessPlayerDetail | null>({
    queryKey: ['chess', 'player', fideId],
    enabled: fideId.length > 0,
    queryFn: () => fetchJoueurDetail(fideId),
  });

  const displayName = useMemo(
    () => (player ? formatDisplayName(player.nom) : ''),
    [player],
  );

  const photoUrl = useMemo(
    () => normalizeWikimediaPhotoUrl(player?.wikidata?.photo_commons, 240),
    [player?.wikidata?.photo_commons],
  );

  const allTournaments = useMemo(() => {
    if (!player) return [];
    if (
      Array.isArray(player.resultats_majeurs) &&
      player.resultats_majeurs.length > 0
    ) {
      return player.resultats_majeurs;
    }
    return Array.isArray(player.tournois) ? player.tournois : [];
  }, [player]);

  const availableFilters = useMemo(() => {
    if (allTournaments.length <= 4) return [];
    return ALL_TOURNAMENT_FILTERS.filter((f) => {
      if (f.key === 'tous') return true;
      if (f.key === 'podiums') {
        return allTournaments.some((r) => r.rang && r.rang <= 3);
      }
      return allTournaments.some(
        (r) => (r.categorie ?? '').toLowerCase() === f.key,
      );
    });
  }, [allTournaments]);

  const filteredTournaments = useMemo(() => {
    if (tournamentFilter === 'tous') return allTournaments;
    if (tournamentFilter === 'podiums') {
      return allTournaments.filter((t) => t.rang >= 1 && t.rang <= 3);
    }
    return allTournaments.filter(
      (t) => (t.categorie ?? '').toLowerCase() === tournamentFilter,
    );
  }, [allTournaments, tournamentFilter]);

  const recentGames = useMemo(
    () => (Array.isArray(player?.parties) ? player.parties.slice(0, 15) : []),
    [player?.parties],
  );

  const palmares = useMemo(
    () => (Array.isArray(player?.palmares) ? player.palmares : []),
    [player?.palmares],
  );

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/chess' as Href);
    }
  };

  const handleShare = async () => {
    const url = `sporthub://chess/player/${encodeURIComponent(fideId)}`;
    const title = displayName || 'Joueur d’échecs';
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

  const handleOpenWikipedia = () => {
    if (!player?.wikipedia?.url) return;
    Linking.openURL(player.wikipedia.url).catch(() => {});
  };

  if (isLoading && !player) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }}>
        <ScreenHeader title="Joueur" onBack={handleBack} />
        <View
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
        >
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text
            style={{ fontSize: 12.5, color: COLORS.textMuted, marginTop: 12 }}
          >
            Chargement de la fiche joueur…
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (isError || !player) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }}>
        <ScreenHeader title="Joueur" onBack={handleBack} />
        <View
          style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 18 }}
        >
          <EmptyState
            title="Joueur introuvable"
            description="Impossible de charger les informations de ce joueur FIDE."
            actionLabel="Réessayer"
            onAction={() => {
              void refetch();
            }}
          />
        </View>
      </SafeAreaView>
    );
  }

  const flag = flagCodeToEmoji(player.drapeau || player.fed);
  const birthYear = extractBirthYear(
    player.annee_naissance,
    player.wikidata?.naissance,
  );
  const classicElo = player.elo?.standard ?? player.elo?.tournoi ?? null;
  const rapidElo = player.elo?.rapid ?? null;
  const blitzElo = player.elo?.blitz ?? null;
  const showPhoto = Boolean(photoUrl && !photoError);
  const car = player.carriere;
  const visiblePalmares = showAllPalmares ? palmares : palmares.slice(0, 8);

  const metaLine = [
    player.pays || player.fed,
    birthYear ? `Né en ${birthYear}` : null,
    `ID FIDE ${player.id}`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      edges={['top', 'left', 'right']}
    >
      <ScreenHeader
        title={`${player.titre ? `${player.titre} ` : ''}${displayName}`}
        onBack={handleBack}
        accentColor={player.francais ? COLORS.french : COLORS.elo}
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
            accessibilityLabel="Partager la fiche joueur"
          >
            <Share2 size={15} color={COLORS.primary} />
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

        {/* 1. Hero card with Monde #X / France #Y pills inside */}
        <View
          style={{
            backgroundColor: '#151C28',
            borderWidth: 1,
            borderColor: '#263248',
            borderRadius: 14,
            paddingVertical: 12,
            paddingHorizontal: 14,
            marginBottom: 10,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {showPhoto && photoUrl ? (
              <Image
                source={{ uri: photoUrl }}
                onError={() => setPhotoError(true)}
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 28,
                  borderWidth: 2,
                  borderColor: '#263248',
                  backgroundColor: '#202B3D',
                }}
                resizeMode="cover"
              />
            ) : (
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 28,
                  backgroundColor: '#202B3D',
                  borderWidth: 2,
                  borderColor: '#263248',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  style={{
                    fontSize: 17,
                    fontWeight: '800',
                    color: COLORS.text,
                  }}
                >
                  {getInitials(displayName)}
                </Text>
              </View>
            )}

            <View style={{ flex: 1, minWidth: 0 }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 6,
                }}
              >
                {flag ? <Text style={{ fontSize: 14 }}>{flag}</Text> : null}
                <TitleBadge title={player.titre} compact />
                <Text
                  style={{
                    fontSize: 16,
                    fontWeight: '700',
                    color: COLORS.text,
                    flexShrink: 1,
                  }}
                  numberOfLines={1}
                >
                  {displayName}
                </Text>
              </View>

              <Text
                style={[
                  TABULAR_NUMS,
                  { fontSize: 11.5, color: COLORS.textMuted, marginTop: 4 },
                ]}
              >
                {metaLine}
              </Text>

              {(player.rangs?.monde_standard ||
                player.rangs?.france_standard) && (
                <View
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: 6,
                    marginTop: 8,
                  }}
                >
                  {player.rangs?.monde_standard ? (
                    <View style={MINI_PILL_STYLE}>
                      <Text
                        style={[
                          TABULAR_NUMS,
                          { fontSize: 11, color: COLORS.textMuted },
                        ]}
                      >
                        Monde{' '}
                        <Text style={{ fontWeight: '700', color: COLORS.text }}>
                          #{player.rangs.monde_standard}
                        </Text>
                      </Text>
                    </View>
                  ) : null}
                  {player.rangs?.france_standard ? (
                    <View style={MINI_PILL_STYLE}>
                      <Text
                        style={[
                          TABULAR_NUMS,
                          { fontSize: 11, color: COLORS.textMuted },
                        ]}
                      >
                        France{' '}
                        <Text style={{ fontWeight: '700', color: COLORS.text }}>
                          #{player.rangs.france_standard}
                        </Text>
                      </Text>
                    </View>
                  ) : null}
                </View>
              )}
            </View>
          </View>

          <View
            style={{
              marginTop: 10,
              paddingTop: 10,
              borderTopWidth: 1,
              borderTopColor: 'rgba(38, 50, 72, 0.55)',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'flex-start',
            }}
          >
            <FollowChessButton
              entityType="player"
              entityId={player.id}
              entityName={displayName}
              ruleValue={player.nom}
              compact
            />
          </View>
        </View>

        {/* 2. Uniform 3-col Elo cards */}
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
          {(
            [
              { label: 'Classique', value: classicElo },
              { label: 'Rapide', value: rapidElo },
              { label: 'Blitz', value: blitzElo },
            ] as const
          ).map((card) => (
            <View
              key={card.label}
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
                {card.label}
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
                {card.value != null ? card.value : '—'}
              </Text>
            </View>
          ))}
        </View>

        {/* 3. Parcours en tournois majeurs (4-col KPIs + filter bar + compact rows in 1 card) */}
        {allTournaments.length > 0 ? (
          <View>
            <SecHead
              title={`Parcours en tournois majeurs (${allTournaments.length})`}
            />

            {/* 4-col KPIs */}
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
              {(
                [
                  {
                    label: 'Tournois',
                    value: String(car?.tournois ?? allTournaments.length),
                    gold: false,
                  },
                  {
                    label: '🥇 Titres',
                    value: String(car?.victoires ?? 0),
                    gold: true,
                  },
                  {
                    label: 'Podiums',
                    value: String(car?.podiums ?? 0),
                    gold: false,
                  },
                  {
                    label: 'Meilleur',
                    value: car?.meilleur_rang ? `#${car.meilleur_rang}` : '—',
                    gold: false,
                  },
                ] as const
              ).map((kpi) => (
                <View
                  key={kpi.label}
                  style={{
                    flex: 1,
                    backgroundColor: '#151C28',
                    borderWidth: 1,
                    borderColor: '#263248',
                    borderRadius: 12,
                    paddingVertical: 10,
                    paddingHorizontal: 8,
                  }}
                >
                  <Text
                    style={{ fontSize: 11, color: COLORS.textMuted }}
                    numberOfLines={1}
                  >
                    {kpi.label}
                  </Text>
                  <Text
                    style={[
                      TABULAR_NUMS,
                      {
                        fontSize: 17.5,
                        fontWeight: '800',
                        color: kpi.gold ? '#FBBF24' : COLORS.text,
                        marginTop: 2,
                      },
                    ]}
                  >
                    {kpi.value}
                  </Text>
                </View>
              ))}
            </View>

            {/* Gold-active filter bar when > 4 tournaments */}
            {availableFilters.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginBottom: 10 }}
                contentContainerStyle={{ gap: 6 }}
              >
                {availableFilters.map((f) => {
                  const active = tournamentFilter === f.key;
                  return (
                    <TouchableOpacity
                      key={f.key}
                      onPress={() => setTournamentFilter(f.key)}
                      activeOpacity={0.78}
                      style={{
                        backgroundColor: active ? '#202B3D' : '#151C28',
                        borderWidth: 1,
                        borderColor: active
                          ? 'rgba(251, 191, 36, 0.45)'
                          : '#263248',
                        borderRadius: 10,
                        paddingVertical: 7,
                        paddingHorizontal: 11,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12.5,
                          fontWeight: '600',
                          color: active ? '#FBBF24' : COLORS.textMuted,
                        }}
                      >
                        {f.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : null}

            {/* Single card with category-left-bordered compact rows */}
            <View
              style={{
                backgroundColor: '#151C28',
                borderWidth: 1,
                borderColor: '#263248',
                borderRadius: 14,
                paddingVertical: 6,
                paddingHorizontal: 10,
                marginBottom: 10,
              }}
            >
              {filteredTournaments.length > 0 ? (
                filteredTournaments.map((r, idx) => {
                  const catMeta = getCategoryMeta(r.categorie ?? 'super');
                  const year = extractYear(r);
                  const isLast = idx === filteredTournaments.length - 1;
                  const metaParts: string[] = [];
                  if (year) metaParts.push(year);
                  if (r.nb_joueurs) {
                    metaParts.push(
                      r.rang ? `${r.rang}/${r.nb_joueurs}` : `${r.nb_joueurs} j.`,
                    );
                  }
                  if (r.perf != null) metaParts.push(`Perf ${r.perf}`);

                  return (
                    <TouchableOpacity
                      key={`${r.id}-${idx}`}
                      onPress={() =>
                        router.push(buildTournamentDeepLink(r.id) as Href)
                      }
                      activeOpacity={0.78}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                        paddingVertical: 7,
                        paddingLeft: 8,
                        paddingRight: 4,
                        borderLeftWidth: 3,
                        borderLeftColor: catMeta.color,
                        borderBottomWidth: isLast ? 0 : 1,
                        borderBottomColor: 'rgba(38, 50, 72, 0.5)',
                      }}
                    >
                      <Text
                        style={[
                          TABULAR_NUMS,
                          {
                            width: 34,
                            textAlign: 'center',
                            fontWeight: '700',
                            fontSize: 13.5,
                            color: r.rang === 1 ? '#FBBF24' : COLORS.text,
                          },
                        ]}
                      >
                        {formatMedal(r.rang)}
                      </Text>

                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text
                          style={{
                            fontSize: 13,
                            fontWeight: '600',
                            color: COLORS.text,
                          }}
                          numberOfLines={1}
                        >
                          {r.nom}
                        </Text>
                        {metaParts.length > 0 ? (
                          <Text
                            style={[
                              TABULAR_NUMS,
                              { fontSize: 11, color: COLORS.textMuted },
                            ]}
                            numberOfLines={1}
                          >
                            {metaParts.join(' · ')}
                          </Text>
                        ) : null}
                      </View>

                      {r.score != null ? (
                        <Text
                          style={[
                            TABULAR_NUMS,
                            {
                              fontSize: 13,
                              fontWeight: '700',
                              color: COLORS.text,
                              flexShrink: 0,
                            },
                          ]}
                        >
                          {r.score}
                          {r.jouees ? (
                            <Text
                              style={{
                                fontWeight: '400',
                                color: COLORS.textMuted,
                              }}
                            >
                              /{r.jouees}
                            </Text>
                          ) : null}
                        </Text>
                      ) : null}
                    </TouchableOpacity>
                  );
                })
              ) : (
                <Text
                  style={{
                    fontSize: 12.5,
                    color: COLORS.textMuted,
                    textAlign: 'center',
                    paddingVertical: 10,
                  }}
                >
                  Aucun tournoi pour ce filtre.
                </Text>
              )}
            </View>
          </View>
        ) : null}

        {/* 4. Compact Bilan card */}
        {player.bilan && player.bilan.parties > 0 ? (
          <View
            style={{
              backgroundColor: '#151C28',
              borderWidth: 1,
              borderColor: '#263248',
              borderRadius: 14,
              paddingVertical: 12,
              paddingHorizontal: 14,
              marginBottom: 10,
            }}
          >
            <Text
              style={[
                TABULAR_NUMS,
                { fontSize: 11.5, color: COLORS.textMuted, marginBottom: 6 },
              ]}
            >
              Bilan parties analysées ({player.bilan.parties} parties)
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <View style={MINI_PILL_STYLE}>
                <Text
                  style={[
                    TABULAR_NUMS,
                    { fontSize: 11, color: COLORS.textMuted },
                  ]}
                >
                  <Text style={{ fontWeight: '700', color: COLORS.text }}>
                    {player.bilan.v}
                  </Text>{' '}
                  V ·{' '}
                  <Text style={{ fontWeight: '700', color: COLORS.text }}>
                    {player.bilan.n}
                  </Text>{' '}
                  N ·{' '}
                  <Text style={{ fontWeight: '700', color: COLORS.text }}>
                    {player.bilan.d}
                  </Text>{' '}
                  D
                </Text>
              </View>
              {player.bilan.precision_moy != null ? (
                <View style={MINI_PILL_STYLE}>
                  <Text
                    style={[
                      TABULAR_NUMS,
                      { fontSize: 11, color: COLORS.textMuted },
                    ]}
                  >
                    Précision moy.{' '}
                    <Text style={{ fontWeight: '700', color: COLORS.text }}>
                      {player.bilan.precision_moy.toFixed(1).replace('.', ',')}{' '}
                      %
                    </Text>
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* 5. 🏆 Titres historiques (first 8 + collapsible toggle) */}
        {palmares.length > 0 ? (
          <View>
            <SecHead title={`🏆 Titres historiques (${palmares.length})`} />
            <View
              style={{
                backgroundColor: '#151C28',
                borderWidth: 1,
                borderColor: '#263248',
                borderRadius: 14,
                paddingVertical: 8,
                paddingHorizontal: 12,
                marginBottom: 10,
              }}
            >
              {visiblePalmares.map((item, idx) => {
                const isLast =
                  idx === visiblePalmares.length - 1 && palmares.length <= 8;
                return (
                  <View
                    key={`${item.titre}-${item.annee ?? idx}`}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      paddingVertical: 6,
                      borderBottomWidth: isLast ? 0 : 1,
                      borderBottomColor: 'rgba(38, 50, 72, 0.5)',
                    }}
                  >
                    <Text
                      style={{
                        flex: 1,
                        fontSize: 13,
                        color: COLORS.text,
                      }}
                    >
                      {item.titre}
                    </Text>
                    {item.annee != null ? (
                      <Text
                        style={[
                          TABULAR_NUMS,
                          {
                            fontSize: 13,
                            fontWeight: '700',
                            color: '#FBBF24',
                            flexShrink: 0,
                          },
                        ]}
                      >
                        {item.annee}
                      </Text>
                    ) : null}
                  </View>
                );
              })}

              {palmares.length > 8 ? (
                <TouchableOpacity
                  onPress={() => setShowAllPalmares((prev) => !prev)}
                  activeOpacity={0.78}
                  style={{ paddingTop: 8, paddingBottom: 2 }}
                >
                  <Text
                    style={{
                      fontSize: 12.5,
                      fontWeight: '600',
                      color: '#38BDF8',
                    }}
                  >
                    {showAllPalmares
                      ? 'Masquer les titres supplémentaires'
                      : `Voir les ${palmares.length - 8} autres titres`}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* 6. Wikipédia */}
        {player.wikipedia?.extrait ? (
          <View
            style={{
              backgroundColor: '#151C28',
              borderWidth: 1,
              borderColor: '#263248',
              borderRadius: 12,
              padding: 12,
              marginTop: 4,
              marginBottom: 10,
            }}
          >
            <Text
              style={{
                fontSize: 13,
                lineHeight: 20,
                color: '#CBD5E1',
              }}
            >
              {player.wikipedia.extrait}
            </Text>
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                marginTop: 8,
              }}
            >
              <Text style={{ fontSize: 11.5, color: COLORS.textMuted }}>
                Source :{' '}
              </Text>
              {player.wikipedia.url ? (
                <TouchableOpacity
                  onPress={handleOpenWikipedia}
                  activeOpacity={0.78}
                >
                  <Text
                    style={{
                      fontSize: 11.5,
                      fontWeight: '600',
                      color: '#38BDF8',
                    }}
                  >
                    Wikipédia FR
                  </Text>
                </TouchableOpacity>
              ) : (
                <Text style={{ fontSize: 11.5, color: COLORS.textMuted }}>
                  Wikipédia FR
                </Text>
              )}
              <Text style={{ fontSize: 11.5, color: COLORS.textMuted }}>
                {' '}
                ({player.wikipedia.licence || 'CC BY-SA 4.0'})
              </Text>
            </View>
          </View>
        ) : null}

        {/* 7. Parties récentes (up to 15, colored win/loss/draw left border) */}
        {recentGames.length > 0 ? (
          <View>
            <SecHead title="Parties récentes" />
            <View style={{ gap: 10 }}>
              {recentGames.map((g, idx) => {
                const oppFlag = flagCodeToEmoji(g.adversaire_drapeau);
                const oppName = formatDisplayName(g.adversaire);
                const leftColor = spoilerActive
                  ? '#94A3B8'
                  : getIssueBorderColor(g.issue);
                const subParts = [g.tournoi, g.ronde];
                if (g.precision != null && !spoilerActive) {
                  subParts.push(
                    `${g.precision.toFixed(1).replace('.', ',')} %`,
                  );
                }

                return (
                  <TouchableOpacity
                    key={`${g.partie_id}-${idx}`}
                    onPress={() =>
                      router.push(
                        buildGameDeepLink(g.partie_id, {
                          tournamentId: g.tournoi_id,
                          roundId: g.ronde_id,
                        }) as Href,
                      )
                    }
                    activeOpacity={0.78}
                    style={{
                      backgroundColor: '#151C28',
                      borderWidth: 1,
                      borderColor: '#263248',
                      borderLeftWidth: 3,
                      borderLeftColor: leftColor,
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
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 6,
                          }}
                        >
                          <View
                            style={{
                              width: 9,
                              height: 9,
                              borderRadius: 2,
                              borderWidth: 1,
                              backgroundColor:
                                g.couleur === 'blancs' ? '#F8FAFC' : '#1E293B',
                              borderColor: '#475569',
                            }}
                          />
                          <Text
                            style={{ fontSize: 13.5, color: COLORS.text }}
                            numberOfLines={1}
                          >
                            vs {oppFlag ? `${oppFlag} ` : ''}
                            <Text style={{ fontWeight: '700' }}>{oppName}</Text>
                          </Text>
                          {g.adversaire_elo != null ? (
                            <Text
                              style={[
                                TABULAR_NUMS,
                                { fontSize: 12, color: COLORS.textMuted },
                              ]}
                            >
                              {g.adversaire_elo}
                            </Text>
                          ) : null}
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
                          numberOfLines={1}
                        >
                          {subParts.filter(Boolean).join(' · ')}
                        </Text>
                      </View>

                      <View style={{ flexShrink: 0 }}>
                        {spoilerActive ? (
                          <SpoilerText
                            value={formatGameResult(g.resultat)}
                            hidden
                            placeholder="Masqué"
                            className="text-xs font-mono font-bold"
                          />
                        ) : (
                          <ScorePill
                            value={formatGameResult(g.resultat)}
                            live={g.resultat === '*'}
                            minWidth={46}
                          />
                        )}
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
