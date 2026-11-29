import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Share,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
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
  TABULAR_NUMS,
} from '@/ui';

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

function getFormPillColors(result: string): { bg: string; text: string; border: string } {
  const r = result.toUpperCase();
  if (r === 'V' || r === 'W') {
    return { bg: COLORS.winSoft, text: COLORS.winText, border: 'rgba(16, 185, 129, 0.4)' };
  }
  if (r === 'N') {
    return { bg: COLORS.warnSoft, text: COLORS.warnText, border: 'rgba(245, 158, 11, 0.4)' };
  }
  if (r === 'D' || r === 'L') {
    return { bg: COLORS.lossSoft, text: COLORS.lossText, border: 'rgba(239, 68, 68, 0.4)' };
  }
  return { bg: COLORS.surfaceElevated, text: COLORS.textSecondary, border: COLORS.border };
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
  const isFrance = fifaCode === 'FRA';
  const accentColor = isFrance ? COLORS.french : selection?.couleurs?.principale || COLORS.primary;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScreenHeader
        title={selection?.nom || `Sélection ${fifaCode}`}
        subtitle={selection?.code ? `Code FIFA · ${selection.code}` : undefined}
        onBack={handleBack}
        accentColor={accentColor}
        bordered
        rightSlot={
          <TouchableOpacity
            onPress={() => void handleShare()}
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
            accessibilityRole="button"
            accessibilityLabel="Partager la sélection"
          >
            <Share2 size={16} color={COLORS.text} />
          </TouchableOpacity>
        }
      />

      {selectionQuery.isLoading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={{ fontSize: 13, color: COLORS.textMuted, marginTop: 12 }}>
            Chargement de la sélection...
          </Text>
        </View>
      ) : !selection ? (
        <View style={{ flex: 1, justifyContent: 'center', padding: 20 }}>
          <EmptyState
            title="Sélection introuvable"
            description={`Aucune fiche internationale disponible pour le code ${fifaCode || '?'}.`}
            actionLabel="Réessayer"
            onAction={() => void selectionQuery.refetch()}
          />
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
        >
          <View style={{ paddingHorizontal: 14, paddingTop: 14, gap: 10 }}>
            {/* Hero Card */}
            <Card
              noPadding
              highlightFrench={isFrance}
              style={{ borderRadius: RADIUS.card, overflow: 'hidden' }}
            >
              <View style={{ height: 4, width: '100%', backgroundColor: accentColor }} />
              <View style={{ padding: 14 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
                  <View
                    style={{
                      width: 58,
                      height: 58,
                      borderRadius: RADIUS.card,
                      backgroundColor: COLORS.surfaceInset,
                      borderWidth: 1,
                      borderColor: COLORS.border,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ fontSize: 34 }}>{flagEmoji || '🏳️'}</Text>
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                      <Text
                        style={{
                          fontSize: 18,
                          fontWeight: '800',
                          color: COLORS.text,
                          flexShrink: 1,
                        }}
                        numberOfLines={2}
                      >
                        {selection.nom}
                      </Text>
                      <Badge label={selection.code} color={COLORS.primary} />
                    </View>
                    {selection.competitions?.length > 0 && (
                      <Text
                        style={{ fontSize: 11.5, color: COLORS.textMuted, marginTop: 4 }}
                        numberOfLines={1}
                      >
                        {selection.competitions.map((c) => c.toUpperCase()).join(' · ')}
                      </Text>
                    )}
                  </View>
                </View>

                {/* Follow & Alert buttons */}
                <View style={{ marginBottom: selection.bilan ? 12 : 0 }}>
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
                  <View
                    style={{
                      backgroundColor: COLORS.surfaceInset,
                      borderWidth: 1,
                      borderColor: COLORS.border,
                      borderRadius: RADIUS.md,
                      padding: 11,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 10.5,
                        textTransform: 'uppercase',
                        letterSpacing: 0.6,
                        color: COLORS.textMuted,
                        fontWeight: '700',
                        marginBottom: 8,
                      }}
                    >
                      Bilan global
                    </Text>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <View style={{ alignItems: 'center', flex: 1 }}>
                        <Text
                          style={[
                            TABULAR_NUMS,
                            { fontSize: 15.5, fontWeight: '800', color: COLORS.text },
                          ]}
                        >
                          {selection.bilan.matchs}
                        </Text>
                        <Text style={{ fontSize: 10, color: COLORS.textMuted }}>Matchs</Text>
                      </View>
                      <View style={{ alignItems: 'center', flex: 1 }}>
                        <Text
                          style={[
                            TABULAR_NUMS,
                            { fontSize: 15.5, fontWeight: '800', color: COLORS.winText },
                          ]}
                        >
                          {selection.bilan.vnd.v}
                        </Text>
                        <Text style={{ fontSize: 10, color: COLORS.textMuted }}>Victoires</Text>
                      </View>
                      <View style={{ alignItems: 'center', flex: 1 }}>
                        <Text
                          style={[
                            TABULAR_NUMS,
                            { fontSize: 15.5, fontWeight: '800', color: COLORS.warnText },
                          ]}
                        >
                          {selection.bilan.vnd.n}
                        </Text>
                        <Text style={{ fontSize: 10, color: COLORS.textMuted }}>Nuls</Text>
                      </View>
                      <View style={{ alignItems: 'center', flex: 1 }}>
                        <Text
                          style={[
                            TABULAR_NUMS,
                            { fontSize: 15.5, fontWeight: '800', color: COLORS.lossText },
                          ]}
                        >
                          {selection.bilan.vnd.d}
                        </Text>
                        <Text style={{ fontSize: 10, color: COLORS.textMuted }}>Défaites</Text>
                      </View>
                      {selection.bilan.buts && (
                        <View style={{ alignItems: 'center', flex: 1 }}>
                          <Text
                            style={[
                              TABULAR_NUMS,
                              { fontSize: 15.5, fontWeight: '800', color: COLORS.text },
                            ]}
                          >
                            {selection.bilan.buts.pour}:{selection.bilan.buts.contre}
                          </Text>
                          <Text style={{ fontSize: 10, color: COLORS.textMuted }}>Buts</Text>
                        </View>
                      )}
                    </View>
                  </View>
                )}
              </View>
            </Card>

            {/* Form strip */}
            {Array.isArray(selection.forme) && selection.forme.length > 0 && (
              <Card
                compact
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: '700',
                    textTransform: 'uppercase',
                    letterSpacing: 0.6,
                    color: COLORS.textMuted,
                  }}
                >
                  Forme récente
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  {selection.forme.slice(-5).map((res, idx) => {
                    const colors = getFormPillColors(res);
                    return (
                      <View
                        key={`${res}-${idx}`}
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 7,
                          borderWidth: 1,
                          backgroundColor: colors.bg,
                          borderColor: colors.border,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: colors.text }}>
                          {res}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </Card>
            )}
          </View>

          {/* Underline TabsBar */}
          <View style={{ marginTop: 12 }}>
            <TabsBar<SelectionTab>
              tabs={[
                { key: 'matchs', label: 'Matchs', badge: sortedMatches.length },
                { key: 'effectif', label: 'Effectif', badge: selection.effectif?.length ?? 0 },
                { key: 'infos', label: 'Infos & Stats' },
              ]}
              activeKey={activeTab}
              onChange={setActiveTab}
              accentColor={accentColor}
            />
          </View>

          <View style={{ padding: 14 }}>
            {/* TAB 1: Matchs */}
            {activeTab === 'matchs' && (
              <View style={{ gap: 8 }}>
                {globalSpoilerHidden && (
                  <TouchableOpacity
                    onPress={() => setSpoilerRevealed(!spoilerRevealed)}
                    activeOpacity={0.78}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: COLORS.surface,
                      borderWidth: 1,
                      borderColor: 'rgba(245, 158, 11, 0.35)',
                      borderRadius: RADIUS.tile,
                      paddingVertical: 8,
                      paddingHorizontal: 12,
                      marginBottom: 4,
                    }}
                  >
                    {hideSpoiler ? (
                      <>
                        <Eye size={14} color={COLORS.warn} />
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '700',
                            color: COLORS.warnText,
                            marginLeft: 6,
                          }}
                        >
                          Scores masqués — Appuyer pour révéler
                        </Text>
                      </>
                    ) : (
                      <>
                        <EyeOff size={14} color={COLORS.textMuted} />
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '600',
                            color: COLORS.textSecondary,
                            marginLeft: 6,
                          }}
                        >
                          Masquer les scores
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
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
                    const resColors = m.resultat ? getFormPillColors(m.resultat) : null;
                    const oppFlag = flagCodeToEmoji(m.adversaire.drapeau || m.adversaire.pays);

                    return (
                      <Card
                        key={`${m.match_id || m.date}-${idx}`}
                        compact
                        onPress={isPlayed ? () => handleOpenMatch(m) : undefined}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          paddingVertical: 10,
                          paddingHorizontal: 12,
                        }}
                      >
                        <View style={{ flex: 1, paddingRight: 8 }}>
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 6,
                              marginBottom: 5,
                            }}
                          >
                            <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.primary }}>
                              {m.comp.toUpperCase()}
                            </Text>
                            <Text style={[TABULAR_NUMS, { fontSize: 11, color: COLORS.textMuted }]}>
                              {formatDateShort(m.date)}
                            </Text>
                            {m.tour ? (
                              <Text
                                style={{ fontSize: 11, color: COLORS.textMuted, flexShrink: 1 }}
                                numberOfLines={1}
                              >
                                · {m.tour}
                              </Text>
                            ) : null}
                          </View>

                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            {oppFlag ? (
                              <Text style={{ fontSize: 16 }}>{oppFlag}</Text>
                            ) : (
                              <TeamBadge
                                name={m.adversaire.nom}
                                logo={m.adversaire.logo}
                                size={22}
                              />
                            )}
                            <Text
                              style={{
                                fontSize: 13.5,
                                fontWeight: '700',
                                color: COLORS.text,
                                flex: 1,
                              }}
                              numberOfLines={1}
                            >
                              {m.domicile ? 'vs ' : '@ '}
                              {m.adversaire.nom}
                            </Text>
                          </View>
                        </View>

                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                          {isPlayed ? (
                            <>
                              <ScorePill
                                value={`${m.pour} - ${m.contre}`}
                                spoilerHidden={hideSpoiler}
                                minWidth={48}
                              />
                              {!hideSpoiler && resColors && m.resultat && (
                                <View
                                  style={{
                                    width: 24,
                                    height: 24,
                                    borderRadius: 6,
                                    borderWidth: 1,
                                    backgroundColor: resColors.bg,
                                    borderColor: resColors.border,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  <Text
                                    style={{
                                      fontSize: 11,
                                      fontWeight: '800',
                                      color: resColors.text,
                                    }}
                                  >
                                    {m.resultat}
                                  </Text>
                                </View>
                              )}
                            </>
                          ) : (
                            <Text
                              style={[
                                TABULAR_NUMS,
                                { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
                              ]}
                            >
                              {m.heure_utc || 'À venir'}
                            </Text>
                          )}
                          {isPlayed && <ChevronRight size={15} color={COLORS.placeholder} />}
                        </View>
                      </Card>
                    );
                  })
                )}
              </View>
            )}

            {/* TAB 2: Effectif */}
            {activeTab === 'effectif' && (
              <View style={{ gap: 12 }}>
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
                      <Card key={bucket}>
                        <SectionHeader
                          title={`${bucket}s (${players.length})`}
                          accentColor={accentColor}
                        />
                        {players.map((p, idx) => (
                          <TouchableOpacity
                            key={`${p.id}-${idx}`}
                            onPress={() => handleOpenPlayer(p)}
                            activeOpacity={0.78}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              paddingVertical: 9,
                              borderBottomWidth: idx < players.length - 1 ? 1 : 0,
                              borderBottomColor: COLORS.borderSubtle,
                            }}
                          >
                            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, paddingRight: 8 }}>
                              <View
                                style={{
                                  width: 28,
                                  height: 28,
                                  borderRadius: RADIUS.sm,
                                  backgroundColor: COLORS.surfaceElevated,
                                  borderWidth: 1,
                                  borderColor: COLORS.border,
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  marginRight: 10,
                                }}
                              >
                                <Text
                                  style={[
                                    TABULAR_NUMS,
                                    { fontSize: 12, fontWeight: '700', color: COLORS.text },
                                  ]}
                                >
                                  {p.numero || '—'}
                                </Text>
                              </View>
                              <View style={{ flex: 1 }}>
                                <Text
                                  style={{ fontSize: 13.5, fontWeight: '700', color: COLORS.text }}
                                  numberOfLines={1}
                                >
                                  {p.nom}
                                </Text>
                                <Text
                                  style={[
                                    TABULAR_NUMS,
                                    { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
                                  ]}
                                >
                                  {p.poste_fr || p.poste}
                                  {p.age ? ` · ${p.age} ans` : ''}
                                </Text>
                              </View>
                            </View>
                            <ChevronRight size={15} color={COLORS.placeholder} />
                          </TouchableOpacity>
                        ))}
                      </Card>
                    );
                  })
                )}
              </View>
            )}

            {/* TAB 3: Infos & Stats */}
            {activeTab === 'infos' && (
              <View style={{ gap: 12 }}>
                {selection.stats && Object.keys(selection.stats).length > 0 && (
                  <View style={{ gap: 10 }}>
                    {Object.entries(selection.stats).map(([key, st]) => {
                      const cumulEntries = Object.entries(st.cumul ?? {}).slice(0, 8);
                      return (
                        <Card key={key}>
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              marginBottom: 10,
                            }}
                          >
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1, paddingRight: 8 }}>
                              <Trophy size={15} color={COLORS.primary} />
                              <Text
                                style={{ fontSize: 14, fontWeight: '700', color: COLORS.text }}
                                numberOfLines={1}
                              >
                                {st.libelle || `${st.comp.toUpperCase()} ${st.edition}`}
                              </Text>
                            </View>
                            <Text
                              style={[
                                TABULAR_NUMS,
                                { fontSize: 11.5, fontWeight: '600', color: COLORS.textMuted },
                              ]}
                            >
                              {st.matchs}M
                              {st.vnd ? ` · ${st.vnd.v}V ${st.vnd.n}N ${st.vnd.d}D` : ''}
                            </Text>
                          </View>

                          {cumulEntries.length > 0 && (
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                              {cumulEntries.map(([k, v]) => (
                                <View
                                  key={k}
                                  style={{
                                    backgroundColor: COLORS.surfaceInset,
                                    borderWidth: 1,
                                    borderColor: COLORS.border,
                                    borderRadius: RADIUS.sm,
                                    paddingHorizontal: 10,
                                    paddingVertical: 6,
                                    minWidth: 90,
                                  }}
                                >
                                  <Text
                                    style={{ fontSize: 10, color: COLORS.textMuted }}
                                    numberOfLines={1}
                                  >
                                    {formatStatKey(k)}
                                  </Text>
                                  <Text
                                    style={[
                                      TABULAR_NUMS,
                                      {
                                        fontSize: 14,
                                        fontWeight: '800',
                                        color: COLORS.text,
                                        marginTop: 1,
                                      },
                                    ]}
                                  >
                                    {Number.isInteger(v) ? v : v.toFixed(2)}
                                  </Text>
                                </View>
                              ))}
                            </View>
                          )}
                        </Card>
                      );
                    })}
                  </View>
                )}

                {selection.wikipedia?.extrait ? (
                  <Card>
                    <SectionHeader
                      title={`À propos (${selection.wikipedia.titre || selection.nom})`}
                      accentColor={accentColor}
                    />
                    <Text style={{ fontSize: 13.5, color: COLORS.textSecondary, lineHeight: 21 }}>
                      {selection.wikipedia.extrait}
                    </Text>
                  </Card>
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
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
