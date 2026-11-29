import React, { useMemo, useState } from 'react';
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
import { Share2 } from 'lucide-react-native';

import {
  buildRaceDeepLink,
  buildRiderDeepLink,
  fetchRiderUnified,
  flagCodeToEmoji,
  formatRank,
  getCategoryMeta,
} from '@/portals/cycling/api';
import { CategoryBadge, FollowCyclingButton } from '@/portals/cycling/components';
import type {
  CyclingRiderResult,
  CyclingRidersRaceMeta,
  CyclingSeasonSource,
  UnifiedRiderSeasonRow,
} from '@/portals/cycling/types';
import {
  COLORS,
  Card,
  EmptyState,
  RADIUS,
  ScreenHeader,
  SectionHeader,
  TABULAR_NUMS,
  TabsBar,
  type TabBarItem,
} from '@/ui';

const ACCENT = '#6AA9FF';
const ACCENT_SOFT = 'rgba(106, 169, 255, 0.16)';
const SEG_BG = '#18202E';

type RiderTabKey = 'apercu' | 'saisons' | 'saison';

const MAX_INITIAL_RESULTS = 25;

const FRENCH_MONTHS_SHORT = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
] as const;

function paramStr(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0]?.trim() ?? '';
  return val?.trim() ?? '';
}

function parseIsoDate(
  iso?: string | null,
): { year: number; month: number; day: number } | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function formatDateLong(isoDate?: string | null): string {
  const p = parseIsoDate(isoDate);
  if (!p) return isoDate ?? '';
  return `${p.day} ${FRENCH_MONTHS_SHORT[p.month - 1]} ${p.year}`;
}

function formatDateShortDayMonth(isoDate?: string | null): string {
  const p = parseIsoDate(isoDate);
  if (!p) return '';
  return `${p.day} ${FRENCH_MONTHS_SHORT[p.month - 1]}`;
}

