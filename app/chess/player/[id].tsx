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
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  ExternalLink,
  Eye,
  EyeOff,
  MapPin,
  Medal,
  Share2,
  Swords,
  Trophy,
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
import { EmptyState, SpoilerText } from '@/ui';

type TournamentFilter =
  | 'tous'
  | 'podiums'
  | 'fide'
  | 'super'
  | 'europe'
  | 'france';

const TOURNAMENT_FILTERS: readonly { id: TournamentFilter; label: string }[] = [
  { id: 'tous', label: 'Tous' },
  { id: 'podiums', label: 'Podiums' },
  { id: 'fide', label: 'FIDE' },
  { id: 'super', label: 'Super' },
  { id: 'europe', label: 'Europe' },
  { id: 'france', label: 'France' },
] as const;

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
      <SafeAreaView className="flex-1 bg-[#0B1120]">
        <View className="flex-row items-center justify-between px-4 py-3 border-b border-slate-800/80">
          <Pressable
            onPress={handleBack}
            className="w-9 h-9 rounded-full bg-slate-900 border border-slate-800 items-center justify-center"
          >
            <ArrowLeft size={18} color="#E2E8F0" />
          </Pressable>
          <Text className="text-sm font-semibold text-slate-300">Joueur</Text>
          <View className="w-9" />
        </View>
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#8B5CF6" />
          <Text className="text-xs text-slate-400 mt-3">
            Chargement de la fiche joueur…
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (isError || !player) {
    return (
      <SafeAreaView className="flex-1 bg-[#0B1120]">
        <View className="flex-row items-center justify-between px-4 py-3 border-b border-slate-800/80">
          <Pressable
            onPress={handleBack}
            className="w-9 h-9 rounded-full bg-slate-900 border border-slate-800 items-center justify-center"
          >
            <ArrowLeft size={18} color="#E2E8F0" />
          </Pressable>
          <Text className="text-sm font-semibold text-slate-300">Joueur</Text>
          <View className="w-9" />
        </View>
        <View className="flex-1 justify-center px-5">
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
    <SafeAreaView className="flex-1 bg-[#0B1120]" edges={['top', 'left', 'right']}>
      {/* Header */}
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-slate-800/80 bg-[#0B1120]">
        <Pressable
          onPress={handleBack}
          style={({ pressed }) => [pressed ? { opacity: 0.7 } : undefined]}
          className="w-9 h-9 rounded-full bg-slate-900 border border-slate-800 items-center justify-center"
          accessibilityLabel="Retour"
        >
          <ArrowLeft size={18} color="#E2E8F0" />
        </Pressable>

        <Text
          className="flex-1 text-center text-base font-bold text-slate-50 px-2"
          numberOfLines={1}
        >
          {displayName}
        </Text>

        <Pressable
          onPress={handleShare}
          style={({ pressed }) => [pressed ? { opacity: 0.7 } : undefined]}
          className="w-9 h-9 rounded-full bg-slate-900 border border-slate-800 items-center justify-center"
          accessibilityLabel="Partager la fiche joueur"
        >
          <Share2 size={16} color="#C4B5FD" />
        </Pressable>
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
                  ? 'Mode anti-spoiler actif : résultats des parties masqués'
                  : 'Résultats révélés pour cette session'}
              </Text>
            </View>
            <Pressable
              onPress={() => setSpoilerRevealed((prev) => !prev)}
              className="px-2.5 py-1 rounded-lg bg-[#8B5CF6]"
            >
              <Text className="text-xs font-semibold text-white">
                {spoilerActive ? 'Révéler' : 'Masquer'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Hero Card */}
        <View className="mx-4 mt-4 p-4 rounded-2xl bg-slate-900/80 border border-slate-800/90">
          <View className="flex-row items-center gap-3.5">
            {showPhoto && photoUrl ? (
              <Image
                source={{ uri: photoUrl }}
                onError={() => setPhotoError(true)}
                className="w-18 h-18 rounded-full border-2 border-[#8B5CF6]/60 bg-slate-800"
                style={{ width: 72, height: 72, borderRadius: 36 }}
                resizeMode="cover"
              />
            ) : (
              <View
                style={{ width: 72, height: 72, borderRadius: 36 }}
                className="bg-violet-500/20 border-2 border-[#8B5CF6]/50 items-center justify-center"
              >
                <Text className="text-xl font-extrabold text-violet-200">
                  {getInitials(displayName)}
                </Text>
              </View>
            )}

            <View className="flex-1 gap-1">
              <View className="flex-row flex-wrap items-center gap-1.5">
                <TitleBadge title={player.titre} />
                {flag ? <Text className="text-base">{flag}</Text> : null}
                {player.francais ? (
                  <View className="px-2 py-0.5 rounded-full bg-blue-500/20 border border-blue-400/40">
                    <Text className="text-[10px] font-bold text-blue-300">
                      FR
                    </Text>
                  </View>
                ) : null}
              </View>

              <Text className="text-lg font-extrabold text-slate-50">
                {displayName}
              </Text>

              <View className="flex-row flex-wrap items-center gap-x-3 gap-y-1">
                {player.pays ? (
                  <Text className="text-xs text-slate-300">{player.pays}</Text>
                ) : null}
                {birthYear ? (
                  <View className="flex-row items-center gap-1">
                    <Calendar size={11} color="#94A3B8" />
                    <Text className="text-xs text-slate-400">
                      Né en {birthYear}
                    </Text>
                  </View>
                ) : null}
                {player.wikidata?.lieu_naissance ? (
                  <View className="flex-row items-center gap-1">
                    <MapPin size={11} color="#94A3B8" />
                    <Text className="text-xs text-slate-400">
                      {player.wikidata.lieu_naissance}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          </View>

          <View className="mt-3.5 pt-3 border-t border-slate-800/80 flex-row items-center justify-between">
            <FollowChessButton
              entityType="player"
              entityId={player.id}
              entityName={displayName}
              ruleValue={player.nom}
            />
            <Text className="text-[11px] font-mono text-slate-500">
              FIDE {player.id}
            </Text>
          </View>
        </View>

        {/* 3 Elo Cards + FIDE rank pills */}
        <View className="mx-4 mt-3 gap-2.5">
          <View className="flex-row gap-2.5">
            {(
              [
                {
                  label: 'Classique',
                  value: classicElo,
                  accent: 'text-violet-300',
                  border: 'border-violet-500/35',
                },
                {
                  label: 'Rapide',
                  value: rapidElo,
                  accent: 'text-sky-300',
                  border: 'border-slate-800',
                },
                {
                  label: 'Blitz',
                  value: blitzElo,
                  accent: 'text-amber-300',
                  border: 'border-slate-800',
                },
              ] as const
            ).map((card) => (
              <View
                key={card.label}
                className={`flex-1 p-3 rounded-2xl bg-slate-900/80 border ${card.border} items-center`}
              >
                <Text className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {card.label}
                </Text>
                <Text
                  className={`text-xl font-extrabold font-mono mt-1 ${
                    card.value != null ? card.accent : 'text-slate-600'
                  }`}
                >
                  {card.value != null ? card.value : '—'}
                </Text>
              </View>
            ))}
          </View>

          {rankPills.length > 0 ? (
            <View className="flex-row flex-wrap gap-2">
              {rankPills.map((pill) => (
                <View
                  key={pill.label}
                  className="flex-row items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/90 border border-slate-800"
                >
                  <Text className="text-[11px] text-slate-400">
                    {pill.label}
                  </Text>
                  <Text
                    style={{ color: pill.accent }}
                    className="text-xs font-mono font-bold"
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
          <View className="mx-4 mt-4">
            <View className="flex-row items-center gap-1.5 mb-2">
              <BarChart3 size={14} color="#A78BFA" />
              <Text className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Carrière
              </Text>
            </View>
            <View className="flex-row flex-wrap gap-2">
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
                  className="min-w-[30%] flex-1 px-3 py-2.5 rounded-xl bg-slate-900/75 border border-slate-800/90 items-center"
                >
                  <Text className="text-base font-extrabold font-mono text-slate-100">
                    {kpi.value}
                  </Text>
                  <Text className="text-[10px] text-slate-400 mt-0.5">
                    {kpi.label}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* Major Tournament Results */}
        {allTournaments.length > 0 ? (
          <View className="mt-5">
            <View className="mx-4 flex-row items-center justify-between mb-2">
              <View className="flex-row items-center gap-1.5">
                <Trophy size={14} color="#FBBF24" />
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Résultats en tournois ({filteredTournaments.length})
                </Text>
              </View>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
              className="mb-3"
            >
              {TOURNAMENT_FILTERS.map((f) => {
                const selected = tournamentFilter === f.id;
                return (
                  <Pressable
                    key={f.id}
                    onPress={() => setTournamentFilter(f.id)}
                    className={`px-3 py-1.5 rounded-full border ${
                      selected
                        ? 'bg-[#8B5CF6]/25 border-[#8B5CF6]'
                        : 'bg-slate-900/80 border-slate-800'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        selected ? 'text-violet-200' : 'text-slate-400'
                      }`}
                    >
                      {f.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View className="mx-4 gap-2">
              {filteredTournaments.length > 0 ? (
                filteredTournaments.map((t, idx) => {
                  const year = extractYear(t);
                  return (
                    <Pressable
                      key={`${t.id}-${idx}`}
                      onPress={() =>
                        router.push(buildTournamentDeepLink(t.id) as Href)
                      }
                      style={({ pressed }) => [
                        pressed ? { opacity: 0.8 } : undefined,
                      ]}
                      className="p-3 rounded-xl bg-slate-900/75 border border-slate-800/90 flex-row items-center gap-3"
                    >
                      <View className="w-10 items-center">
                        <Text
                          className={`font-bold ${
                            t.rang <= 3
                              ? 'text-base text-amber-300'
                              : 'text-xs font-mono text-slate-300'
                          }`}
                        >
                          {formatRankDisplay(t.rang)}
                        </Text>
                        {t.nb_joueurs ? (
                          <Text className="text-[10px] font-mono text-slate-500">
                            /{t.nb_joueurs}
                          </Text>
                        ) : null}
                      </View>

                      <View className="flex-1 gap-1">
                        <Text
                          className="text-sm font-semibold text-slate-100"
                          numberOfLines={1}
                        >
                          {t.nom}
                        </Text>
                        <View className="flex-row flex-wrap items-center gap-2">
                          {year ? (
                            <Text className="text-[11px] font-mono text-slate-400">
                              {year}
                            </Text>
                          ) : null}
                          {t.categorie ? (
                            <ChessCategoryBadge category={t.categorie} compact />
                          ) : null}
                        </View>
                      </View>

                      <View className="items-end">
                        <Text className="text-xs font-mono font-bold text-slate-100">
                          {formatScore(t.score)}/{t.jouees}
                        </Text>
                        {t.perf != null ? (
                          <Text className="text-[11px] font-mono text-violet-300 mt-0.5">
                            Perf {t.perf}
                          </Text>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })
              ) : (
                <View className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 items-center">
                  <Text className="text-xs text-slate-400">
                    Aucun tournoi pour ce filtre.
                  </Text>
                </View>
              )}
            </View>
          </View>
        ) : null}

        {/* Analyzed Games Record (Bilan) */}
        {player.bilan && player.bilan.parties > 0 ? (
          <View className="mx-4 mt-5 p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800/90 gap-3">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-1.5">
                <Swords size={14} color="#A78BFA" />
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Bilan des parties analysées ({player.bilan.parties})
                </Text>
              </View>
              {player.bilan.precision_moy != null ? (
                <View className="px-2 py-0.5 rounded-full bg-violet-500/20 border border-violet-500/35">
                  <Text className="text-[11px] font-mono font-bold text-violet-300">
                    Préc. {player.bilan.precision_moy.toFixed(1)}%
                  </Text>
                </View>
              ) : null}
            </View>

            <View className="flex-row gap-2">
              <View className="flex-1 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 items-center">
                <Text className="text-base font-extrabold font-mono text-emerald-300">
                  {player.bilan.v}
                </Text>
                <Text className="text-[10px] text-emerald-200/80">
                  Victoires
                </Text>
              </View>
              <View className="flex-1 p-2.5 rounded-xl bg-slate-800/70 border border-slate-700 items-center">
                <Text className="text-base font-extrabold font-mono text-slate-200">
                  {player.bilan.n}
                </Text>
                <Text className="text-[10px] text-slate-400">Nulles</Text>
              </View>
              <View className="flex-1 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 items-center">
                <Text className="text-base font-extrabold font-mono text-rose-300">
                  {player.bilan.d}
                </Text>
                <Text className="text-[10px] text-rose-200/80">Défaites</Text>
              </View>
            </View>

            <View className="flex-row gap-2">
              <View className="flex-1 flex-row items-center justify-between px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800">
                <View className="flex-row items-center gap-1.5">
                  <View className="w-2.5 h-2.5 rounded-sm bg-slate-100 border border-slate-400" />
                  <Text className="text-xs text-slate-300">Blancs</Text>
                </View>
                <Text className="text-xs font-mono text-slate-200">
                  <Text className="text-emerald-400">
                    {player.bilan.blancs.v}V
                  </Text>{' '}
                  · {player.bilan.blancs.n}N ·{' '}
                  <Text className="text-rose-400">
                    {player.bilan.blancs.d}D
                  </Text>
                </Text>
              </View>

              <View className="flex-1 flex-row items-center justify-between px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800">
                <View className="flex-row items-center gap-1.5">
                  <View className="w-2.5 h-2.5 rounded-sm bg-slate-800 border border-slate-500" />
                  <Text className="text-xs text-slate-300">Noirs</Text>
                </View>
                <Text className="text-xs font-mono text-slate-200">
                  <Text className="text-emerald-400">
                    {player.bilan.noirs.v}V
                  </Text>{' '}
                  · {player.bilan.noirs.n}N ·{' '}
                  <Text className="text-rose-400">{player.bilan.noirs.d}D</Text>
                </Text>
              </View>
            </View>
          </View>
        ) : null}

        {/* Recent Games (up to 20) */}
        {recentGames.length > 0 ? (
          <View className="mx-4 mt-5">
            <Text className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2.5">
              Parties récentes ({recentGames.length})
            </Text>
            <View className="gap-2">
              {recentGames.map((g, idx) => {
                const oppFlag = flagCodeToEmoji(g.adversaire_drapeau);
                const oppName = formatDisplayName(g.adversaire);
                const borderColor = spoilerActive
                  ? '#475569'
                  : getIssueBorderColor(g.issue);
                const issueMeta = getIssueLabel(g.issue);

                return (
                  <Pressable
                    key={`${g.partie_id}-${idx}`}
                    onPress={() =>
                      router.push(
                        buildGameDeepLink(g.partie_id, {
                          tournamentId: g.tournoi_id,
                          roundId: g.ronde_id,
                        }) as Href,
                      )
                    }
                    style={({ pressed }) => [
                      {
                        borderLeftWidth: 3,
                        borderLeftColor: borderColor,
                      },
                      pressed ? { opacity: 0.8 } : undefined,
                    ]}
                    className="p-3 rounded-xl bg-slate-900/75 border border-slate-800/90 gap-1.5"
                  >
                    <View className="flex-row items-center justify-between gap-2">
                      <View className="flex-row items-center gap-1.5 flex-1">
                        <View
                          className={`w-2.5 h-2.5 rounded-sm border ${
                            g.couleur === 'blancs'
                              ? 'bg-slate-100 border-slate-400'
                              : 'bg-slate-800 border-slate-500'
                          }`}
                        />
                        <Text className="text-xs text-slate-400">vs</Text>
                        {oppFlag ? (
                          <Text className="text-xs">{oppFlag}</Text>
                        ) : null}
                        <Text
                          className="text-sm font-semibold text-slate-100 flex-1"
                          numberOfLines={1}
                        >
                          {oppName}
                        </Text>
                        {g.adversaire_elo != null ? (
                          <Text className="text-xs font-mono text-slate-400">
                            {g.adversaire_elo}
                          </Text>
                        ) : null}
                      </View>

                      {spoilerActive ? (
                        <SpoilerText
                          text={formatGameResult(g.resultat)}
                          hidden
                          placeholder="Masqué"
                          className="text-xs font-mono font-bold"
                        />
                      ) : (
                        <View className="items-end">
                          <Text className="text-xs font-mono font-bold text-slate-100">
                            {formatGameResult(g.resultat)}
                          </Text>
                          <Text
                            style={{ color: issueMeta.color }}
                            className="text-[10px] font-semibold"
                          >
                            {issueMeta.text}
                          </Text>
                        </View>
                      )}
                    </View>

                    <View className="flex-row items-center justify-between gap-2">
                      <Text
                        className="text-[11px] text-slate-400 flex-1"
                        numberOfLines={1}
                      >
                        {g.tournoi} · {g.ronde}
                      </Text>
                      <View className="flex-row items-center gap-2">
                        {g.eco ? (
                          <Text className="text-[10px] font-mono text-slate-400">
                            {g.eco}
                          </Text>
                        ) : null}
                        {g.precision != null && !spoilerActive ? (
                          <Text className="text-[10px] font-mono text-violet-300">
                            {g.precision.toFixed(0)}%
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Wikidata Palmares */}
        {Array.isArray(player.palmares) && player.palmares.length > 0 ? (
          <View className="mx-4 mt-5 p-4 rounded-2xl bg-slate-900/80 border border-slate-800/90 gap-2.5">
            <View className="flex-row items-center gap-1.5">
              <Medal size={15} color="#FBBF24" />
              <Text className="text-xs font-bold uppercase tracking-wider text-slate-200">
                Palmarès
              </Text>
            </View>
            <View className="gap-2">
              {player.palmares.map((item, idx) => (
                <View
                  key={`${item.titre}-${item.annee ?? idx}`}
                  className="flex-row items-center justify-between gap-2 py-1 border-b border-slate-800/60"
                >
                  <View className="flex-row items-center gap-2 flex-1">
                    <Award size={13} color="#C4B5FD" />
                    <Text className="text-xs text-slate-200 flex-1">
                      {item.titre}
                    </Text>
                  </View>
                  {item.annee != null ? (
                    <Text className="text-xs font-mono font-semibold text-violet-300">
                      {item.annee}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* Wikipedia FR Extract */}
        {player.wikipedia?.extrait ? (
          <View className="mx-4 mt-5 p-4 rounded-2xl bg-slate-900/80 border border-slate-800/90 gap-2.5">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-1.5">
                <BookOpen size={14} color="#A78BFA" />
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Biographie (Wikipédia FR)
                </Text>
              </View>
              <Text className="text-[10px] text-slate-500">CC BY-SA 4.0</Text>
            </View>

            <Text className="text-xs leading-5 text-slate-300">
              {player.wikipedia.extrait}
            </Text>

            {player.wikipedia.url ? (
              <Pressable
                onPress={handleOpenWikipedia}
                style={({ pressed }) => [pressed ? { opacity: 0.8 } : undefined]}
                className="self-start flex-row items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 mt-1"
              >
                <ExternalLink size={12} color="#C4B5FD" />
                <Text className="text-xs font-semibold text-violet-300">
                  Lire l’article sur Wikipédia
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
