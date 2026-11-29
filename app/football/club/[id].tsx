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
import {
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

function getFormPillColors(result: string): { bg: string; text: string; border: string } {
  const r = result.toUpperCase();
  if (r === 'V' || r === 'W') {
    return { bg: COLORS.winSoft, text: COLORS.winText, border: 'rgba(16, 185, 129, 0.4)' };
  }
  if (r === 'N' || r === 'D_DRAW') {
    return { bg: COLORS.warnSoft, text: COLORS.warnText, border: 'rgba(245, 158, 11, 0.4)' };
  }
  if (r === 'D' || r === 'L') {
    return { bg: COLORS.lossSoft, text: COLORS.lossText, border: 'rgba(239, 68, 68, 0.4)' };
  }
  return { bg: COLORS.surfaceElevated, text: COLORS.textSecondary, border: COLORS.border };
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
    const isPlayed =
      m.pour !== null && m.pour !== undefined && m.contre !== null && m.contre !== undefined;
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

  const primaryColor = club?.couleurs?.principale || COLORS.primary;
  const flagEmoji = flagCodeToEmoji(club?.drapeau || club?.code_pays);
  const logoUri = club?.logos?.['240'] || club?.logos?.['70'] || club?.logos?.['700'];

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScreenHeader
        title={club?.nom || 'Fiche Club'}
        subtitle={club?.pays ? `${flagEmoji ? `${flagEmoji} ` : ''}${club.pays}` : undefined}
        onBack={handleBack}
        accentColor={club?.francais ? COLORS.french : primaryColor}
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
            accessibilityLabel="Partager le club"
          >
            <Share2 size={16} color={COLORS.text} />
          </TouchableOpacity>
        }
      />

      {clubQuery.isLoading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={{ fontSize: 13, color: COLORS.textMuted, marginTop: 12 }}>
            Chargement de la fiche club...
          </Text>
        </View>
      ) : !club ? (
        <View style={{ flex: 1, justifyContent: 'center', padding: 20 }}>
          <EmptyState
            title="Club introuvable"
            description="Les données de ce club ne sont pas disponibles actuellement."
            actionLabel="Réessayer"
            onAction={() => void clubQuery.refetch()}
          />
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
        >
          <View style={{ paddingHorizontal: 14, paddingTop: 14, gap: 10 }}>
            {/* Club Hero Card */}
            <Card
              noPadding
              highlightFrench={club.francais}
              style={{ borderRadius: RADIUS.card, overflow: 'hidden' }}
            >
              <View style={{ height: 4, width: '100%', backgroundColor: primaryColor }} />
              <View style={{ padding: 14 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
                  <TeamBadge
                    name={club.nom}
                    shortName={club.nom_court}
                    logo={logoUri}
                    color={club.couleurs?.principale}
                    size={58}
                    isFrench={club.francais}
                  />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text
                      style={{ fontSize: 17, fontWeight: '800', color: COLORS.text }}
                      numberOfLines={2}
                    >
                      {club.nom_officiel || club.nom}
                    </Text>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 8,
                        marginTop: 4,
                      }}
                    >
                      <Text style={{ fontSize: 12, color: COLORS.textSecondary }}>
                        {flagEmoji ? `${flagEmoji} ` : ''}
                        {club.pays}
                      </Text>
                      {club.wikidata?.fondation_annee ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Calendar size={11} color={COLORS.textMuted} />
                          <Text style={[TABULAR_NUMS, { fontSize: 12, color: COLORS.textMuted }]}>
                            Fondé en {club.wikidata.fondation_annee}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                </View>

                {/* Stadium info */}
                {club.stade?.nom && (
                  <View
                    style={{
                      backgroundColor: COLORS.surfaceInset,
                      borderWidth: 1,
                      borderColor: COLORS.border,
                      borderRadius: RADIUS.md,
                      paddingHorizontal: 11,
                      paddingVertical: 9,
                      marginBottom: 12,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, paddingRight: 8 }}>
                      <Landmark size={14} color={COLORS.primary} />
                      <View style={{ marginLeft: 8, flex: 1 }}>
                        <Text
                          style={{ fontSize: 12.5, fontWeight: '700', color: COLORS.text }}
                          numberOfLines={1}
                        >
                          {club.stade.nom}
                        </Text>
                        {club.stade.ville ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                            <MapPin size={10} color={COLORS.placeholder} />
                            <Text style={{ fontSize: 11, color: COLORS.textMuted }}>
                              {club.stade.ville}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    </View>
                    {formatCapacity(club.stade.capacite) && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Users size={11} color={COLORS.textMuted} />
                        <Text style={[TABULAR_NUMS, { fontSize: 11, color: COLORS.textMuted }]}>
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
            </Card>

            {/* Form strip */}
            {formList.length > 0 && (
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
                  {formList.slice(-5).map((res, idx) => {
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

            {/* Rankings cards */}
            {Array.isArray(club.rang) && club.rang.length > 0 && (
              <View style={{ gap: 8 }}>
                {club.rang.map((r, idx) => {
                  const compMeta = getLeagueMeta(r.comp);
                  return (
                    <Card
                      key={`${r.comp}-${idx}`}
                      compact
                      accentColor={COLORS.primary}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, paddingRight: 8 }}>
                        <View
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: RADIUS.md,
                            backgroundColor: COLORS.primarySoft,
                            borderWidth: 1,
                            borderColor: 'rgba(56, 189, 248, 0.35)',
                            alignItems: 'center',
                            justifyContent: 'center',
                            marginRight: 10,
                          }}
                        >
                          <Text
                            style={[
                              TABULAR_NUMS,
                              { fontSize: 13.5, fontWeight: '800', color: COLORS.primary },
                            ]}
                          >
                            #{r.rang}
                          </Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text
                            style={{ fontSize: 13.5, fontWeight: '700', color: COLORS.text }}
                            numberOfLines={1}
                          >
                            {compMeta?.name || r.comp.toUpperCase()}
                          </Text>
                          <Text
                            style={[
                              TABULAR_NUMS,
                              { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
                            ]}
                          >
                            {r.joues}J · {r.v}V {r.n}N {r.d}D · Diff{' '}
                            {r.diff >= 0 ? `+${r.diff}` : r.diff}
                          </Text>
                          {r.zone_libelle ? (
                            <Text
                              style={{ fontSize: 11, color: COLORS.winText, marginTop: 2 }}
                              numberOfLines={1}
                            >
                              {r.zone_libelle}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text
                          style={[
                            TABULAR_NUMS,
                            { fontSize: 18, fontWeight: '800', color: COLORS.text },
                          ]}
                        >
                          {r.points}
                        </Text>
                        <Text
                          style={{
                            fontSize: 10,
                            textTransform: 'uppercase',
                            color: COLORS.textMuted,
                            fontWeight: '700',
                          }}
                        >
                          pts
                        </Text>
                      </View>
                    </Card>
                  );
                })}
              </View>
            )}
          </View>

          {/* Underline TabsBar */}
          <View style={{ marginTop: 12 }}>
            <TabsBar<ClubTab>
              tabs={[
                { key: 'matchs', label: 'Matchs', badge: sortedMatches.length },
                { key: 'effectif', label: 'Effectif', badge: club.effectif?.length ?? 0 },
                { key: 'infos', label: 'Infos & Stats' },
              ]}
              activeKey={activeTab}
              onChange={setActiveTab}
              accentColor={COLORS.primary}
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
                    description="Aucun match n'est répertorié pour cette saison."
                  />
                ) : (
                  sortedMatches.map((m, idx) => {
                    const isPlayed =
                      m.pour !== null &&
                      m.pour !== undefined &&
                      m.contre !== null &&
                      m.contre !== undefined;
                    const resColors = m.resultat ? getFormPillColors(m.resultat) : null;
                    const compLabel = getLeagueMeta(m.comp)?.shortName || m.comp.toUpperCase();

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
                              {compLabel}
                            </Text>
                            <Text style={[TABULAR_NUMS, { fontSize: 11, color: COLORS.textMuted }]}>
                              {formatDateShort(m.date)}
                            </Text>
                            <View
                              style={{
                                backgroundColor: COLORS.surfaceElevated,
                                paddingHorizontal: 5,
                                paddingVertical: 1,
                                borderRadius: 4,
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 9.5,
                                  fontWeight: '700',
                                  color: COLORS.textSecondary,
                                }}
                              >
                                {m.domicile ? 'DOM' : 'EXT'}
                              </Text>
                            </View>
                          </View>

                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <TeamBadge
                              name={m.adversaire.nom}
                              logo={m.adversaire.logo}
                              size={22}
                            />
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
                      <Card key={bucket}>
                        <SectionHeader
                          title={`${bucket}s (${players.length})`}
                          accentColor={COLORS.primary}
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
                                  {flagCodeToEmoji(p.drapeau || p.pays)}{' '}
                                  {p.nationalite || p.pays || ''}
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
                {club.stats && Object.keys(club.stats).length > 0 && (
                  <View style={{ gap: 10 }}>
                    {Object.entries(club.stats).map(([compKey, statBlock]) => {
                      const compMeta = getLeagueMeta(compKey);
                      const cumulEntries = Object.entries(statBlock.cumul ?? {}).slice(0, 6);
                      const perMatchEntries = Object.entries(statBlock.par_match ?? {}).slice(0, 6);
                      return (
                        <Card key={compKey}>
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              marginBottom: 11,
                            }}
                          >
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                              <Trophy size={15} color={COLORS.primary} />
                              <Text style={{ fontSize: 14, fontWeight: '700', color: COLORS.text }}>
                                {compMeta?.name || compKey.toUpperCase()}
                              </Text>
                            </View>
                            <Text
                              style={[
                                TABULAR_NUMS,
                                { fontSize: 11.5, fontWeight: '600', color: COLORS.textMuted },
                              ]}
                            >
                              {statBlock.matchs} matchs
                              {statBlock.vnd
                                ? ` · ${statBlock.vnd.v}V ${statBlock.vnd.n}N ${statBlock.vnd.d}D`
                                : ''}
                            </Text>
                          </View>

                          {cumulEntries.length > 0 && (
                            <View style={{ marginBottom: 10 }}>
                              <Text
                                style={{
                                  fontSize: 10.5,
                                  textTransform: 'uppercase',
                                  letterSpacing: 0.6,
                                  color: COLORS.textMuted,
                                  fontWeight: '700',
                                  marginBottom: 6,
                                }}
                              >
                                Cumul
                              </Text>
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
                            </View>
                          )}

                          {perMatchEntries.length > 0 && (
                            <View>
                              <Text
                                style={{
                                  fontSize: 10.5,
                                  textTransform: 'uppercase',
                                  letterSpacing: 0.6,
                                  color: COLORS.textMuted,
                                  fontWeight: '700',
                                  marginBottom: 6,
                                }}
                              >
                                Par match
                              </Text>
                              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                                {perMatchEntries.map(([k, v]) => (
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
                                          color: COLORS.primary,
                                          marginTop: 1,
                                        },
                                      ]}
                                    >
                                      {Number.isInteger(v) ? v : v.toFixed(2)}
                                    </Text>
                                  </View>
                                ))}
                              </View>
                            </View>
                          )}
                        </Card>
                      );
                    })}
                  </View>
                )}

                {club.wikipedia?.extrait ? (
                  <Card>
                    <SectionHeader
                      title={`À propos (${club.wikipedia.titre || club.nom})`}
                      accentColor={COLORS.primary}
                    />
                    <Text style={{ fontSize: 13.5, color: COLORS.textSecondary, lineHeight: 21 }}>
                      {club.wikipedia.extrait}
                    </Text>
                  </Card>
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
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
