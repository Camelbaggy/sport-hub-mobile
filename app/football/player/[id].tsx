import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
  Info,
  Share2,
  Shield,
  Trophy,
} from 'lucide-react-native';

import {
  fetchInternationalPlayer,
  flagCodeToEmoji,
} from '@/portals/football/api';
import {
  Badge,
  Card,
  COLORS,
  RADIUS,
  ScreenHeader,
  SectionHeader,
  TABULAR_NUMS,
} from '@/ui';

function paramStr(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0]?.trim() ?? '';
  return val?.trim() ?? '';
}

function getInitials(name: string): string {
  const words = name
    .trim()
    .split(/[\s\-']+/)
    .filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

function formatPlayerStatLabel(key: string): string {
  const labels: Record<string, string> = {
    matchs: 'Matchs',
    matches: 'Matchs',
    titularisations: 'Titularisations',
    starts: 'Titularisations',
    minutes: 'Minutes',
    buts: 'Buts',
    goals: 'Buts',
    passes_decisives: 'Passes D.',
    assists: 'Passes D.',
    passes: 'Passes',
    tirs: 'Tirs',
    tirs_cadres: 'Tirs cadrés',
    xg: 'xG',
    xa: 'xA',
    cartons_jaunes: 'Cartons J.',
    yellow_cards: 'Cartons J.',
    cartons_rouges: 'Cartons R.',
    red_cards: 'Cartons R.',
    arrets: 'Arrêts',
    saves: 'Arrêts',
    clean_sheets: 'Clean sheets',
    note_moyenne: 'Note moy.',
  };
  return labels[key.toLowerCase()] ?? key.replace(/_/g, ' ');
}

function formatBirthDate(raw?: string): string {
  if (!raw) return '';
  const parts = raw.slice(0, 10).split('-');
  if (parts.length !== 3) return raw;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export default function FootballPlayerScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    id: string;
    name?: string;
    pos?: string;
    flag?: string;
    team?: string;
  }>();

  const playerId = paramStr(params.id);
  const fallbackName = paramStr(params.name);
  const fallbackPos = paramStr(params.pos);
  const fallbackFlag = paramStr(params.flag);
  const fallbackTeam = paramStr(params.team);

  const [photoFailed, setPhotoFailed] = useState(false);

  const playerQuery = useQuery({
    queryKey: ['football', 'player', playerId],
    queryFn: () => fetchInternationalPlayer(playerId),
    enabled: playerId.length > 0,
    staleTime: 15 * 60 * 1000,
  });

  const player = playerQuery.data;

  useEffect(() => {
    setPhotoFailed(false);
  }, [player?.photo]);

  const displayName = player?.nom || fallbackName || `Joueur #${playerId}`;
  const displayPos = player?.poste_fr || player?.poste || fallbackPos;
  const displayFlag = flagCodeToEmoji(player?.drapeau || fallbackFlag);
  const displayNationality = player?.nationalite || '';
  const photoUri = player?.photo?.trim();
  const showPhoto = Boolean(photoUri && !photoFailed);

  const totalEntries = player?.total
    ? Object.entries(player.total).filter(([, v]) => typeof v === 'number')
    : [];

  const cumulsEntries = player?.cumuls ? Object.entries(player.cumuls) : [];

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/football');
    }
  };

  const handleShare = async () => {
    if (!playerId) return;
    const deepLink = `sporthub://football/player/${encodeURIComponent(playerId)}`;
    try {
      await Share.share({
        title: displayName,
        message: `${displayName}\n${deepLink}`,
        url: deepLink,
      });
    } catch {
      // Dismissed
    }
  };

  const handleOpenTeam = (team: { id: string; nom: string; type: string }) => {
    const isSelection =
      team.type === 'selection' ||
      (!team.id.toLowerCase().startsWith('espn-') && /^[A-Z]{3}$/.test(team.id.trim()));
    if (isSelection) {
      router.push(`/football/selection/${encodeURIComponent(team.id.trim().toUpperCase())}`);
    } else {
      router.push(`/football/club/${encodeURIComponent(team.id)}`);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScreenHeader
        title={displayName}
        subtitle={displayPos || undefined}
        onBack={handleBack}
        accentColor={COLORS.primary}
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
            accessibilityLabel="Partager la fiche joueur"
          >
            <Share2 size={16} color={COLORS.text} />
          </TouchableOpacity>
        }
      />

      {playerQuery.isLoading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={{ fontSize: 13, color: COLORS.textMuted, marginTop: 12 }}>
            Chargement de la fiche joueur...
          </Text>
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 14, paddingBottom: 40, gap: 12 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Player Hero Card */}
          <Card noPadding style={{ borderRadius: RADIUS.card, overflow: 'hidden' }}>
            <View style={{ height: 4, width: '100%', backgroundColor: COLORS.primary }} />
            <View style={{ padding: 18, alignItems: 'center' }}>
              {/* Avatar / Photo */}
              <View
                style={{
                  width: 88,
                  height: 88,
                  borderRadius: 44,
                  backgroundColor: COLORS.surfaceElevated,
                  borderWidth: 2,
                  borderColor: 'rgba(56, 189, 248, 0.45)',
                  overflow: 'hidden',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: 12,
                }}
              >
                {showPhoto ? (
                  <Image
                    source={{ uri: photoUri }}
                    style={{ width: '100%', height: '100%' }}
                    resizeMode="cover"
                    onError={() => setPhotoFailed(true)}
                  />
                ) : (
                  <Text style={{ fontSize: 24, fontWeight: '800', color: COLORS.primary }}>
                    {getInitials(displayName)}
                  </Text>
                )}
              </View>

              <Text
                style={{
                  fontSize: 19,
                  fontWeight: '800',
                  color: COLORS.text,
                  textAlign: 'center',
                }}
              >
                {displayName}
              </Text>

              {/* Position + Number */}
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  justifyContent: 'center',
                  gap: 6,
                  marginTop: 8,
                }}
              >
                {displayPos ? <Badge label={displayPos} color={COLORS.primary} /> : null}
                {player?.numero ? (
                  <Badge variant="neutral" label={`#${player.numero}`} />
                ) : null}
              </View>

              {/* Nationality & Birthdate */}
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  justifyContent: 'center',
                  gap: 12,
                  marginTop: 10,
                }}
              >
                {(displayFlag || displayNationality) && (
                  <Text style={{ fontSize: 12.5, color: COLORS.textSecondary }}>
                    {displayFlag ? `${displayFlag} ` : ''}
                    {displayNationality}
                  </Text>
                )}
                {player?.naissance && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Calendar size={12} color={COLORS.textMuted} />
                    <Text style={[TABULAR_NUMS, { fontSize: 12, color: COLORS.textMuted }]}>
                      Né le {formatBirthDate(player.naissance)}
                    </Text>
                  </View>
                )}
              </View>

              {/* Teams chips */}
              {Array.isArray(player?.equipes) && player.equipes.length > 0 ? (
                <View
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    justifyContent: 'center',
                    gap: 8,
                    marginTop: 14,
                    paddingTop: 12,
                    borderTopWidth: 1,
                    borderTopColor: COLORS.borderSubtle,
                    width: '100%',
                  }}
                >
                  {player.equipes.map((eq, idx) => (
                    <TouchableOpacity
                      key={`${eq.id}-${idx}`}
                      onPress={() => handleOpenTeam(eq)}
                      activeOpacity={0.78}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        backgroundColor: COLORS.surfaceInset,
                        borderWidth: 1,
                        borderColor: COLORS.border,
                        borderRadius: RADIUS.pill,
                        paddingHorizontal: 11,
                        paddingVertical: 6,
                      }}
                    >
                      <Shield size={12} color={COLORS.primary} />
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: COLORS.text,
                          marginLeft: 6,
                        }}
                      >
                        {eq.nom}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : fallbackTeam ? (
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'center',
                    marginTop: 14,
                    paddingTop: 12,
                    borderTopWidth: 1,
                    borderTopColor: COLORS.borderSubtle,
                    width: '100%',
                  }}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      backgroundColor: COLORS.surfaceInset,
                      borderWidth: 1,
                      borderColor: COLORS.border,
                      borderRadius: RADIUS.pill,
                      paddingHorizontal: 11,
                      paddingVertical: 6,
                    }}
                  >
                    <Shield size={12} color={COLORS.textMuted} />
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '600',
                        color: COLORS.textSecondary,
                        marginLeft: 6,
                      }}
                    >
                      {fallbackTeam}
                    </Text>
                  </View>
                </View>
              ) : null}
            </View>
          </Card>

          {/* Fallback note when not in international players index */}
          {!player && (
            <Card style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: COLORS.surfaceElevated,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: 10,
                  marginTop: 2,
                }}
              >
                <Info size={16} color={COLORS.textMuted} />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontSize: 13.5,
                    fontWeight: '700',
                    color: COLORS.text,
                    marginBottom: 4,
                  }}
                >
                  Fiche internationale non disponible
                </Text>
                <Text style={{ fontSize: 12, color: COLORS.textMuted, lineHeight: 18 }}>
                  Ce joueur ne figure pas encore dans l&apos;index détaillé des compétitions
                  internationales. Les informations affichées proviennent du contexte du match ou de
                  l&apos;effectif.
                </Text>
              </View>
            </Card>
          )}

          {/* Total Stats Cards */}
          {totalEntries.length > 0 && (
            <Card>
              <SectionHeader title="Bilan cumulé" accentColor={COLORS.primary} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {totalEntries.map(([key, val]) => (
                  <View
                    key={key}
                    style={{
                      backgroundColor: COLORS.surfaceInset,
                      borderWidth: 1,
                      borderColor: COLORS.border,
                      borderRadius: RADIUS.md,
                      paddingHorizontal: 11,
                      paddingVertical: 9,
                      minWidth: 96,
                      flexGrow: 1,
                    }}
                  >
                    <Text style={{ fontSize: 11, color: COLORS.textMuted }} numberOfLines={1}>
                      {formatPlayerStatLabel(key)}
                    </Text>
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 17, fontWeight: '800', color: COLORS.text, marginTop: 2 },
                      ]}
                    >
                      {Number.isInteger(val) ? val : val.toFixed(2)}
                    </Text>
                  </View>
                ))}
              </View>
            </Card>
          )}

          {/* Per-competition cumuls breakdown */}
          {cumulsEntries.length > 0 && (
            <View style={{ gap: 10 }}>
              <SectionHeader title="Détail par compétition" accentColor={COLORS.primary} />
              {cumulsEntries.map(([compKey, stats]) => {
                const statItems = Object.entries(stats).filter(([, v]) => typeof v === 'number');
                if (statItems.length === 0) return null;
                return (
                  <Card key={compKey}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 7,
                        marginBottom: 10,
                      }}
                    >
                      <Trophy size={15} color={COLORS.primary} />
                      <Text style={{ fontSize: 14, fontWeight: '700', color: COLORS.text }}>
                        {compKey.toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                      {statItems.map(([k, v]) => (
                        <View
                          key={k}
                          style={{
                            backgroundColor: COLORS.surfaceInset,
                            borderWidth: 1,
                            borderColor: COLORS.border,
                            borderRadius: RADIUS.sm,
                            paddingHorizontal: 10,
                            paddingVertical: 6,
                            minWidth: 86,
                          }}
                        >
                          <Text style={{ fontSize: 10, color: COLORS.textMuted }} numberOfLines={1}>
                            {formatPlayerStatLabel(k)}
                          </Text>
                          <Text
                            style={[
                              TABULAR_NUMS,
                              { fontSize: 14, fontWeight: '800', color: COLORS.text, marginTop: 1 },
                            ]}
                          >
                            {Number.isInteger(v) ? v : v.toFixed(2)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </Card>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
