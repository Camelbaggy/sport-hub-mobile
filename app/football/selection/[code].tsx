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
  ChevronRight,
  Eye,
  EyeOff,
  Share2,
  Trophy,
} from 'lucide-react-native';

import {
  buildMatchDeepLink,
  fetchSelectionDetail,
  flagCodeToEmoji,
} from '@/portals/football/api';
import { FollowEntityButton, TeamBadge } from '@/portals/football/components';
import type { ClubSeasonMatch, ClubSquadPlayer } from '@/portals/football/types';
import { usePreferences } from '@/store';
import { EmptyState } from '@/ui';

type SelectionTab = 'matchs' | 'effectif' | 'infos';
type PositionBucket = 'Gardien' | 'Défenseur' | 'Milieu' | 'Attaquant' | 'Autre';

const POSITION_ORDER: readonly PositionBucket[] = [
  'Gardien',
  'Défenseur',
  'Milieu',
  'Attaquant',
  'Autre',
];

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

function getFormPillStyle(result: string): { bg: string; text: string; border: string } {
  const r = result.toUpperCase();
  if (r === 'V' || r === 'W') {
    return { bg: 'bg-emerald-500/20', text: 'text-emerald-300', border: 'border-emerald-500/40' };
  }
  if (r === 'N') {
    return { bg: 'bg-amber-500/20', text: 'text-amber-300', border: 'border-amber-500/40' };
  }
  if (r === 'D' || r === 'L') {
    return { bg: 'bg-rose-500/20', text: 'text-rose-300', border: 'border-rose-500/40' };
  }
  return { bg: 'bg-slate-800', text: 'text-slate-300', border: 'border-slate-700' };
}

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

