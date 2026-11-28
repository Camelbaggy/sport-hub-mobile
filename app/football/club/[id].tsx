import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Share,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Calendar,
  ChevronRight,
  Eye,
  EyeOff,
  Landmark,
  MapPin,
  Share2,
  Trophy,
  Users,
} from 'lucide-react-native';

import {
  buildMatchDeepLink,
  fetchClubUnified,
  flagCodeToEmoji,
  getLeagueMeta,
} from '@/portals/football/api';
import { FollowEntityButton, TeamBadge } from '@/portals/football/components';
import type {
  ClubSeasonMatch,
  ClubSquadPlayer,
  FootballSourceKind,
} from '@/portals/football/types';
import { usePreferences } from '@/store';
import { EmptyState } from '@/ui';

type ClubTab = 'matchs' | 'effectif' | 'infos';

const EUROPE_COMPS = new Set(['ucl', 'uel', 'uecl']);

function paramStr(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0]?.trim() ?? '';
  return val?.trim() ?? '';
}

function formatDateShort(isoDate?: string): string {
  if (!isoDate) return '';
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0].slice(2)}`;
}

function formatCapacity(cap?: number): string | null {
  if (!cap || cap <= 0) return null;
  return `${cap.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} places`;
}

function getFormPillStyle(result: string): { bg: string; text: string; border: string } {
  const r = result.toUpperCase();
  if (r === 'V' || r === 'W') {
    return { bg: 'bg-emerald-500/20', text: 'text-emerald-300', border: 'border-emerald-500/40' };
  }
  if (r === 'N' || r === 'D_DRAW') {
    return { bg: 'bg-amber-500/20', text: 'text-amber-300', border: 'border-amber-500/40' };
  }
  if (r === 'D' || r === 'L') {
    return { bg: 'bg-rose-500/20', text: 'text-rose-300', border: 'border-rose-500/40' };
  }
  return { bg: 'bg-slate-800', text: 'text-slate-300', border: 'border-slate-700' };
}

type PositionBucket = 'Gardien' | 'Défenseur' | 'Milieu' | 'Attaquant' | 'Autre';
const POSITION_ORDER: readonly PositionBucket[] = [
  'Gardien',
  'Défenseur',
  'Milieu',
  'Attaquant',
  'Autre',
];

function classifyPosition(player: ClubSquadPlayer): PositionBucket {
  const raw = `${player.poste_fr ?? ''} ${player.poste ?? ''}`.toLowerCase();
  if (raw.includes('gardien') || raw.includes('gk') || raw.includes('goalkeeper') || raw === 'g') {
    return 'Gardien';
  }
  if (raw.includes('déf') || raw.includes('def') || raw.includes('back') || raw.includes('cb') || raw === 'd') {
    return 'Défenseur';
  }
  if (raw.includes('mil') || raw.includes('mid') || raw.includes('cm') || raw.includes('dm') || raw.includes('am') || raw === 'm') {
    return 'Milieu';
  }
  if (raw.includes('att') || raw.includes('forw') || raw.includes('strik') || raw.includes('wing') || raw.includes('fw') || raw === 'a' || raw === 'f') {
    return 'Attaquant';
  }
  return 'Autre';
}

function formatStatKey(key: string): string {
  const map: Record<string, string> = {
    buts: 'Buts',
    buts_pour: 'Buts pour',
    buts_contre: 'Buts contre',
    xg: 'xG',
    xga: 'xGA',
    possession: 'Possession',
    tirs: 'Tirs',
    tirs_cadres: 'Tirs cadrés',
    passes: 'Passes',
    corners: 'Corners',
    fautes: 'Fautes',
    cartons_jaunes: 'Cartons J.',
    cartons_rouges: 'Cartons R.',
    clean_sheets: 'Clean sheets',
  };
  return map[key.toLowerCase()] ?? key.replace(/_/g, ' ');
}

export default function FootballClubScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const clubId = paramStr(params.id);

  const { isSpoilerHidden } = usePreferences();
  const globalSpoilerHidden = isSpoilerHidden('football');
  const [spoilerRevealed, setSpoilerRevealed] = useState(false);
  const hideSpoiler = globalSpoilerHidden && !spoilerRevealed;

  const [activeTab, setActiveTab] = useState<ClubTab>('matchs');

  const clubQuery = useQuery({
    queryKey: ['football', 'club', clubId],
    queryFn: () => fetchClubUnified(clubId),
    enabled: clubId.length > 0,
    staleTime: 10 * 60 * 1000,
  });

  const club = clubQuery.data;

  const formList = useMemo(() => {
    const raw = club?.saison?.forme ?? club?.forme ?? [];
    return Array.isArray(raw) ? raw : [];
  }, [club]);

  const sortedMatches = useMemo(() => {
    const raw = club?.saison?.matchs ?? club?.matchs ?? [];
    if (!Array.isArray(raw)) return [];
    return [...raw].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [club]);

  const groupedSquad = useMemo(() => {
    const groups: Record<PositionBucket, ClubSquadPlayer[]> = {
      Gardien: [],
      Défenseur: [],
      Milieu: [],
      Attaquant: [],
      Autre: [],
    };
    const list = club?.effectif ?? [];
    for (const p of list) {
      groups[classifyPosition(p)].push(p);
    }
    return groups;
  }, [club]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/football');
    }
  };

  const handleShare = async () => {
    if (!clubId) return;
    const deepLink = `sporthub://football/club/${encodeURIComponent(clubId)}`;
    const title = club?.nom_officiel || club?.nom || 'Fiche Club';
    try {
      await Share.share({
        title,
        message: `${title}\n${deepLink}`,
        url: deepLink,
      });
    } catch {
      // Dismissed
    }
  };

  const handleOpenMatch = (m: ClubSeasonMatch) => {
    const isPlayed = m.pour !== null && m.pour !== undefined && m.contre !== null && m.contre !== undefined;
    if (!isPlayed || !m.match_id) return;

    const compLower = (m.comp || '').toLowerCase();
    const isEurope = EUROPE_COMPS.has(compLower);
    const leagueMeta = getLeagueMeta(compLower);
    const source: FootballSourceKind = isEurope
      ? 'europe'
      : leagueMeta && leagueMeta.tier !== 'europe'
        ? 'league'
        : 'europe';

    const path = buildMatchDeepLink({
      matchId: m.match_id,
      source,
      date: m.soiree || m.date,
      comp: m.comp,
      league: source === 'league' ? compLower : undefined,
    });
    router.push(path as never);
  };

  const handleOpenPlayer = (p: ClubSquadPlayer) => {
    const query: string[] = [];
    if (p.nom) query.push(`name=${encodeURIComponent(p.nom)}`);
    if (p.poste_fr || p.poste) query.push(`pos=${encodeURIComponent(p.poste_fr || p.poste)}`);
    if (p.drapeau || p.pays) query.push(`flag=${encodeURIComponent(p.drapeau || p.pays || '')}`);
    if (club?.nom) query.push(`team=${encodeURIComponent(club.nom)}`);
    const qs = query.length > 0 ? `?${query.join('&')}` : '';
    router.push(`/football/player/${encodeURIComponent(p.id)}${qs}`);
  };

  const primaryColor = club?.couleurs?.principale || '#10B981';
  const flagEmoji = flagCodeToEmoji(club?.drapeau || club?.code_pays);
  const logoUri = club?.logos?.['240'] || club?.logos?.['70'] || club?.logos?.['700'];

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-950">
      {/* Top Bar */}
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-slate-800/80 bg-slate-950">
        <Pressable
          onPress={handleBack}
          style={({ pressed }) => (pressed ? { opacity: 0.7 } : undefined)}
          className="w-9 h-9 rounded-full bg-slate-900 border border-slate-800 items-center justify-center"
          accessibilityRole="button"
          accessibilityLabel="Retour"
        >
          <ArrowLeft size={18} color="#F8FAFC" />
        </Pressable>

        <Text className="flex-1 mx-3 text-center text-sm font-bold text-slate-100" numberOfLines={1}>
          {club?.nom || 'Fiche Club'}
        </Text>

        <Pressable
          onPress={() => void handleShare()}
          style={({ pressed }) => (pressed ? { opacity: 0.7 } : undefined)}
          className="w-9 h-9 rounded-full bg-slate-900 border border-slate-800 items-center justify-center"
          accessibilityRole="button"
          accessibilityLabel="Partager le club"
        >
          <Share2 size={16} color="#F8FAFC" />
        </Pressable>
      </View>

      {clubQuery.isLoading ? (
        <View className="flex-1 items-center justify-center p-8">
          <ActivityIndicator size="large" color="#10B981" />
          <Text className="text-sm text-slate-400 mt-3">Chargement de la fiche club...</Text>
        </View>
      ) : !club ? (
        <View className="flex-1 justify-center p-5">
          <EmptyState
            title="Club introuvable"
            description="Les données de ce club ne sont pas disponibles actuellement."
            actionLabel="Réessayer"
            onAction={() => void clubQuery.refetch()}
          />
        </View>
      ) : (
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Club Hero Card */}
          <View className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden mb-4">
            <View style={{ backgroundColor: primaryColor }} className="h-1.5 w-full" />
            <View className="p-4">
              <View className="flex-row items-center mb-4">
                <TeamBadge
                  name={club.nom}
                  shortName={club.nom_court}
                  logo={logoUri}
                  color={club.couleurs?.principale}
                  size={64}
                  isFrench={club.francais}
                />
                <View className="flex-1 ml-3.5">
                  <Text className="text-lg font-extrabold text-white" numberOfLines={2}>
                    {club.nom_officiel || club.nom}
                  </Text>
                  <View className="flex-row items-center flex-wrap gap-2 mt-1">
                    <Text className="text-xs text-slate-300">
                      {flagEmoji ? `${flagEmoji} ` : ''}
                      {club.pays}
                    </Text>
                    {club.wikidata?.fondation_annee ? (
                      <View className="flex-row items-center gap-1">
                        <Calendar size={11} color="#94A3B8" />
                        <Text className="text-xs text-slate-400">
                          Fondé en {club.wikidata.fondation_annee}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </View>

              {/* Stadium info */}
              {club.stade?.nom && (
                <View className="bg-slate-950/70 border border-slate-800/80 rounded-xl px-3 py-2.5 mb-3.5 flex-row items-center justify-between">
                  <View className="flex-row items-center flex-1 pr-2">
                    <Landmark size={14} color="#10B981" />
                    <View className="ml-2 flex-1">
                      <Text className="text-xs font-semibold text-slate-200" numberOfLines={1}>
                        {club.stade.nom}
                      </Text>
                      {club.stade.ville ? (
                        <View className="flex-row items-center gap-1 mt-0.5">
                          <MapPin size={10} color="#64748B" />
                          <Text className="text-[11px] text-slate-400">{club.stade.ville}</Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                  {formatCapacity(club.stade.capacite) && (
                    <View className="flex-row items-center gap-1">
                      <Users size={11} color="#94A3B8" />
                      <Text className="text-[11px] text-slate-400">
                        {formatCapacity(club.stade.capacite)}
                      </Text>
                    </View>
                  )}
                </View>
              )}

              {/* Follow & Alert buttons */}
              <FollowEntityButton
                entityType="club"
                entityId={club.id}
                entityName={club.nom}
                ruleField="equipe"
                ruleValue={club.nom_court || club.nom}
                metadata={{ pays: club.pays, logo: logoUri }}
              />
            </View>
          </View>

          {/* Form strip */}
          {formList.length > 0 && (
            <View className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 mb-4 flex-row items-center justify-between">
              <Text className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Forme récente
              </Text>
              <View className="flex-row items-center gap-1.5">
                {formList.slice(-5).map((res, idx) => {
                  const style = getFormPillStyle(res);
                  return (
                    <View
                      key={`${res}-${idx}`}
                      className={`w-7 h-7 rounded-lg border items-center justify-center ${style.bg} ${style.border}`}
                    >
                      <Text className={`text-xs font-extrabold ${style.text}`}>{res}</Text>
                    </View>
                  );
                })}
              </View>
            </View>
          )}

          {/* Rankings cards */}
          {Array.isArray(club.rang) && club.rang.length > 0 && (
            <View className="gap-2.5 mb-4">
              {club.rang.map((r, idx) => {
                const compMeta = getLeagueMeta(r.comp);
                return (
                  <View
                    key={`${r.comp}-${idx}`}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 flex-row items-center justify-between"
                  >
                    <View className="flex-row items-center flex-1 pr-2">
                      <View className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/35 items-center justify-center mr-3">
                        <Text className="text-sm font-extrabold text-emerald-300">#{r.rang}</Text>
                      </View>
                      <View className="flex-1">
                        <Text className="text-sm font-bold text-slate-100" numberOfLines={1}>
                          {compMeta?.name || r.comp.toUpperCase()}
                        </Text>
                        <Text className="text-xs text-slate-400 mt-0.5">
                          {r.joues}J · {r.v}V {r.n}N {r.d}D · Diff {r.diff >= 0 ? `+${r.diff}` : r.diff}
                        </Text>
                        {r.zone_libelle ? (
                          <Text className="text-[11px] text-emerald-400 mt-0.5" numberOfLines={1}>
                            {r.zone_libelle}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                    <View className="items-end">
                      <Text className="text-lg font-extrabold text-white">{r.points}</Text>
                      <Text className="text-[10px] uppercase text-slate-500 font-semibold">pts</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* 3 Internal Tabs */}
          <View className="flex-row bg-slate-900 border border-slate-800 rounded-xl p-1 mb-4">
            {(
              [
                { key: 'matchs', label: `Matchs (${sortedMatches.length})` },
                { key: 'effectif', label: `Effectif (${club.effectif?.length ?? 0})` },
                { key: 'infos', label: 'Infos & Stats' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setActiveTab(tab.key)}
                  className={`flex-1 py-2 px-1.5 rounded-lg items-center ${
                    active ? 'bg-emerald-500/20 border border-emerald-500/40' : ''
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      active ? 'text-emerald-300' : 'text-slate-400'
                    }`}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* TAB 1: Matchs */}
          {activeTab === 'matchs' && (
            <View className="gap-2.5">
              {globalSpoilerHidden && (
                <Pressable
                  onPress={() => setSpoilerRevealed(!spoilerRevealed)}
                  className="flex-row items-center justify-center bg-slate-900 border border-amber-500/35 rounded-xl py-2 px-3 mb-1"
                >
                  {hideSpoiler ? (
                    <>
                      <Eye size={14} color="#F59E0B" />
                      <Text className="text-xs font-semibold text-amber-300 ml-1.5">
                        Scores masqués — Appuyer pour révéler
                      </Text>
                    </>
                  ) : (
                    <>
                      <EyeOff size={14} color="#94A3B8" />
                      <Text className="text-xs font-semibold text-slate-300 ml-1.5">
                        Masquer les scores
                      </Text>
                    </>
                  )}
                </Pressable>
              )}

              {sortedMatches.length === 0 ? (
                <EmptyState
                  title="Aucun match"
                  description="Aucun match n'est répertorié pour cette saison."
                />
              ) : (
                sortedMatches.map((m, idx) => {
                  const isPlayed =
                    m.pour !== null && m.pour !== undefined && m.contre !== null && m.contre !== undefined;
                  const resStyle = m.resultat ? getFormPillStyle(m.resultat) : null;
                  const compLabel = getLeagueMeta(m.comp)?.shortName || m.comp.toUpperCase();

                  return (
                    <Pressable
                      key={`${m.match_id || m.date}-${idx}`}
                      onPress={() => handleOpenMatch(m)}
                      disabled={!isPlayed}
                      style={({ pressed }) => (pressed && isPlayed ? { opacity: 0.75 } : undefined)}
                      className="bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-3 flex-row items-center justify-between"
                    >
                      <View className="flex-1 pr-2">
                        <View className="flex-row items-center gap-2 mb-1">
                          <Text className="text-[11px] font-bold text-emerald-400">
                            {compLabel}
                          </Text>
                          <Text className="text-[11px] text-slate-500">
                            {formatDateShort(m.date)}
                          </Text>
                          <View className="bg-slate-800 px-1.5 py-0.5 rounded">
                            <Text className="text-[10px] font-semibold text-slate-300">
                              {m.domicile ? 'DOM' : 'EXT'}
                            </Text>
                          </View>
                        </View>

                        <View className="flex-row items-center gap-2">
                          <TeamBadge
                            name={m.adversaire.nom}
                            logo={m.adversaire.logo}
                            size={24}
                          />
                          <Text className="text-sm font-semibold text-slate-100 flex-1" numberOfLines={1}>
                            {m.domicile ? 'vs ' : '@ '}
                            {m.adversaire.nom}
                          </Text>
                        </View>
                      </View>

                      <View className="flex-row items-center gap-2">
                        {isPlayed ? (
                          hideSpoiler ? (
                            <View className="bg-amber-500/15 border border-amber-500/35 px-2.5 py-1 rounded-lg">
                              <Text className="text-xs font-bold text-amber-300">• - •</Text>
                            </View>
                          ) : (
                            <>
                              <Text className="text-sm font-extrabold text-white">
                                {m.pour} - {m.contre}
                              </Text>
                              {resStyle && m.resultat && (
                                <View
                                  className={`w-6 h-6 rounded-md border items-center justify-center ${resStyle.bg} ${resStyle.border}`}
                                >
                                  <Text className={`text-[11px] font-extrabold ${resStyle.text}`}>
                                    {m.resultat}
                                  </Text>
                                </View>
                              )}
                            </>
                          )
                        ) : (
                          <Text className="text-xs font-semibold text-slate-400">
                            {m.heure_utc || 'À venir'}
                          </Text>
                        )}
                        {isPlayed && <ChevronRight size={15} color="#64748B" />}
                      </View>
                    </Pressable>
                  );
                })
              )}
            </View>
          )}

          {/* TAB 2: Effectif */}
          {activeTab === 'effectif' && (
            <View className="gap-4">
              {!club.effectif || club.effectif.length === 0 ? (
                <EmptyState
                  title="Effectif indisponible"
                  description="La liste des joueurs de ce club n'est pas renseignée."
                />
              ) : (
                POSITION_ORDER.map((bucket) => {
                  const players = groupedSquad[bucket];
                  if (players.length === 0) return null;
                  return (
                    <View
                      key={bucket}
                      className="bg-slate-900 border border-slate-800 rounded-2xl px-4 py-3"
                    >
                      <Text className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-2">
                        {bucket}s ({players.length})
                      </Text>
                      {players.map((p, idx) => (
                        <Pressable
                          key={`${p.id}-${idx}`}
                          onPress={() => handleOpenPlayer(p)}
                          style={({ pressed }) => (pressed ? { opacity: 0.75 } : undefined)}
                          className={`flex-row items-center justify-between py-2.5 ${
                            idx < players.length - 1 ? 'border-b border-slate-800/70' : ''
                          }`}
                        >
                          <View className="flex-row items-center flex-1 pr-2">
                            <View className="w-7 h-7 rounded-lg bg-slate-800 border border-slate-700/70 items-center justify-center mr-2.5">
                              <Text className="text-xs font-bold text-slate-200">
                                {p.numero || '—'}
                              </Text>
                            </View>
                            <View className="flex-1">
                              <Text className="text-sm font-semibold text-slate-100" numberOfLines={1}>
                                {p.nom}
                              </Text>
                              <Text className="text-xs text-slate-400 mt-0.5">
                                {flagCodeToEmoji(p.drapeau || p.pays)}{' '}
                                {p.nationalite || p.pays || ''}
                                {p.age ? ` · ${p.age} ans` : ''}
                              </Text>
                            </View>
                          </View>
                          <ChevronRight size={16} color="#64748B" />
                        </Pressable>
                      ))}
                    </View>
                  );
                })
              )}
            </View>
          )}

          {/* TAB 3: Infos & Stats */}
          {activeTab === 'infos' && (
            <View className="gap-4">
              {/* Per-competition stats */}
              {club.stats && Object.keys(club.stats).length > 0 && (
                <View className="gap-3">
                  {Object.entries(club.stats).map(([compKey, statBlock]) => {
                    const compMeta = getLeagueMeta(compKey);
                    const cumulEntries = Object.entries(statBlock.cumul ?? {}).slice(0, 6);
                    const perMatchEntries = Object.entries(statBlock.par_match ?? {}).slice(0, 6);
                    return (
                      <View
                        key={compKey}
                        className="bg-slate-900 border border-slate-800 rounded-2xl p-4"
                      >
                        <View className="flex-row items-center justify-between mb-3">
                          <View className="flex-row items-center gap-2">
                            <Trophy size={15} color="#10B981" />
                            <Text className="text-sm font-bold text-slate-100">
                              {compMeta?.name || compKey.toUpperCase()}
                            </Text>
                          </View>
                          <Text className="text-xs font-semibold text-slate-400">
                            {statBlock.matchs} matchs
                            {statBlock.vnd
                              ? ` · ${statBlock.vnd.v}V ${statBlock.vnd.n}N ${statBlock.vnd.d}D`
                              : ''}
                          </Text>
                        </View>

                        {cumulEntries.length > 0 && (
                          <View className="mb-3">
                            <Text className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-1.5">
                              Cumul
                            </Text>
                            <View className="flex-row flex-wrap gap-2">
                              {cumulEntries.map(([k, v]) => (
                                <View
                                  key={k}
                                  className="bg-slate-950/80 border border-slate-800 rounded-lg px-2.5 py-1.5 min-w-[92px]"
                                >
                                  <Text className="text-[10px] text-slate-400" numberOfLines={1}>
                                    {formatStatKey(k)}
                                  </Text>
                                  <Text className="text-sm font-bold text-slate-100">
                                    {Number.isInteger(v) ? v : v.toFixed(2)}
                                  </Text>
                                </View>
                              ))}
                            </View>
                          </View>
                        )}

                        {perMatchEntries.length > 0 && (
                          <View>
                            <Text className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-1.5">
                              Par match
                            </Text>
                            <View className="flex-row flex-wrap gap-2">
                              {perMatchEntries.map(([k, v]) => (
                                <View
                                  key={k}
                                  className="bg-slate-950/80 border border-slate-800 rounded-lg px-2.5 py-1.5 min-w-[92px]"
                                >
                                  <Text className="text-[10px] text-slate-400" numberOfLines={1}>
                                    {formatStatKey(k)}
                                  </Text>
                                  <Text className="text-sm font-bold text-emerald-300">
                                    {Number.isInteger(v) ? v : v.toFixed(2)}
                                  </Text>
                                </View>
                              ))}
                            </View>
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              )}

              {/* Wikipedia extract */}
              {club.wikipedia?.extrait ? (
                <View className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                  <Text className="text-sm font-bold text-slate-100 mb-2">
                    À propos ({club.wikipedia.titre || club.nom})
                  </Text>
                  <Text className="text-sm text-slate-300 leading-6">
                    {club.wikipedia.extrait}
                  </Text>
                </View>
              ) : null}

              {(!club.stats || Object.keys(club.stats).length === 0) &&
                !club.wikipedia?.extrait && (
                  <EmptyState
                    title="Informations indisponibles"
                    description="Aucune statistique ou présentation complémentaire pour ce club."
                  />
                )}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
