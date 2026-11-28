import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
  Award,
  BookOpen,
  Calendar,
  ExternalLink,
  Eye,
  EyeOff,
  MapPin,
  Medal,
  Share2,
  Swords,
} from 'lucide-react-native';

import {
  buildGameDeepLink,
  buildTournamentDeepLink,
  fetchJoueurDetail,
  flagCodeToEmoji,
  formatDisplayName,
  normalizeWikimediaPhotoUrl,
} from '@/portals/chess/api';
import {
  ChessCategoryBadge,
  FollowChessButton,
  TitleBadge,
} from '@/portals/chess/components';
import type {
  ChessGameResult,
  ChessPlayerDetail,
  ChessPlayerGameEntry,
  ChessPlayerTournamentResult,
} from '@/portals/chess/types';
import { usePreferences } from '@/store/preferences';
import {
  Card,
  COLORS,
  EmptyState,
  FilterChips,
  type FilterChipOption,
  RADIUS,
  ScorePill,
  ScreenHeader,
  SectionHeader,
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

const TOURNAMENT_FILTERS: FilterChipOption<TournamentFilter>[] = [
  { key: 'tous', label: 'Tous' },
  { key: 'podiums', label: 'Podiums', accentColor: COLORS.elo },
  { key: 'fide', label: 'FIDE', accentColor: COLORS.fide },
  { key: 'super', label: 'Super', accentColor: COLORS.primary },
  { key: 'europe', label: 'Europe', accentColor: '#34D399' },
  { key: 'france', label: 'France', accentColor: COLORS.french },
];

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
  if (anneeNaissance && Number.isFinite(anneeNaissance) && anneeNaissance > 1800) {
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

function formatRankDisplay(rank: number): string {
  if (rank === 1) return '🥇';
  if (rank === 2) return '🥈';
  if (rank === 3) return '🥉';
  return `#${rank}`;
}

function formatScore(score: number | null | undefined): string {
  if (score === null || score === undefined || !Number.isFinite(score)) {
    return '—';
  }
  const rounded = Math.round(score * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function formatGameResult(result: ChessGameResult): string {
  if (result === '1/2-1/2') return '½–½';
  if (result === '*') return 'En cours';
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

function getIssueLabel(issue: ChessPlayerGameEntry['issue']): {
  text: string;
  color: string;
} {
  switch (issue) {
    case 'v':
      return { text: 'Victoire', color: '#34D399' };
    case 'd':
      return { text: 'Défaite', color: '#F87171' };
    case 'n':
    default:
      return { text: 'Nulle', color: '#CBD5E1' };
  }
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
    const list =
      Array.isArray(player.resultats_majeurs) &&
      player.resultats_majeurs.length > 0
        ? player.resultats_majeurs
        : Array.isArray(player.tournois)
          ? player.tournois
          : [];
    return list;
  }, [player]);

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
    () => (Array.isArray(player?.parties) ? player.parties.slice(0, 20) : []),
    [player?.parties],
  );

  const rankPills = useMemo(() => {
    if (!player?.rangs) return [];
    const r = player.rangs;
    const pills: Array<{ label: string; value: string; accent: string }> = [];
    if (r.monde_standard) {
      pills.push({
        label: 'Monde',
        value: `#${r.monde_standard}`,
        accent: '#C4B5FD',
      });
    }
    if (r.france_standard) {
      pills.push({
        label: 'France',
        value: `#${r.france_standard}`,
        accent: '#60A5FA',
      });
    }
    if (r.femmes_standard) {
      pills.push({
        label: 'Femmes',
        value: `#${r.femmes_standard}`,
        accent: '#F472B6',
      });
    }
    if (r.monde_rapid) {
      pills.push({
        label: 'Monde Rapide',
        value: `#${r.monde_rapid}`,
        accent: '#38BDF8',
      });
    }
    if (r.monde_blitz) {
      pills.push({
        label: 'Monde Blitz',
        value: `#${r.monde_blitz}`,
        accent: '#FBBF24',
      });
    }
    if (r.france_rapid && !r.monde_rapid) {
      pills.push({
        label: 'FR Rapide',
        value: `#${r.france_rapid}`,
        accent: '#60A5FA',
      });
    }
    if (r.france_blitz && !r.monde_blitz) {
      pills.push({
        label: 'FR Blitz',
        value: `#${r.france_blitz}`,
        accent: '#60A5FA',
      });
    }
    return pills;
  }, [player?.rangs]);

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

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      edges={['top', 'left', 'right']}
    >
      {/* Compact ScreenHeader */}
      <ScreenHeader
        title={displayName}
        subtitle={
          [player.titre, player.pays, `FIDE ${player.id}`]
            .filter(Boolean)
            .join(' · ') || undefined
        }
        onBack={handleBack}
        accentColor={player.francais ? COLORS.french : COLORS.elo}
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
            accessibilityLabel="Partager la fiche joueur"
          >
            <Share2 size={15} color={COLORS.primary} />
          </Pressable>
        }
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
              <Text style={{ fontSize: 12, color: COLORS.text, flex: 1 }}>
                {spoilerActive
                  ? 'Mode anti-spoiler actif : résultats des parties masqués'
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

        {/* Hero Card */}
        <View style={{ marginHorizontal: 14, marginTop: 12 }}>
          <Card
            accentColor={player.francais ? COLORS.french : COLORS.elo}
            highlightFrench={Boolean(player.francais)}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              {showPhoto && photoUrl ? (
                <Image
                  source={{ uri: photoUrl }}
                  onError={() => setPhotoError(true)}
                  style={{
                    width: 68,
                    height: 68,
                    borderRadius: 34,
                    borderWidth: 2,
                    borderColor: player.francais ? COLORS.french : COLORS.elo,
                    backgroundColor: COLORS.surfaceElevated,
                  }}
                  resizeMode="cover"
                />
              ) : (
                <View
                  style={{
                    width: 68,
                    height: 68,
                    borderRadius: 34,
                    backgroundColor: COLORS.surfaceElevated,
                    borderWidth: 2,
                    borderColor: player.francais ? COLORS.french : COLORS.elo,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text
                    style={{
                      fontSize: 20,
                      fontWeight: '800',
                      color: COLORS.text,
                    }}
                  >
                    {getInitials(displayName)}
                  </Text>
                </View>
              )}

              <View style={{ flex: 1, gap: 4 }}>
                <View
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <TitleBadge title={player.titre} />
                  {flag ? <Text style={{ fontSize: 15 }}>{flag}</Text> : null}
                  {player.francais ? (
                    <View
                      style={{
                        paddingHorizontal: 7,
                        paddingVertical: 1.5,
                        borderRadius: RADIUS.pill,
                        backgroundColor: COLORS.frenchSoft,
                        borderWidth: 1,
                        borderColor: 'rgba(96, 165, 250, 0.40)',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: '800',
                          color: COLORS.french,
                        }}
                      >
                        FR
                      </Text>
                    </View>
                  ) : null}
                </View>

                <Text
                  style={{
                    fontSize: 18,
                    fontWeight: '800',
                    color: COLORS.text,
                    letterSpacing: -0.3,
                  }}
                >
                  {displayName}
                </Text>

                <View
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    columnGap: 10,
                    rowGap: 3,
                  }}
                >
                  {player.pays ? (
                    <Text style={{ fontSize: 12, color: COLORS.textSecondary }}>
                      {player.pays}
                    </Text>
                  ) : null}
                  {birthYear ? (
                    <View
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                    >
                      <Calendar size={11} color={COLORS.textMuted} />
                      <Text
                        style={[
                          TABULAR_NUMS,
                          { fontSize: 12, color: COLORS.textMuted },
                        ]}
                      >
                        Né en {birthYear}
                      </Text>
                    </View>
                  ) : null}
                  {player.wikidata?.lieu_naissance ? (
                    <View
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                    >
                      <MapPin size={11} color={COLORS.textMuted} />
                      <Text style={{ fontSize: 12, color: COLORS.textMuted }}>
                        {player.wikidata.lieu_naissance}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </View>

            <View
              style={{
                marginTop: 12,
                paddingTop: 10,
                borderTopWidth: 1,
                borderTopColor: COLORS.borderSubtle,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <FollowChessButton
                entityType="player"
                entityId={player.id}
                entityName={displayName}
                ruleValue={player.nom}
                compact
              />
              <Text
                style={[
                  TABULAR_NUMS,
                  { fontSize: 11, color: COLORS.placeholder, fontWeight: '600' },
                ]}
              >
                FIDE {player.id}
              </Text>
            </View>
          </Card>
        </View>

        {/* 3 Elo KPI Cards + FIDE rank pills */}
        <View style={{ marginHorizontal: 14, marginTop: 10, gap: 9 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(
              [
                {
                  label: 'Classique',
                  value: classicElo,
                  accent: COLORS.elo,
                  border: 'rgba(251, 191, 36, 0.35)',
                },
                {
                  label: 'Rapide',
                  value: rapidElo,
                  accent: COLORS.primary,
                  border: COLORS.border,
                },
                {
                  label: 'Blitz',
                  value: blitzElo,
                  accent: COLORS.chess,
                  border: COLORS.border,
                },
              ] as const
            ).map((card) => (
              <View
                key={card.label}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  paddingHorizontal: 8,
                  borderRadius: RADIUS.tile,
                  backgroundColor: COLORS.surface,
                  borderWidth: 1,
                  borderColor: card.border,
                  alignItems: 'center',
                }}
              >
                <Text
                  style={{
                    fontSize: 10,
                    fontWeight: '700',
                    textTransform: 'uppercase',
                    letterSpacing: 0.6,
                    color: COLORS.textMuted,
                  }}
                >
                  {card.label}
                </Text>
                <Text
                  style={[
                    TABULAR_NUMS,
                    {
                      fontSize: 20,
                      fontWeight: '800',
                      marginTop: 3,
                      color:
                        card.value != null ? card.accent : COLORS.placeholder,
                    },
                  ]}
                >
                  {card.value != null ? card.value : '—'}
                </Text>
              </View>
            ))}
          </View>

          {rankPills.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {rankPills.map((pill) => (
                <View
                  key={pill.label}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    paddingHorizontal: 9,
                    paddingVertical: 4,
                    borderRadius: RADIUS.pill,
                    backgroundColor: COLORS.surface,
                    borderWidth: 1,
                    borderColor: COLORS.border,
                  }}
                >
                  <Text style={{ fontSize: 11, color: COLORS.textMuted }}>
                    {pill.label}
                  </Text>
                  <Text
                    style={[
                      TABULAR_NUMS,
                      { color: pill.accent, fontSize: 12, fontWeight: '800' },
                    ]}
                  >
                    {pill.value}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        {/* Career KPIs */}
        {player.carriere ? (
          <View style={{ marginHorizontal: 14, marginTop: 18 }}>
            <SectionHeader title="Carrière" accentColor={COLORS.primary} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(
                [
                  {
                    label: 'Tournois',
                    value: String(player.carriere.tournois),
                  },
                  {
                    label: 'Titres',
                    value: String(player.carriere.victoires),
                  },
                  {
                    label: 'Podiums',
                    value: String(player.carriere.podiums),
                  },
                  {
                    label: 'Meilleur rang',
                    value:
                      player.carriere.meilleur_rang != null
                        ? `#${player.carriere.meilleur_rang}`
                        : '—',
                  },
                  {
                    label: 'Perf moy.',
                    value:
                      player.carriere.perf_moy != null
                        ? String(Math.round(player.carriere.perf_moy))
                        : '—',
                  },
                ] as const
              ).map((kpi) => (
                <View
                  key={kpi.label}
                  style={{
                    minWidth: '30%',
                    flex: 1,
                    paddingHorizontal: 10,
                    paddingVertical: 10,
                    borderRadius: RADIUS.tile,
                    backgroundColor: COLORS.surface,
                    borderWidth: 1,
                    borderColor: COLORS.border,
                    alignItems: 'center',
                  }}
                >
                  <Text
                    style={[
                      TABULAR_NUMS,
                      { fontSize: 16, fontWeight: '800', color: COLORS.text },
                    ]}
                  >
                    {kpi.value}
                  </Text>
                  <Text
                    style={{
                      fontSize: 10.5,
                      color: COLORS.textMuted,
                      marginTop: 2,
                    }}
                  >
                    {kpi.label}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* Major Tournament Results */}
        {allTournaments.length > 0 ? (
          <View style={{ marginTop: 20 }}>
            <View style={{ marginHorizontal: 14 }}>
              <SectionHeader
                title={`Résultats en tournois (${filteredTournaments.length})`}
                accentColor={COLORS.elo}
              />
            </View>

            <View style={{ marginBottom: 10 }}>
              <FilterChips
                options={TOURNAMENT_FILTERS}
                activeKey={tournamentFilter}
                onChange={setTournamentFilter}
                accentColor={COLORS.primary}
              />
            </View>

            <View style={{ marginHorizontal: 14, gap: 8 }}>
              {filteredTournaments.length > 0 ? (
                filteredTournaments.map((t, idx) => {
                  const year = extractYear(t);
                  return (
                    <Card
                      key={`${t.id}-${idx}`}
                      onPress={() =>
                        router.push(buildTournamentDeepLink(t.id) as Href)
                      }
                      compact
                    >
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 10,
                        }}
                      >
                        <View style={{ width: 38, alignItems: 'center' }}>
                          <Text
                            style={[
                              TABULAR_NUMS,
                              {
                                fontWeight: '800',
                                fontSize: t.rang <= 3 ? 16 : 12.5,
                                color:
                                  t.rang <= 3
                                    ? COLORS.gold
                                    : COLORS.textSecondary,
                              },
                            ]}
                          >
                            {formatRankDisplay(t.rang)}
                          </Text>
                          {t.nb_joueurs ? (
                            <Text
                              style={[
                                TABULAR_NUMS,
                                { fontSize: 10, color: COLORS.placeholder },
                              ]}
                            >
                              /{t.nb_joueurs}
                            </Text>
                          ) : null}
                        </View>

                        <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
                          <Text
                            style={{
                              fontSize: 13.5,
                              fontWeight: '700',
                              color: COLORS.text,
                            }}
                            numberOfLines={1}
                          >
                            {t.nom}
                          </Text>
                          <View
                            style={{
                              flexDirection: 'row',
                              flexWrap: 'wrap',
                              alignItems: 'center',
                              gap: 6,
                            }}
                          >
                            {year ? (
                              <Text
                                style={[
                                  TABULAR_NUMS,
                                  { fontSize: 11, color: COLORS.textMuted },
                                ]}
                              >
                                {year}
                              </Text>
                            ) : null}
                            {t.categorie ? (
                              <ChessCategoryBadge
                                category={t.categorie}
                                compact
                              />
                            ) : null}
                          </View>
                        </View>

                        <View style={{ alignItems: 'flex-end' }}>
                          <Text
                            style={[
                              TABULAR_NUMS,
                              {
                                fontSize: 13,
                                fontWeight: '800',
                                color: COLORS.text,
                              },
                            ]}
                          >
                            {formatScore(t.score)}/{t.jouees}
                          </Text>
                          {t.perf != null ? (
                            <Text
                              style={[
                                TABULAR_NUMS,
                                {
                                  fontSize: 11,
                                  fontWeight: '600',
                                  color: COLORS.primary,
                                  marginTop: 2,
                                },
                              ]}
                            >
                              Perf {t.perf}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                    </Card>
                  );
                })
              ) : (
                <Card compact>
                  <Text
                    style={{
                      fontSize: 12.5,
                      color: COLORS.textMuted,
                      textAlign: 'center',
                      paddingVertical: 8,
                    }}
                  >
                    Aucun tournoi pour ce filtre.
                  </Text>
                </Card>
              )}
            </View>
          </View>
        ) : null}

        {/* Analyzed Games Record (Bilan) */}
        {player.bilan && player.bilan.parties > 0 ? (
          <View style={{ marginHorizontal: 14, marginTop: 20 }}>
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
                    <Swords size={14} color={COLORS.primary} />
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.6,
                        color: COLORS.text,
                      }}
                    >
                      Bilan analysé ({player.bilan.parties})
                    </Text>
                  </View>
                  {player.bilan.precision_moy != null ? (
                    <View
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 2.5,
                        borderRadius: RADIUS.pill,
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
                        Préc. {player.bilan.precision_moy.toFixed(1)}%
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View
                    style={{
                      flex: 1,
                      paddingVertical: 9,
                      borderRadius: RADIUS.md,
                      backgroundColor: COLORS.winSoft,
                      borderWidth: 1,
                      borderColor: 'rgba(16, 185, 129, 0.35)',
                      alignItems: 'center',
                    }}
                  >
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 16, fontWeight: '800', color: COLORS.winText },
                      ]}
                    >
                      {player.bilan.v}
                    </Text>
                    <Text style={{ fontSize: 10.5, color: COLORS.winText }}>
                      Victoires
                    </Text>
                  </View>
                  <View
                    style={{
                      flex: 1,
                      paddingVertical: 9,
                      borderRadius: RADIUS.md,
                      backgroundColor: COLORS.surfaceElevated,
                      borderWidth: 1,
                      borderColor: COLORS.border,
                      alignItems: 'center',
                    }}
                  >
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 16, fontWeight: '800', color: COLORS.text },
                      ]}
                    >
                      {player.bilan.n}
                    </Text>
                    <Text style={{ fontSize: 10.5, color: COLORS.textMuted }}>
                      Nulles
                    </Text>
                  </View>
                  <View
                    style={{
                      flex: 1,
                      paddingVertical: 9,
                      borderRadius: RADIUS.md,
                      backgroundColor: COLORS.lossSoft,
                      borderWidth: 1,
                      borderColor: COLORS.liveBorder,
                      alignItems: 'center',
                    }}
                  >
                    <Text
                      style={[
                        TABULAR_NUMS,
                        {
                          fontSize: 16,
                          fontWeight: '800',
                          color: COLORS.lossText,
                        },
                      ]}
                    >
                      {player.bilan.d}
                    </Text>
                    <Text style={{ fontSize: 10.5, color: COLORS.lossText }}>
                      Défaites
                    </Text>
                  </View>
                </View>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 10,
                      paddingVertical: 8,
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
                        gap: 6,
                      }}
                    >
                      <View
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: 2,
                          backgroundColor: COLORS.text,
                          borderWidth: 1,
                          borderColor: COLORS.textMuted,
                        }}
                      />
                      <Text style={{ fontSize: 12, color: COLORS.textSecondary }}>
                        Blancs
                      </Text>
                    </View>
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 12, fontWeight: '700', color: COLORS.text },
                      ]}
                    >
                      <Text style={{ color: COLORS.winText }}>
                        {player.bilan.blancs.v}V
                      </Text>{' '}
                      · {player.bilan.blancs.n}N ·{' '}
                      <Text style={{ color: COLORS.lossText }}>
                        {player.bilan.blancs.d}D
                      </Text>
                    </Text>
                  </View>

                  <View
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 10,
                      paddingVertical: 8,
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
                        gap: 6,
                      }}
                    >
                      <View
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: 2,
                          backgroundColor: COLORS.bg,
                          borderWidth: 1,
                          borderColor: '#475569',
                        }}
                      />
                      <Text style={{ fontSize: 12, color: COLORS.textSecondary }}>
                        Noirs
                      </Text>
                    </View>
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 12, fontWeight: '700', color: COLORS.text },
                      ]}
                    >
                      <Text style={{ color: COLORS.winText }}>
                        {player.bilan.noirs.v}V
                      </Text>{' '}
                      · {player.bilan.noirs.n}N ·{' '}
                      <Text style={{ color: COLORS.lossText }}>
                        {player.bilan.noirs.d}D
                      </Text>
                    </Text>
                  </View>
                </View>
              </View>
            </Card>
          </View>
        ) : null}

        {/* Recent Games (up to 20) */}
        {recentGames.length > 0 ? (
          <View style={{ marginHorizontal: 14, marginTop: 20 }}>
            <SectionHeader
              title={`Parties récentes (${recentGames.length})`}
              accentColor={COLORS.primary}
            />
            <View style={{ gap: 8 }}>
              {recentGames.map((g, idx) => {
                const oppFlag = flagCodeToEmoji(g.adversaire_drapeau);
                const oppName = formatDisplayName(g.adversaire);
                const borderColor = spoilerActive
                  ? COLORS.placeholder
                  : getIssueBorderColor(g.issue);
                const issueMeta = getIssueLabel(g.issue);

                return (
                  <Card
                    key={`${g.partie_id}-${idx}`}
                    onPress={() =>
                      router.push(
                        buildGameDeepLink(g.partie_id, {
                          tournamentId: g.tournoi_id,
                          roundId: g.ronde_id,
                        }) as Href,
                      )
                    }
                    accentColor={borderColor}
                    compact
                  >
                    <View style={{ gap: 6 }}>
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
                            gap: 6,
                            flex: 1,
                            minWidth: 0,
                          }}
                        >
                          <View
                            style={{
                              width: 9,
                              height: 9,
                              borderRadius: 2,
                              borderWidth: 1,
                              backgroundColor:
                                g.couleur === 'blancs' ? COLORS.text : COLORS.bg,
                              borderColor:
                                g.couleur === 'blancs'
                                  ? COLORS.textMuted
                                  : '#475569',
                            }}
                          />
                          <Text
                            style={{ fontSize: 11.5, color: COLORS.textMuted }}
                          >
                            vs
                          </Text>
                          {oppFlag ? (
                            <Text style={{ fontSize: 12 }}>{oppFlag}</Text>
                          ) : null}
                          <Text
                            style={{
                              fontSize: 13.5,
                              fontWeight: '700',
                              color: COLORS.text,
                              flex: 1,
                            }}
                            numberOfLines={1}
                          >
                            {oppName}
                          </Text>
                          {g.adversaire_elo != null ? (
                            <Text
                              style={[
                                TABULAR_NUMS,
                                {
                                  fontSize: 11.5,
                                  color: COLORS.textMuted,
                                  fontWeight: '600',
                                },
                              ]}
                            >
                              {g.adversaire_elo}
                            </Text>
                          ) : null}
                        </View>

                        {spoilerActive ? (
                          <SpoilerText
                            value={formatGameResult(g.resultat)}
                            hidden
                            placeholder="Masqué"
                            className="text-xs font-mono font-bold"
                          />
                        ) : (
                          <View style={{ alignItems: 'flex-end', gap: 2 }}>
                            <ScorePill
                              value={formatGameResult(g.resultat)}
                              live={g.resultat === '*'}
                              minWidth={46}
                            />
                            <Text
                              style={{
                                color: issueMeta.color,
                                fontSize: 10,
                                fontWeight: '700',
                              }}
                            >
                              {issueMeta.text}
                            </Text>
                          </View>
                        )}
                      </View>

                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          paddingTop: 5,
                          borderTopWidth: 1,
                          borderTopColor: COLORS.borderSubtle,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            color: COLORS.textMuted,
                            flex: 1,
                          }}
                          numberOfLines={1}
                        >
                          {g.tournoi} · {g.ronde}
                        </Text>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          {g.eco ? (
                            <Text
                              style={[
                                TABULAR_NUMS,
                                {
                                  fontSize: 10.5,
                                  fontWeight: '700',
                                  color: COLORS.textMuted,
                                },
                              ]}
                            >
                              {g.eco}
                            </Text>
                          ) : null}
                          {g.precision != null && !spoilerActive ? (
                            <Text
                              style={[
                                TABULAR_NUMS,
                                {
                                  fontSize: 10.5,
                                  fontWeight: '700',
                                  color: COLORS.primary,
                                },
                              ]}
                            >
                              {g.precision.toFixed(0)}%
                            </Text>
                          ) : null}
                        </View>
                      </View>
                    </View>
                  </Card>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Wikidata Palmares */}
        {Array.isArray(player.palmares) && player.palmares.length > 0 ? (
          <View style={{ marginHorizontal: 14, marginTop: 20 }}>
            <Card compact>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  marginBottom: 8,
                }}
              >
                <Medal size={14} color={COLORS.elo} />
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: '700',
                    textTransform: 'uppercase',
                    letterSpacing: 0.6,
                    color: COLORS.text,
                  }}
                >
                  Palmarès
                </Text>
              </View>
              <View>
                {player.palmares.map((item, idx) => {
                  const isLast = idx === player.palmares!.length - 1;
                  return (
                    <View
                      key={`${item.titre}-${item.annee ?? idx}`}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        paddingVertical: 7,
                        borderBottomWidth: isLast ? 0 : 1,
                        borderBottomColor: COLORS.borderSubtle,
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
                        <Award size={13} color={COLORS.elo} />
                        <Text
                          style={{
                            fontSize: 12.5,
                            color: COLORS.textSecondary,
                            flex: 1,
                          }}
                        >
                          {item.titre}
                        </Text>
                      </View>
                      {item.annee != null ? (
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
                          {item.annee}
                        </Text>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            </Card>
          </View>
        ) : null}

        {/* Wikipedia FR Extract */}
        {player.wikipedia?.extrait ? (
          <View style={{ marginHorizontal: 14, marginTop: 20 }}>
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
                    <BookOpen size={14} color={COLORS.primary} />
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.6,
                        color: COLORS.text,
                      }}
                    >
                      Biographie (Wikipédia FR)
                    </Text>
                  </View>
                  <Text style={{ fontSize: 10, color: COLORS.placeholder }}>
                    CC BY-SA 4.0
                  </Text>
                </View>

                <Text
                  style={{
                    fontSize: 13,
                    lineHeight: 21,
                    color: '#CBD5E1',
                  }}
                >
                  {player.wikipedia.extrait}
                </Text>

                {player.wikipedia.url ? (
                  <Pressable
                    onPress={handleOpenWikipedia}
                    style={({ pressed }) => ({
                      alignSelf: 'flex-start',
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      paddingHorizontal: 12,
                      paddingVertical: 7,
                      borderRadius: RADIUS.md,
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
                      Lire l’article sur Wikipédia
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </Card>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