export default function FootballSelectionScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ code: string }>();
  const fifaCode = paramStr(params.code).toUpperCase();

  const { isSpoilerHidden } = usePreferences();
  const globalSpoilerHidden = isSpoilerHidden('football');
  const [spoilerRevealed, setSpoilerRevealed] = useState(false);
  const hideSpoiler = globalSpoilerHidden && !spoilerRevealed;

  const [activeTab, setActiveTab] = useState<SelectionTab>('matchs');

  const selectionQuery = useQuery({
    queryKey: ['football', 'selection', fifaCode],
    queryFn: () => fetchSelectionDetail(fifaCode),
    enabled: fifaCode.length > 0,
    staleTime: 10 * 60 * 1000,
  });

  const selection = selectionQuery.data;

  const sortedMatches = useMemo(() => {
    const raw = selection?.matchs ?? [];
    if (!Array.isArray(raw)) return [];
    return [...raw].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [selection]);

  const groupedSquad = useMemo(() => {
    const groups: Record<PositionBucket, ClubSquadPlayer[]> = {
      Gardien: [],
      Défenseur: [],
      Milieu: [],
      Attaquant: [],
      Autre: [],
    };
    const list = selection?.effectif ?? [];
    for (const p of list) {
      groups[classifyPosition(p)].push(p);
    }
    return groups;
  }, [selection]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/football');
    }
  };

  const handleShare = async () => {
    if (!fifaCode) return;
    const deepLink = `sporthub://football/selection/${encodeURIComponent(fifaCode)}`;
    const title = selection?.nom || `Sélection ${fifaCode}`;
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
    const isPlayed =
      m.pour !== null && m.pour !== undefined && m.contre !== null && m.contre !== undefined;
    if (!isPlayed || !m.match_id) return;

    const editionYear = m.date ? m.date.slice(0, 4) : undefined;
    const path = buildMatchDeepLink({
      matchId: m.match_id,
      source: 'international',
      date: m.soiree || m.date,
      comp: m.comp,
      edition: editionYear,
    });
    router.push(path as never);
  };

  const handleOpenPlayer = (p: ClubSquadPlayer) => {
    const query: string[] = [];
    if (p.nom) query.push(`name=${encodeURIComponent(p.nom)}`);
    if (p.poste_fr || p.poste) query.push(`pos=${encodeURIComponent(p.poste_fr || p.poste)}`);
    const flagVal = p.drapeau || selection?.drapeau || selection?.code;
    if (flagVal) query.push(`flag=${encodeURIComponent(flagVal)}`);
    if (selection?.nom) query.push(`team=${encodeURIComponent(selection.nom)}`);
    const qs = query.length > 0 ? `?${query.join('&')}` : '';
    router.push(`/football/player/${encodeURIComponent(p.id)}${qs}`);
  };

  const flagEmoji = flagCodeToEmoji(selection?.drapeau || selection?.code || fifaCode);
  const accentColor = selection?.couleurs?.principale || '#10B981';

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
          {selection?.nom || `Sélection ${fifaCode}`}
        </Text>

        <Pressable
          onPress={() => void handleShare()}
          style={({ pressed }) => (pressed ? { opacity: 0.7 } : undefined)}
          className="w-9 h-9 rounded-full bg-slate-900 border border-slate-800 items-center justify-center"
          accessibilityRole="button"
          accessibilityLabel="Partager la sélection"
        >
          <Share2 size={16} color="#F8FAFC" />
        </Pressable>
      </View>

      {selectionQuery.isLoading ? (
        <View className="flex-1 items-center justify-center p-8">
          <ActivityIndicator size="large" color="#10B981" />
          <Text className="text-sm text-slate-400 mt-3">Chargement de la sélection...</Text>
        </View>
      ) : !selection ? (
        <View className="flex-1 justify-center p-5">
          <EmptyState
            title="Sélection introuvable"
            description={`Aucune fiche internationale disponible pour le code ${fifaCode || '?'}.`}
            actionLabel="Réessayer"
            onAction={() => void selectionQuery.refetch()}
          />
        </View>
      ) : (
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Hero Card */}
          <View className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden mb-4">
            <View style={{ backgroundColor: accentColor }} className="h-1.5 w-full" />
            <View className="p-4">
              <View className="flex-row items-center mb-4">
                <View className="w-16 h-16 rounded-2xl bg-slate-950 border border-slate-800 items-center justify-center">
                  <Text className="text-4xl">{flagEmoji || '🏳️'}</Text>
                </View>
                <View className="flex-1 ml-3.5">
                  <View className="flex-row items-center gap-2">
                    <Text className="text-xl font-extrabold text-white flex-shrink" numberOfLines={2}>
                      {selection.nom}
                    </Text>
                    <View className="bg-slate-800 border border-slate-700 px-2 py-0.5 rounded-md">
                      <Text className="text-xs font-bold text-emerald-400">{selection.code}</Text>
                    </View>
                  </View>
                  {selection.competitions?.length > 0 && (
                    <Text className="text-xs text-slate-400 mt-1" numberOfLines={1}>
                      {selection.competitions.map((c) => c.toUpperCase()).join(' · ')}
                    </Text>
                  )}
                </View>
              </View>

              {/* Follow & Alert buttons */}
              <View className="mb-4">
                <FollowEntityButton
                  entityType="selection"
                  entityId={selection.code}
                  entityName={selection.nom}
                  ruleField="equipe"
                  ruleValue={selection.nom}
                  metadata={{ flag: selection.drapeau || selection.code }}
                />
              </View>

              {/* Global record (Bilan) */}
              {selection.bilan && (
                <View className="bg-slate-950/75 border border-slate-800/80 rounded-xl p-3">
                  <Text className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-2">
                    Bilan global
                  </Text>
                  <View className="flex-row items-center justify-between">
                    <View className="items-center flex-1">
                      <Text className="text-base font-extrabold text-white">
                        {selection.bilan.matchs}
                      </Text>
                      <Text className="text-[10px] text-slate-400">Matchs</Text>
                    </View>
                    <View className="items-center flex-1">
                      <Text className="text-base font-extrabold text-emerald-400">
                        {selection.bilan.vnd.v}
                      </Text>
                      <Text className="text-[10px] text-slate-400">Victoires</Text>
                    </View>
                    <View className="items-center flex-1">
                      <Text className="text-base font-extrabold text-amber-300">
                        {selection.bilan.vnd.n}
                      </Text>
                      <Text className="text-[10px] text-slate-400">Nuls</Text>
                    </View>
                    <View className="items-center flex-1">
                      <Text className="text-base font-extrabold text-rose-400">
                        {selection.bilan.vnd.d}
                      </Text>
                      <Text className="text-[10px] text-slate-400">Défaites</Text>
                    </View>
                    {selection.bilan.buts && (
                      <View className="items-center flex-1">
                        <Text className="text-base font-extrabold text-slate-100">
                          {selection.bilan.buts.pour}:{selection.bilan.buts.contre}
                        </Text>
                        <Text className="text-[10px] text-slate-400">Buts</Text>
                      </View>
                    )}
                  </View>
                </View>
              )}
            </View>
          </View>

          {/* Form strip */}
          {Array.isArray(selection.forme) && selection.forme.length > 0 && (
            <View className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 mb-4 flex-row items-center justify-between">
              <Text className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Forme récente
              </Text>
              <View className="flex-row items-center gap-1.5">
                {selection.forme.slice(-5).map((res, idx) => {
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

          {/* 3 Internal Tabs */}
          <View className="flex-row bg-slate-900 border border-slate-800 rounded-xl p-1 mb-4">
            {(
              [
                { key: 'matchs', label: `Matchs (${sortedMatches.length})` },
                { key: 'effectif', label: `Effectif (${selection.effectif?.length ?? 0})` },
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
                  description="Aucun match international répertorié pour cette sélection."
                />
              ) : (
                sortedMatches.map((m, idx) => {
                  const isPlayed =
                    m.pour !== null &&
                    m.pour !== undefined &&
                    m.contre !== null &&
                    m.contre !== undefined;
                  const resStyle = m.resultat ? getFormPillStyle(m.resultat) : null;
                  const oppFlag = flagCodeToEmoji(m.adversaire.drapeau || m.adversaire.pays);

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
                            {m.comp.toUpperCase()}
                          </Text>
                          <Text className="text-[11px] text-slate-500">
                            {formatDateShort(m.date)}
                          </Text>
                          {m.tour ? (
                            <Text className="text-[11px] text-slate-400" numberOfLines={1}>
                              · {m.tour}
                            </Text>
                          ) : null}
                        </View>

                        <View className="flex-row items-center gap-2">
                          {oppFlag ? (
                            <Text className="text-base">{oppFlag}</Text>
                          ) : (
                            <TeamBadge name={m.adversaire.nom} logo={m.adversaire.logo} size={22} />
                          )}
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
              {!selection.effectif || selection.effectif.length === 0 ? (
                <EmptyState
                  title="Effectif indisponible"
                  description="La liste des joueurs de cette sélection n'est pas renseignée."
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
                                {p.poste_fr || p.poste}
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
              {selection.stats && Object.keys(selection.stats).length > 0 && (
                <View className="gap-3">
                  {Object.entries(selection.stats).map(([key, st]) => {
                    const cumulEntries = Object.entries(st.cumul ?? {}).slice(0, 8);
                    return (
                      <View
                        key={key}
                        className="bg-slate-900 border border-slate-800 rounded-2xl p-4"
                      >
                        <View className="flex-row items-center justify-between mb-3">
                          <View className="flex-row items-center gap-2 flex-1 pr-2">
                            <Trophy size={15} color="#10B981" />
                            <Text className="text-sm font-bold text-slate-100" numberOfLines={1}>
                              {st.libelle || `${st.comp.toUpperCase()} ${st.edition}`}
                            </Text>
                          </View>
                          <Text className="text-xs font-semibold text-slate-400">
                            {st.matchs}M
                            {st.vnd ? ` · ${st.vnd.v}V ${st.vnd.n}N ${st.vnd.d}D` : ''}
                          </Text>
                        </View>

                        {cumulEntries.length > 0 && (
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
                        )}
                      </View>
                    );
                  })}
                </View>
              )}

              {selection.wikipedia?.extrait ? (
                <View className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                  <Text className="text-sm font-bold text-slate-100 mb-2">
                    À propos ({selection.wikipedia.titre || selection.nom})
                  </Text>
                  <Text className="text-sm text-slate-300 leading-6">
                    {selection.wikipedia.extrait}
                  </Text>
                </View>
              ) : null}

              {(!selection.stats || Object.keys(selection.stats).length === 0) &&
                !selection.wikipedia?.extrait && (
                  <EmptyState
                    title="Informations indisponibles"
                    description="Aucune statistique ou présentation complémentaire pour cette sélection."
                  />
                )}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