function formatNumberSpaced(value?: number | null): string {
  if (value == null || !Number.isFinite(value)) return '0';
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function getInitials(name?: string | null): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatClassificationLabel(classification?: string | null): string | null {
  if (!classification) return null;
  switch (classification.toLowerCase()) {
    case 'gc':
      return 'Général';
    case 'stage':
      return 'Étape';
    case 'points':
      return 'Points';
    case 'mountain':
      return 'Montagne';
    case 'youth':
      return 'Jeunes';
    default:
      return classification;
  }
}

/* ---------- .res Result Card ---------- */

function ResultCardItem({
  result,
  raceCatalog,
  onPress,
}: {
  result: CyclingRiderResult;
  raceCatalog: Record<string, CyclingRidersRaceMeta>;
  onPress: () => void;
}) {
  const raceMeta = raceCatalog[result.race_id];
  const raceName = raceMeta?.name ?? result.race_id;
  const catMeta = getCategoryMeta(raceMeta?.category);
  const classLabel = formatClassificationLabel(result.classification);
  const shortDate = formatDateShortDayMonth(result.date);
  const parsedDate = parseIsoDate(result.date);

  const isPodium = result.rank === 1 || result.rank === 2 || result.rank === 3;
  const rankBg =
    result.rank === 1
      ? COLORS.gold
      : result.rank === 2
        ? COLORS.silver
        : result.rank === 3
          ? COLORS.bronze
          : COLORS.surfaceElevated;

  return (
    <TouchableOpacity
      activeOpacity={0.78}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${formatRank(result.rank)} ${raceName}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
        borderLeftWidth: 4,
        borderLeftColor: raceMeta?.category ? catMeta.bgHex : COLORS.border,
        borderRadius: RADIUS.card,
        paddingVertical: 10,
        paddingHorizontal: 12,
      }}
    >
      {/* Rank Pill (.res .rk) */}
      <View
        style={{
          width: 34,
          height: 32,
          borderRadius: isPodium ? 999 : RADIUS.sm,
          backgroundColor: rankBg,
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <Text
          style={[
            TABULAR_NUMS,
            {
              fontSize: 13.5,
              fontWeight: '800',
              color: isPodium ? COLORS.onBright : COLORS.text,
            },
          ]}
        >
          {result.rank}
        </Text>
      </View>

      {/* Race + Category + Label */}
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text
          style={{
            fontSize: 13.5,
            fontWeight: '700',
            color: COLORS.text,
            lineHeight: 17,
          }}
          numberOfLines={2}
        >
          {raceName}
        </Text>
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 5,
          }}
        >
          {raceMeta && (raceMeta.category || raceMeta.uci_class) ? (
            <CategoryBadge
              category={raceMeta.category}
              uciClass={raceMeta.uci_class}
              size="sm"
            />
          ) : null}
          {result.label && result.label !== 'Course' ? (
            <Text
              style={{ fontSize: 11.5, color: COLORS.textMuted }}
              numberOfLines={1}
            >
              {result.label}
            </Text>
          ) : classLabel ? (
            <Text style={{ fontSize: 11.5, color: COLORS.textMuted }}>
              {classLabel}
            </Text>
          ) : null}
        </View>
      </View>

      {/* Date + UCI pts on right */}
      <View style={{ alignItems: 'flex-end', flexShrink: 0, gap: 2 }}>
        {shortDate ? (
          <Text
            style={[
              TABULAR_NUMS,
              { fontSize: 11, color: COLORS.textMuted, textAlign: 'right' },
            ]}
          >
            {shortDate}
          </Text>
        ) : null}
        {parsedDate?.year ? (
          <Text
            style={[
              TABULAR_NUMS,
              { fontSize: 10.5, color: COLORS.textMuted },
            ]}
          >
            {parsedDate.year}
          </Text>
        ) : null}
        {result.uci_points != null && result.uci_points > 0 ? (
          <Text
            style={[
              TABULAR_NUMS,
              { fontSize: 10.5, fontWeight: '700', color: ACCENT },
            ]}
          >
            +{result.uci_points} pts
          </Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

/* ---------- Main Screen ---------- */

export default function CyclingRiderScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string; season?: string }>();

  const riderId = paramStr(params.id);
  const seasonRaw = paramStr(params.season);
  const parsedSeason = seasonRaw ? Number(seasonRaw) : undefined;
  const season =
    parsedSeason != null && Number.isFinite(parsedSeason)
      ? parsedSeason
      : undefined;

  const [activeTab, setActiveTab] = useState<RiderTabKey>('apercu');
  const [showAllResults, setShowAllResults] = useState(false);

  const riderQuery = useQuery({
    queryKey: ['cycling', 'rider', riderId, season ?? 'current'],
    queryFn: () => fetchRiderUnified(riderId, { season }),
    enabled: riderId.length > 0,
    staleTime: 10 * 60 * 1000,
  });

  const profile = riderQuery.data;

  const sortedCareerSeasons = useMemo<UnifiedRiderSeasonRow[]>(() => {
    if (!profile?.careerSeasons) return [];
    return [...profile.careerSeasons].sort((a, b) => b.season - a.season);
  }, [profile?.careerSeasons]);

  const riderTabs = useMemo<TabBarItem<RiderTabKey>[]>(() => {
    const items: TabBarItem<RiderTabKey>[] = [
      { key: 'apercu', label: 'Aperçu' },
    ];
    if (sortedCareerSeasons.length > 0) {
      items.push({ key: 'saisons', label: 'Saisons' });
    }
    items.push({
      key: 'saison',
      label: `Saison ${profile?.currentSeason ?? season ?? ''}`.trim(),
    });
    return items;
  }, [profile?.currentSeason, season, sortedCareerSeasons.length]);

  const effectiveTab: RiderTabKey =
    activeTab === 'saisons' && sortedCareerSeasons.length === 0
      ? 'apercu'
      : activeTab;

  // 2-column .kpis tiles (last odd tile full-width)
  const kpiTiles = useMemo(() => {
    const stats = profile?.currentStats ?? {};
    const tiles: {
      label: string;
      value: string;
      sub?: string;
      isGold?: boolean;
    }[] = [
      {
        label: 'Victoires',
        value: String(stats.wins ?? 0),
        isGold: true,
      },
      {
        label: 'Podiums',
        value: String(stats.podiums ?? 0),
      },
      {
        label: 'Top 10',
        value: String(stats.top10 ?? 0),
      },
      {
        label: 'Jours de course',
        value: String(stats.race_days ?? 0),
      },
    ];

    if (profile?.uciRank != null) {
      tiles.push({
        label: 'Classement UCI',
        value: `#${profile.uciRank}`,
        sub:
          profile.uciPoints != null
            ? `${formatNumberSpaced(profile.uciPoints)} pts`
            : undefined,
      });
    } else if ((stats.races ?? 0) > 0) {
      tiles.push({
        label: 'Courses',
        value: String(stats.races ?? 0),
      });
    }

    return tiles;
  }, [profile?.currentStats, profile?.uciPoints, profile?.uciRank]);

  // Career aggregate facts for Aperçu
  const careerFacts = useMemo(() => {
    if (!profile) return [];
    const sumStat = (key: 'races' | 'race_days' | 'top10' | 'dnf' | 'wins' | 'podiums') =>
      sortedCareerSeasons.reduce(
        (acc, row) => acc + (row.stats?.[key] ?? 0),
        0,
      );

    const rows: [string, string][] = [];
    if (sortedCareerSeasons.length > 0) {
      rows.push(['Saisons', String(sortedCareerSeasons.length)]);
      const totalWins = sumStat('wins');
      const totalPodiums = sumStat('podiums');
      const totalRaces = sumStat('races');
      const totalDays = sumStat('race_days');
      const totalTop10 = sumStat('top10');
      const totalDnf = sumStat('dnf');
      if (totalWins > 0) rows.push(['Victoires (carrière)', formatNumberSpaced(totalWins)]);
      if (totalPodiums > 0) rows.push(['Podiums (carrière)', formatNumberSpaced(totalPodiums)]);
      if (totalRaces > 0) rows.push(['Courses courues', formatNumberSpaced(totalRaces)]);
      if (totalDays > 0) rows.push(['Jours de course', formatNumberSpaced(totalDays)]);
      if (totalTop10 > 0) rows.push(['Top 10', formatNumberSpaced(totalTop10)]);
      if (totalDnf > 0) rows.push(['Abandons', formatNumberSpaced(totalDnf)]);
    }
    return rows;
  }, [profile, sortedCareerSeasons]);

  const apercuResults = useMemo(() => {
    if (!profile) return [];
    if (profile.bestResults && profile.bestResults.length > 0) {
      return profile.bestResults.slice(0, 5);
    }
    return profile.currentResults.slice(0, 5);
  }, [profile]);

  const seasonResults = profile?.currentResults ?? [];
  const visibleSeasonResults = showAllResults
    ? seasonResults
    : seasonResults.slice(0, MAX_INITIAL_RESULTS);
  const hasMoreSeasonResults =
    !showAllResults && seasonResults.length > MAX_INITIAL_RESULTS;

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/cycling' as Href);
    }
  };

  const handleShare = async () => {
    if (!riderId) return;
    const relativeLink = buildRiderDeepLink(riderId, {
      season: profile?.currentSeason ?? season,
    });
    const deepLink = `sporthub://${relativeLink.replace(/^\//, '')}`;
    const title = profile?.name ?? 'Fiche Coureur';
    try {
      await Share.share({
        title,
        message: `${title}\n${deepLink}`,
        url: deepLink,
      });
    } catch {
      // Share dismissed
    }
  };

  const handleOpenRace = (
    raceId: string,
    targetSeason: number,
    stageNumber?: number | null,
    targetSource?: CyclingSeasonSource,
  ) => {
    const link = buildRaceDeepLink(raceId, {
      season: targetSeason,
      source: targetSource,
      stage: stageNumber ?? 'final',
    });
    router.push(link as Href);
  };

  const flagEmoji = flagCodeToEmoji(profile?.flag ?? profile?.nationality);
  const birthDateLabel = formatDateLong(profile?.birthDate);

  return (
    <SafeAreaView
      edges={['top']}
      style={{ flex: 1, backgroundColor: COLORS.bg }}
    >
      {/* Compact Header with Follow & Share */}
      <ScreenHeader
        title={profile?.name ?? 'Fiche Coureur'}
        onBack={handleBack}
        accentColor={ACCENT}
        rightSlot={
          <>
            {profile ? (
              <FollowCyclingButton
                entityType="rider"
                entityId={profile.id}
                entityName={profile.name}
                compact
              />
            ) : null}
            <TouchableOpacity
              activeOpacity={0.78}
              onPress={() => void handleShare()}
              style={{
                width: 34,
                height: 34,
                borderRadius: RADIUS.md,
                backgroundColor: COLORS.surface,
                borderWidth: 1,
                borderColor: COLORS.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
              accessibilityRole="button"
              accessibilityLabel="Partager"
            >
              <Share2 size={16} color={COLORS.text} />
            </TouchableOpacity>
          </>
        }
      />

      {riderQuery.isLoading ? (
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
          }}
        >
          <ActivityIndicator size="large" color={ACCENT} />
          <Text style={{ fontSize: 13, color: COLORS.textMuted }}>
            Chargement du coureur…
          </Text>
        </View>
      ) : !profile ? (
        <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 14 }}>
          <EmptyState
            title="Coureur introuvable"
            description="Impossible de charger le profil de ce coureur cycliste."
            actionLabel="Réessayer"
            onAction={() => void riderQuery.refetch()}
          />
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 14, paddingBottom: 42, gap: 14 }}
          refreshControl={
            <RefreshControl
              refreshing={riderQuery.isRefetching}
              onRefresh={() => void riderQuery.refetch()}
              tintColor={ACCENT}
            />
          }
        >
          {/* Identity Banner (.id-ban) */}
          <Card
            style={{
              borderRadius: RADIUS.card,
              padding: 16,
              gap: 12,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 14,
              }}
            >
              {/* Avatar Initials Circle (.hero-photo) */}
              <View
                style={{
                  width: 68,
                  height: 68,
                  borderRadius: 34,
                  backgroundColor: COLORS.surfaceElevated,
                  borderWidth: 2,
                  borderColor: COLORS.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Text
                  style={{
                    fontSize: 22,
                    fontWeight: '800',
                    color: COLORS.textMuted,
                    letterSpacing: 0.5,
                  }}
                >
                  {getInitials(profile.name)}
                </Text>
              </View>

              <View style={{ flex: 1, minWidth: 0 }}>
                <Text
                  style={{
                    fontSize: 20,
                    fontWeight: '800',
                    color: COLORS.text,
                    letterSpacing: -0.3,
                    lineHeight: 24,
                  }}
                  numberOfLines={2}
                >
                  {profile.name}
                </Text>

                {/* Nationality Row */}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    marginTop: 4,
                  }}
                >
                  {flagEmoji ? (
                    <Text style={{ fontSize: 15 }}>{flagEmoji}</Text>
                  ) : null}
                  {profile.nationality ? (
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: '600',
                        color: COLORS.textSecondary,
                      }}
                    >
                      {profile.nationality.toUpperCase()}
                    </Text>
                  ) : null}
                  {profile.isFrench ? (
                    <View
                      style={{
                        borderRadius: RADIUS.pill,
                        backgroundColor: ACCENT_SOFT,
                        paddingHorizontal: 7,
                        paddingVertical: 1,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 10.5,
                          fontWeight: '700',
                          color: ACCENT,
                        }}
                      >
                        FR
                      </Text>
                    </View>
                  ) : null}
                </View>

                {/* Team Line (.id-eq) */}
                {profile.team ? (
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: '600',
                      color: ACCENT,
                      marginTop: 4,
                    }}
                    numberOfLines={1}
                  >
                    <Text style={{ color: COLORS.textMuted, fontSize: 12 }}>
                      Équipe :{' '}
                    </Text>
                    {profile.team}
                  </Text>
                ) : null}
              </View>
            </View>

            {/* Pills (Age, Birth Date) */}
            {(profile.age != null || birthDateLabel) && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {profile.age != null && (
                  <View
                    style={{
                      borderRadius: RADIUS.pill,
                      backgroundColor: COLORS.surfaceElevated,
                      borderWidth: 1,
                      borderColor: COLORS.border,
                      paddingHorizontal: 10,
                      paddingVertical: 3,
                    }}
                  >
                    <Text
                      style={[
                        TABULAR_NUMS,
                        {
                          fontSize: 12,
                          fontWeight: '600',
                          color: COLORS.textSecondary,
                        },
                      ]}
                    >
                      {profile.age} ans
                    </Text>
                  </View>
                )}
                {birthDateLabel ? (
                  <View
                    style={{
                      borderRadius: RADIUS.pill,
                      backgroundColor: COLORS.surfaceElevated,
                      borderWidth: 1,
                      borderColor: COLORS.border,
                      paddingHorizontal: 10,
                      paddingVertical: 3,
                    }}
                  >
                    <Text
                      style={[
                        TABULAR_NUMS,
                        {
                          fontSize: 12,
                          fontWeight: '600',
                          color: COLORS.textSecondary,
                        },
                      ]}
                    >
                      Né le {birthDateLabel}
                    </Text>
                  </View>
                ) : null}
              </View>
            )}
          </Card>

          {/* 2-Column .kpis Grid (last odd tile full-width, 3px top accent/gold bar) */}
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              marginHorizontal: -4,
            }}
          >
            {kpiTiles.map((tile, idx) => {
              const isLastOdd =
                idx === kpiTiles.length - 1 && kpiTiles.length % 2 === 1;
              const topColor = tile.isGold ? COLORS.gold : ACCENT;
              const numColor = tile.isGold ? COLORS.gold : ACCENT;

              return (
                <View
                  key={tile.label}
                  style={{
                    width: isLastOdd ? '100%' : '50%',
                    padding: 4,
                  }}
                >
                  <View
                    style={{
                      backgroundColor: COLORS.surface,
                      borderWidth: 1,
                      borderColor: COLORS.border,
                      borderTopWidth: 3,
                      borderTopColor: topColor,
                      borderRadius: RADIUS.sm,
                      paddingHorizontal: 12,
                      paddingTop: 8,
                      paddingBottom: 10,
                      alignItems: 'flex-start',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 10.5,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.5,
                        color: COLORS.textMuted,
                      }}
                    >
                      {tile.label}
                    </Text>
                    <Text
                      style={[
                        TABULAR_NUMS,
                        {
                          fontSize: 20,
                          fontWeight: '800',
                          color: numColor,
                          marginTop: 2,
                          letterSpacing: -0.3,
                        },
                      ]}
                    >
                      {tile.value}
                    </Text>
                    {tile.sub ? (
                      <Text
                        style={[
                          TABULAR_NUMS,
                          {
                            fontSize: 11.5,
                            color: COLORS.textMuted,
                            marginTop: 1,
                          },
                        ]}
                      >
                        {tile.sub}
                      </Text>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>

          {/* Clean Underline TabsBar: Aperçu | Saisons | Saison YYYY */}
          <View style={{ marginHorizontal: -14 }}>
            <TabsBar
              tabs={riderTabs}
              activeKey={effectiveTab}
              onChange={(key) => {
                setActiveTab(key);
                setShowAllResults(false);
              }}
              accentColor={ACCENT}
            />
          </View>

          {/* ================= TAB 1: APERÇU ================= */}
          {effectiveTab === 'apercu' && (
            <View style={{ gap: 16 }}>
              {apercuResults.length > 0 && (
                <View>
                  <SectionHeader
                    title={
                      profile.bestResults.length > 0
                        ? 'Meilleurs résultats'
                        : 'Derniers résultats'
                    }
                    accentColor={ACCENT}
                    rightSlot={
                      seasonResults.length > 0 ? (
                        <TouchableOpacity
                          activeOpacity={0.78}
                          onPress={() => setActiveTab('saison')}
                        >
                          <Text
                            style={{
                              fontSize: 12.5,
                              fontWeight: '600',
                              color: ACCENT,
                            }}
                          >
                            Saison {profile.currentSeason} →
                          </Text>
                        </TouchableOpacity>
                      ) : undefined
                    }
                  />
                  <View style={{ gap: 8 }}>
                    {apercuResults.map((res, idx) => (
                      <ResultCardItem
                        key={`apercu-${res.race_id}-${res.stage_number ?? 'final'}-${idx}`}
                        result={res}
                        raceCatalog={profile.raceCatalog}
                        onPress={() =>
                          handleOpenRace(
                            res.race_id,
                            profile.currentSeason,
                            res.stage_number,
                          )
                        }
                      />
                    ))}
                  </View>
                </View>
              )}

              {careerFacts.length > 0 && (
                <Card compact style={{ gap: 6 }}>
                  <SectionHeader
                    title="En chiffres"
                    accentColor={ACCENT}
                    style={{ marginBottom: 2 }}
                  />
                  {careerFacts.map(([label, val], idx) => (
                    <View
                      key={label}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingVertical: 5,
                        borderTopWidth: idx === 0 ? 0 : 1,
                        borderTopColor: COLORS.borderSubtle,
                      }}
                    >
                      <Text style={{ fontSize: 13, color: COLORS.textMuted }}>
                        {label}
                      </Text>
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
                        {val}
                      </Text>
                    </View>
                  ))}
                  <Text
                    style={{
                      fontSize: 11,
                      color: COLORS.textMuted,
                      marginTop: 4,
                    }}
                  >
                    Seules les courses suivies sont comptées.
                  </Text>
                </Card>
              )}
            </View>
          )}

          {/* ================= TAB 2: SAISONS (Compact Horizontal-Scroll Table) ================= */}
          {effectiveTab === 'saisons' && (
            <View>
              <SectionHeader
                title={`Carrière (${sortedCareerSeasons.length} saison${sortedCareerSeasons.length > 1 ? 's' : ''})`}
                accentColor={ACCENT}
              />
              <View
                style={{
                  borderRadius: RADIUS.card,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                  backgroundColor: COLORS.surface,
                  overflow: 'hidden',
                }}
              >
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={true}
                >
                  <View>
                    {/* Header Row */}
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        backgroundColor: SEG_BG,
                        borderBottomWidth: 1,
                        borderBottomColor: COLORS.border,
                        paddingVertical: 8,
                        paddingHorizontal: 10,
                      }}
                    >
                      <Text
                        style={{
                          width: 58,
                          fontSize: 10.5,
                          fontWeight: '700',
                          textTransform: 'uppercase',
                          color: COLORS.textMuted,
                        }}
                      >
                        Saison
                      </Text>
                      <Text
                        style={{
                          width: 170,
                          fontSize: 10.5,
                          fontWeight: '700',
                          textTransform: 'uppercase',
                          color: COLORS.textMuted,
                        }}
                      >
                        Équipe
                      </Text>
                      <Text
                        style={{
                          width: 48,
                          textAlign: 'right',
                          fontSize: 10.5,
                          fontWeight: '700',
                          textTransform: 'uppercase',
                          color: COLORS.textMuted,
                        }}
                      >
                        Jours
                      </Text>
                      <Text
                        style={{
                          width: 44,
                          textAlign: 'right',
                          fontSize: 10.5,
                          fontWeight: '700',
                          textTransform: 'uppercase',
                          color: COLORS.textMuted,
                        }}
                      >
                        Vic
                      </Text>
                      <Text
                        style={{
                          width: 44,
                          textAlign: 'right',
                          fontSize: 10.5,
                          fontWeight: '700',
                          textTransform: 'uppercase',
                          color: COLORS.textMuted,
                        }}
                      >
                        Pod
                      </Text>
                      <Text
                        style={{
                          width: 44,
                          textAlign: 'right',
                          fontSize: 10.5,
                          fontWeight: '700',
                          textTransform: 'uppercase',
                          color: COLORS.textMuted,
                        }}
                      >
                        T10
                      </Text>
                      <Text
                        style={{
                          width: 56,
                          textAlign: 'right',
                          fontSize: 10.5,
                          fontWeight: '700',
                          textTransform: 'uppercase',
                          color: COLORS.textMuted,
                        }}
                      >
                        UCI
                      </Text>
                    </View>

                    {/* Season Rows */}
                    {sortedCareerSeasons.map((row, idx) => {
                      const wins = row.stats?.wins ?? 0;
                      const podiums = row.stats?.podiums ?? 0;
                      const top10 = row.stats?.top10 ?? 0;
                      const days = row.stats?.race_days ?? 0;
                      const isLast = idx === sortedCareerSeasons.length - 1;

                      return (
                        <View
                          key={`season-tbl-${row.season}`}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            paddingVertical: 8,
                            paddingHorizontal: 10,
                            backgroundColor:
                              idx % 2 === 1 ? COLORS.zebra : 'transparent',
                            borderBottomWidth: isLast ? 0 : 1,
                            borderBottomColor: COLORS.borderSubtle,
                          }}
                        >
                          <Text
                            style={[
                              TABULAR_NUMS,
                              {
                                width: 58,
                                fontSize: 13,
                                fontWeight: '800',
                                color: COLORS.text,
                              },
                            ]}
                          >
                            {row.season}
                          </Text>
                          <Text
                            style={{
                              width: 170,
                              fontSize: 12.5,
                              color: row.team
                                ? COLORS.textSecondary
                                : COLORS.textMuted,
                              paddingRight: 8,
                            }}
                            numberOfLines={1}
                          >
                            {row.team || '—'}
                          </Text>
                          <Text
                            style={[
                              TABULAR_NUMS,
                              {
                                width: 48,
                                textAlign: 'right',
                                fontSize: 12.5,
                                color:
                                  days > 0 ? COLORS.text : COLORS.textMuted,
                              },
                            ]}
                          >
                            {days > 0 ? days : '—'}
                          </Text>
                          <Text
                            style={[
                              TABULAR_NUMS,
                              {
                                width: 44,
                                textAlign: 'right',
                                fontSize: 12.5,
                                fontWeight: wins > 0 ? '800' : '500',
                                color:
                                  wins > 0 ? COLORS.gold : COLORS.textMuted,
                              },
                            ]}
                          >
                            {wins > 0 ? wins : '—'}
                          </Text>
                          <Text
                            style={[
                              TABULAR_NUMS,
                              {
                                width: 44,
                                textAlign: 'right',
                                fontSize: 12.5,
                                color:
                                  podiums > 0
                                    ? COLORS.text
                                    : COLORS.textMuted,
                              },
                            ]}
                          >
                            {podiums > 0 ? podiums : '—'}
                          </Text>
                          <Text
                            style={[
                              TABULAR_NUMS,
                              {
                                width: 44,
                                textAlign: 'right',
                                fontSize: 12.5,
                                color:
                                  top10 > 0 ? COLORS.text : COLORS.textMuted,
                              },
                            ]}
                          >
                            {top10 > 0 ? top10 : '—'}
                          </Text>
                          <Text
                            style={[
                              TABULAR_NUMS,
                              {
                                width: 56,
                                textAlign: 'right',
                                fontSize: 12.5,
                                fontWeight: row.uci_rank != null ? '700' : '500',
                                color:
                                  row.uci_rank != null
                                    ? ACCENT
                                    : COLORS.textMuted,
                              },
                            ]}
                          >
                            {row.uci_rank != null ? `#${row.uci_rank}` : '—'}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>
            </View>
          )}

          {/* ================= TAB 3: SAISON YYYY ================= */}
          {effectiveTab === 'saison' && (
            <View style={{ gap: 8 }}>
              <SectionHeader
                title={`Résultats ${profile.currentSeason} (${seasonResults.length})`}
                accentColor={ACCENT}
                style={{ marginBottom: 2 }}
              />

              {visibleSeasonResults.length > 0 ? (
                <>
                  {visibleSeasonResults.map((res, idx) => (
                    <ResultCardItem
                      key={`season-${res.race_id}-${res.stage_number ?? 'final'}-${res.classification ?? 'res'}-${idx}`}
                      result={res}
                      raceCatalog={profile.raceCatalog}
                      onPress={() =>
                        handleOpenRace(
                          res.race_id,
                          profile.currentSeason,
                          res.stage_number,
                        )
                      }
                    />
                  ))}

                  {hasMoreSeasonResults && (
                    <TouchableOpacity
                      activeOpacity={0.78}
                      onPress={() => setShowAllResults(true)}
                      style={{
                        borderRadius: RADIUS.tile,
                        borderWidth: 1,
                        borderColor: COLORS.border,
                        backgroundColor: COLORS.surface,
                        paddingVertical: 11,
                        alignItems: 'center',
                        marginTop: 4,
                      }}
                      accessibilityRole="button"
                    >
                      <Text
                        style={[
                          TABULAR_NUMS,
                          { fontSize: 12.5, fontWeight: '700', color: ACCENT },
                        ]}
                      >
                        Afficher tout ({seasonResults.length})
                      </Text>
                    </TouchableOpacity>
                  )}
                </>
              ) : (
                <Card compact style={{ paddingVertical: 22, alignItems: 'center' }}>
                  <Text style={{ fontSize: 13, color: COLORS.textMuted }}>
                    Aucun résultat enregistré pour cette saison.
                  </Text>
                </Card>
              )}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
