import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  EyeOff,
  Search,
  X,
} from 'lucide-react-native';

import {
  CYCLING_CATEGORIES,
  buildRaceDeepLink,
  buildRiderDeepLink,
  fetchAllAvailableSeasons,
  fetchRanking,
  fetchSeasonIndex,
  flagCodeToEmoji,
  formatRank,
  formatStageChip,
  getCategoryMeta,
} from '@/portals/cycling/api';
import { CategoryBadge, RaceCard } from '@/portals/cycling/components';
import type {
  CyclingCategory,
  CyclingFrenchWin,
  CyclingLatestItem,
  CyclingRaceSummary,
  CyclingRankingRow,
  CyclingSeasonOption,
  CyclingUpcomingRace,
  FdjUnitedSeriesPayload,
} from '@/portals/cycling/types';
import { normalizeText } from '@/portals/http';
import { usePreferences } from '@/store';
import {
  COLORS,
  Card,
  EmptyState,
  FilterChips,
  type FilterChipOption,
  RADIUS,
  ScreenHeader,
  SectionHeader,
  SpoilerText,
  TABULAR_NUMS,
  TabsBar,
  type TabBarItem,
} from '@/ui';

const ACCENT = '#6AA9FF';
const ACCENT_SOFT = 'rgba(106, 169, 255, 0.16)';
const SEG_BG = '#18202E';
const SEG_ACTIVE = '#151C28';
const OK_COLOR = '#34D399';
const CALENDAR_PAGE_SIZE = 60;
const RANKING_PAGE_SIZE = 50;

type CyclingTabKey = 'accueil' | 'courses' | 'classements';
type CoursesSubView = 'resultats' | 'avenir';
type ClassementsSubView = 'uci' | 'fdj';
type CategoryFilter = 'all' | CyclingCategory;

const MAIN_TABS: TabBarItem<CyclingTabKey>[] = [
  { key: 'accueil', label: 'Accueil' },
  { key: 'courses', label: 'Courses' },
  { key: 'classements', label: 'Classements' },
];

const CATEGORY_FILTER_OPTIONS: FilterChipOption<CategoryFilter>[] = [
  { key: 'all', label: 'Toutes', accentColor: ACCENT },
  ...CYCLING_CATEGORIES.map((cat) => ({
    key: cat as CategoryFilter,
    label: cat,
    accentColor: getCategoryMeta(cat).bgHex,
  })),
];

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

const FRENCH_MONTHS_FULL = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
] as const;

const DEFAULT_SEASON_OPTION: CyclingSeasonOption = {
  season: 2026,
  source: 'live',
  isCurrent: true,
};

function readSingleParam(value: string | string[] | undefined): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (Array.isArray(value) && typeof value[0] === 'string') {
    const trimmed = value[0].trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return undefined;
}

function parseTabParam(value?: string): CyclingTabKey | null {
  if (!value) return null;
  const v = value.toLowerCase();
  if (v === 'accueil' || v === 'latest' || v === 'french_wins') {
    return 'accueil';
  }
  if (v === 'courses' || v === 'calendar') {
    return 'courses';
  }
  if (v === 'classements' || v === 'ranking' || v === 'uci') {
    return 'classements';
  }
  return null;
}

function parseCategoryParam(value?: string): CategoryFilter | null {
  if (!value) return null;
  if (value.toLowerCase() === 'all') return 'all';
  const exact = CYCLING_CATEGORIES.find(
    (cat) => cat.toLowerCase() === value.toLowerCase(),
  );
  return exact ?? null;
}

function parseIsoDate(
  iso?: string,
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

function formatShortDate(iso?: string): string {
  const p = parseIsoDate(iso);
  if (!p) return iso ?? '';
  return `${p.day} ${FRENCH_MONTHS_SHORT[p.month - 1]}`;
}

function formatFrenchDate(iso?: string): string | null {
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso ?? null;
  return `${parsed.day} ${FRENCH_MONTHS_SHORT[parsed.month - 1]} ${parsed.year}`;
}

function formatCompactDateRange(startDate?: string, endDate?: string): string {
  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);

  if (!start && !end) return startDate ?? endDate ?? '—';
  if (
    start &&
    (!end ||
      (start.year === end.year &&
        start.month === end.month &&
        start.day === end.day))
  ) {
    return `${start.day} ${FRENCH_MONTHS_SHORT[start.month - 1]}`;
  }
  if (!start && end) {
    return `${end.day} ${FRENCH_MONTHS_SHORT[end.month - 1]}`;
  }
  if (start && end) {
    if (start.year === end.year && start.month === end.month) {
      return `${start.day}–${end.day} ${FRENCH_MONTHS_SHORT[start.month - 1]}`;
    }
    return `${start.day} ${FRENCH_MONTHS_SHORT[start.month - 1]} – ${end.day} ${FRENCH_MONTHS_SHORT[end.month - 1]}`;
  }
  return '—';
}

function getMonthHeader(iso?: string): string {
  const p = parseIsoDate(iso);
  if (!p) return 'DATE INCONNUE';
  return `${FRENCH_MONTHS_FULL[p.month - 1].toUpperCase()} ${p.year}`;
}

function isRaceOngoingStatus(status?: string): boolean {
  const normalized = (status ?? '').toLowerCase();
  return (
    normalized === 'in_progress' ||
    normalized === 'ongoing' ||
    normalized === 'live'
  );
}

function matchesCategoryFilter(
  category: string | undefined,
  filter: CategoryFilter,
  raceId?: string,
  fdjRaceIds?: ReadonlySet<string>,
): boolean {
  if (filter === 'all') return true;
  if (filter === 'FDJ' && raceId && fdjRaceIds?.has(raceId)) return true;
  if (!category) return false;
  if (category === filter) return true;
  return getCategoryMeta(category).key === filter;
}

function formatPoints(points: number): string {
  if (!Number.isFinite(points)) return '—';
  const rounded = Math.round(points);
  if (Math.abs(points - rounded) < 0.05) {
    return rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }
  return points.toFixed(1);
}

/* ---------- Shared Subcomponents ---------- */

function SegmentedPillNav<T extends string>({
  items,
  activeKey,
  onChange,
}: {
  items: { key: T; label: string }[];
  activeKey: T;
  onChange: (key: T) => void;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignSelf: 'flex-start',
        backgroundColor: SEG_BG,
        borderRadius: RADIUS.pill,
        padding: 3,
        gap: 2,
      }}
    >
      {items.map((item) => {
        const active = item.key === activeKey;
        return (
          <TouchableOpacity
            key={item.key}
            activeOpacity={0.78}
            onPress={() => onChange(item.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 7,
              borderRadius: RADIUS.pill,
              backgroundColor: active ? SEG_ACTIVE : 'transparent',
            }}
          >
            <Text
              style={[
                TABULAR_NUMS,
                {
                  fontSize: 13,
                  fontWeight: active ? '700' : '600',
                  color: active ? COLORS.text : COLORS.textSecondary,
                },
              ]}
            >
              {item.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function ToggleSwitch({
  label,
  value,
  onToggle,
}: {
  label: string;
  value: boolean;
  onToggle: () => void;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.78}
      onPress={onToggle}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
      }}
    >
      <View
        style={{
          width: 34,
          height: 20,
          borderRadius: 99,
          backgroundColor: value ? ACCENT : COLORS.border,
          padding: 2,
          justifyContent: 'center',
          alignItems: value ? 'flex-end' : 'flex-start',
        }}
      >
        <View
          style={{
            width: 16,
            height: 16,
            borderRadius: 8,
            backgroundColor: '#FFFFFF',
          }}
        />
      </View>
      <Text
        style={{
          fontSize: 12.5,
          fontWeight: '600',
          color: COLORS.text,
        }}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

function MedalRankPill({ rank }: { rank: number }) {
  if (rank === 1 || rank === 2 || rank === 3) {
    const bg =
      rank === 1 ? COLORS.gold : rank === 2 ? COLORS.silver : COLORS.bronze;
    return (
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 12,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text
          style={[
            TABULAR_NUMS,
            { fontSize: 12, fontWeight: '800', color: COLORS.onBright },
          ]}
        >
          {rank}
        </Text>
      </View>
    );
  }
  return (
    <Text
      style={[
        TABULAR_NUMS,
        { fontSize: 13, fontWeight: '700', color: COLORS.text },
      ]}
    >
      {rank}
    </Text>
  );
}

function SearchInputBar({
  value,
  onChangeText,
  placeholder,
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: SEG_BG,
        borderWidth: 1,
        borderColor: COLORS.border,
        borderRadius: RADIUS.sm,
        paddingHorizontal: 10,
        paddingVertical: 8,
      }}
    >
      <Search size={15} color={COLORS.textMuted} style={{ marginRight: 8 }} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={COLORS.placeholder}
        autoCapitalize="none"
        autoCorrect={false}
        style={{
          flex: 1,
          fontSize: 13.5,
          color: COLORS.text,
          padding: 0,
        }}
      />
      {value.length > 0 && (
        <TouchableOpacity
          activeOpacity={0.78}
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel="Effacer la recherche"
          hitSlop={8}
          style={{
            marginLeft: 8,
            padding: 4,
            borderRadius: RADIUS.pill,
            backgroundColor: COLORS.surfaceElevated,
          }}
        >
          <X size={13} color={COLORS.textSecondary} />
        </TouchableOpacity>
      )}
    </View>
  );
}

/* ---------- Accueil: .une Hero Banner ---------- */

function FeaturedHeroBanner({
  ongoingRace,
  latestItem,
  latestRaceMeta,
  spoilerHidden,
  onPress,
}: {
  ongoingRace?: CyclingRaceSummary;
  latestItem?: CyclingLatestItem;
  latestRaceMeta?: CyclingRaceSummary;
  spoilerHidden: boolean;
  onPress: () => void;
}) {
  if (!ongoingRace && !latestItem) return null;

  const isOngoing = Boolean(ongoingRace);
  const category = ongoingRace?.category ?? latestRaceMeta?.category;
  const uciClass = ongoingRace?.uci_class ?? latestRaceMeta?.uci_class;
  const catMeta = getCategoryMeta(category);
  const flagEmoji = flagCodeToEmoji(
    ongoingRace?.flag ??
      ongoingRace?.country ??
      latestRaceMeta?.flag ??
      latestRaceMeta?.country,
  );
  const raceName = ongoingRace?.name ?? latestItem?.race_name ?? '';

  const subText = ongoingRace
    ? formatCompactDateRange(ongoingRace.start_date, ongoingRace.end_date)
    : [
        latestItem?.label?.trim() ||
          (latestItem?.stage_number != null
            ? formatStageChip(latestItem.stage_number)
            : null),
        latestItem?.date ? formatShortDate(latestItem.date) : null,
      ]
        .filter(Boolean)
        .join(' · ');

  const isStageOngoing =
    isOngoing &&
    (ongoingRace?.race_type === 'stage_race' ||
      (ongoingRace?.stages_total != null && ongoingRace.stages_total > 1));
  const stagesDone = ongoingRace?.stages_done ?? 0;
  const stagesTotal = ongoingRace?.stages_total ?? 0;
  const progressPct =
    stagesTotal > 0 ? Math.min(100, Math.round((stagesDone / stagesTotal) * 100)) : 0;

  const featuredRider = ongoingRace?.leader ?? latestItem?.winner;
  const featuredLabel = ongoingRace ? 'Leader' : 'Vainqueur';

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      accessibilityRole="button"
      style={{
        backgroundColor: catMeta.bgHex,
        borderRadius: 14,
        padding: 16,
      }}
    >
      {/* Tag Pill */}
      <View
        style={{
          alignSelf: 'flex-start',
          backgroundColor: 'rgba(0, 0, 0, 0.30)',
          borderRadius: RADIUS.pill,
          paddingHorizontal: 8,
          paddingVertical: 2.5,
        }}
      >
        <Text
          style={{
            fontSize: 10.5,
            fontWeight: '800',
            letterSpacing: 1,
            color: '#FFFFFF',
          }}
        >
          {isOngoing ? 'EN COURS' : 'DERNIER RÉSULTAT'}
        </Text>
      </View>

      {/* Flag + 20px 800 White Race Name */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          marginTop: 8,
        }}
      >
        {flagEmoji ? <Text style={{ fontSize: 18 }}>{flagEmoji}</Text> : null}
        <Text
          style={{
            flex: 1,
            fontSize: 20,
            fontWeight: '800',
            color: '#FFFFFF',
            lineHeight: 24,
            letterSpacing: -0.3,
          }}
          numberOfLines={2}
        >
          {raceName}
        </Text>
      </View>

      {/* Dates + Translucent Category Badge */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 8,
          marginTop: 5,
        }}
      >
        {subText ? (
          <Text
            style={[
              TABULAR_NUMS,
              {
                fontSize: 13.5,
                fontWeight: '600',
                color: 'rgba(255, 255, 255, 0.92)',
              },
            ]}
          >
            {subText}
          </Text>
        ) : null}

        {(uciClass || category) ? (
          <View
            style={{
              backgroundColor: 'rgba(0, 0, 0, 0.30)',
              borderWidth: 1,
              borderColor: 'rgba(255, 255, 255, 0.55)',
              borderRadius: RADIUS.pill,
              paddingHorizontal: 7,
              paddingVertical: 1.5,
            }}
          >
            <Text
              style={{
                fontSize: 10.5,
                fontWeight: '700',
                color: '#FFFFFF',
              }}
            >
              {(uciClass && uciClass.trim()) || catMeta.shortLabel}
            </Text>
          </View>
        ) : null}
      </View>

      {/* White-on-dark 6px Progress Bar for Ongoing Stage Race */}
      {isStageOngoing && stagesTotal > 0 && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            marginTop: 12,
          }}
        >
          <View
            style={{
              flex: 1,
              height: 6,
              borderRadius: 3,
              backgroundColor: 'rgba(0, 0, 0, 0.30)',
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                width: `${progressPct}%`,
                height: '100%',
                backgroundColor: '#FFFFFF',
                borderRadius: 3,
              }}
            />
          </View>
          <Text
            style={[
              TABULAR_NUMS,
              { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
            ]}
          >
            {stagesDone} / {stagesTotal} étapes
          </Text>
        </View>
      )}

      {/* Leader / Vainqueur Line */}
      {featuredRider?.name ? (
        <View style={{ marginTop: 12 }}>
          {spoilerHidden ? (
            <Text
              style={{
                fontSize: 13,
                fontWeight: '600',
                color: 'rgba(255, 255, 255, 0.85)',
              }}
            >
              {featuredLabel} masqué (mode anti-spoiler)
            </Text>
          ) : (
            <Text
              style={{
                fontSize: 14,
                color: 'rgba(255, 255, 255, 0.92)',
              }}
              numberOfLines={1}
            >
              {featuredLabel} :{' '}
              <Text style={{ fontWeight: '800', color: '#FFFFFF' }}>
                {featuredRider.name}
              </Text>
              {featuredRider.team ? (
                <Text
                  style={{
                    fontSize: 12.5,
                    fontWeight: '600',
                    color: 'rgba(255, 255, 255, 0.82)',
                  }}
                >
                  {` · ${featuredRider.team}`}
                </Text>
              ) : null}
            </Text>
          )}
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

/* ---------- Accueil: .rcard Latest Result Card ---------- */

function LatestResultCard({
  item,
  raceMeta,
  spoilerHidden,
  onPress,
}: {
  item: CyclingLatestItem;
  raceMeta?: CyclingRaceSummary;
  spoilerHidden: boolean;
  onPress: () => void;
}) {
  const [summaryOpen, setSummaryOpen] = useState(false);

  const catMeta = getCategoryMeta(raceMeta?.category);
  const raceFlag = flagCodeToEmoji(raceMeta?.flag ?? raceMeta?.country);
  const dateLabel = formatShortDate(item.date);
  const stageLabel =
    item.label?.trim() ||
    (item.stage_number != null ? formatStageChip(item.stage_number) : null);
  const subline = [stageLabel, dateLabel].filter(Boolean).join(' · ');

  const winner = item.winner;
  const winnerFlag = winner
    ? flagCodeToEmoji(winner.flag ?? winner.nationality)
    : '';
  const isFrenchWinner = Boolean(
    winner?.is_french || winner?.nationality?.toUpperCase() === 'FRA',
  );

  const bestFrench = item.best_french;
  const showBestFrench = Boolean(
    bestFrench?.rider?.name && bestFrench.rank !== 1,
  );

  const spoilerResultText = (() => {
    const parts: string[] = [];
    if (winner?.name) {
      parts.push(
        `Vainqueur : ${winnerFlag ? `${winnerFlag} ` : ''}${winner.name}`,
      );
    }
    if (showBestFrench && bestFrench) {
      parts.push(
        `Meilleur FR : ${bestFrench.rider.name} (${formatRank(bestFrench.rank)})`,
      );
    }
    return parts.join(' • ');
  })();

  return (
    <View
      style={{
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
      <TouchableOpacity
        activeOpacity={0.78}
        onPress={onPress}
        accessibilityRole="button"
      >
        {/* Flag + Bold Race Name + Category Badge */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 6,
          }}
        >
          {raceFlag ? <Text style={{ fontSize: 14 }}>{raceFlag}</Text> : null}
          <Text
            style={{
              fontSize: 14.5,
              fontWeight: '700',
              color: COLORS.text,
              flexShrink: 1,
            }}
            numberOfLines={2}
          >
            {item.race_name}
          </Text>
          {raceMeta?.category ? (
            <CategoryBadge
              category={raceMeta.category}
              uciClass={raceMeta.uci_class}
              size="sm"
            />
          ) : null}
        </View>

        {/* Stage / Date Subline */}
        {subline ? (
          <Text
            style={[
              TABULAR_NUMS,
              { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
            ]}
          >
            {subline}
          </Text>
        ) : null}

        {/* Fixed-width uppercase VAINQUEUR / MEILLEUR FR lines */}
        {(winner?.name || showBestFrench) && (
          <View style={{ marginTop: 6, gap: 5 }}>
            {spoilerHidden ? (
              <SpoilerText
                value={spoilerResultText}
                hidden={true}
                placeholder="Résultat masqué — toucher pour révéler"
                className="text-xs"
              />
            ) : (
              <>
                {winner?.name ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <Text
                      style={{
                        width: 76,
                        flexShrink: 0,
                        fontSize: 10,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.4,
                        color: COLORS.textMuted,
                      }}
                    >
                      VAINQUEUR
                    </Text>
                    {winnerFlag ? (
                      <Text style={{ fontSize: 13 }}>{winnerFlag}</Text>
                    ) : null}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 13,
                            fontWeight: '700',
                            color: COLORS.text,
                            flexShrink: 1,
                          }}
                          numberOfLines={1}
                        >
                          {winner.name}
                        </Text>
                        {isFrenchWinner ? (
                          <View
                            style={{
                              borderRadius: RADIUS.pill,
                              backgroundColor: ACCENT_SOFT,
                              borderWidth: 1,
                              borderColor: ACCENT,
                              paddingHorizontal: 5,
                              paddingVertical: 0.5,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 9.5,
                                fontWeight: '700',
                                color: ACCENT,
                              }}
                            >
                              FR
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      {winner.team ? (
                        <Text
                          style={{ fontSize: 11, color: COLORS.textMuted }}
                          numberOfLines={1}
                        >
                          {winner.team}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                ) : null}

                {showBestFrench && bestFrench ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <Text
                      style={{
                        width: 76,
                        flexShrink: 0,
                        fontSize: 10,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.4,
                        color: COLORS.textMuted,
                      }}
                    >
                      MEILLEUR FR
                    </Text>
                    <Text style={{ fontSize: 13 }}>🇫🇷</Text>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={[
                          TABULAR_NUMS,
                          { fontSize: 12.5, color: COLORS.textSecondary },
                        ]}
                        numberOfLines={1}
                      >
                        <Text style={{ fontWeight: '700', color: COLORS.text }}>
                          {bestFrench.rider.name}
                        </Text>
                        {' · '}
                        {formatRank(bestFrench.rank)}
                        {bestFrench.classification === 'gc' ? ' au général' : ''}
                      </Text>
                    </View>
                  </View>
                ) : null}
              </>
            )}
          </View>
        )}
      </TouchableOpacity>

      {/* Collapsible "Résumé" toggle (collapsed by default, dashed top border, #6AA9FF trigger) */}
      {!spoilerHidden && item.ai_summary ? (
        <View
          style={{
            marginTop: 8,
            paddingTop: 6,
            borderTopWidth: 1,
            borderStyle: 'dashed',
            borderTopColor: COLORS.border,
          }}
        >
          <TouchableOpacity
            activeOpacity={0.78}
            onPress={() => setSummaryOpen((prev) => !prev)}
            accessibilityRole="button"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingVertical: 2,
            }}
          >
            {summaryOpen ? (
              <ChevronDown size={13} color={ACCENT} />
            ) : (
              <ChevronRight size={13} color={ACCENT} />
            )}
            <Text
              style={{
                fontSize: 12.5,
                fontWeight: '700',
                color: ACCENT,
              }}
            >
              Résumé
            </Text>
          </TouchableOpacity>
          {summaryOpen && (
            <Text
              style={{
                fontSize: 13,
                color: COLORS.textSecondary,
                lineHeight: 19,
                marginTop: 5,
              }}
            >
              {item.ai_summary}
            </Text>
          )}
        </View>
      ) : null}
    </View>
  );
}

/* ---------- Courses: Upcoming .cal-item Row ---------- */

function UpcomingRaceRow({ race }: { race: CyclingUpcomingRace }) {
  const catMeta = getCategoryMeta(race.category);
  const flagEmoji = flagCodeToEmoji(race.flag ?? race.country);
  const dateLabel = formatCompactDateRange(race.start_date, race.end_date);

  return (
    <Card
      accentColor={catMeta.bgHex}
      compact
      style={{
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: RADIUS.card,
        opacity: 0.6,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: 10,
        }}
      >
        <Text
          style={[
            TABULAR_NUMS,
            {
              width: 66,
              flexShrink: 0,
              fontSize: 11.5,
              fontWeight: '600',
              color: COLORS.textMuted,
              lineHeight: 16,
              paddingTop: 2,
            },
          ]}
        >
          {dateLabel}
        </Text>

        <View style={{ flex: 1, minWidth: 0 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }}
          >
            {flagEmoji ? (
              <Text style={{ fontSize: 14 }}>{flagEmoji}</Text>
            ) : null}
            <Text
              style={{
                fontSize: 14,
                fontWeight: '600',
                color: COLORS.text,
                flex: 1,
                lineHeight: 18,
              }}
              numberOfLines={2}
            >
              {race.name}
            </Text>
          </View>

          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 5,
              marginTop: 4,
            }}
          >
            <CategoryBadge
              category={race.category}
              uciClass={race.uci_class}
              size="sm"
            />
            <View
              style={{
                borderRadius: RADIUS.pill,
                borderWidth: 1,
                borderColor: COLORS.border,
                backgroundColor: COLORS.surfaceElevated,
                paddingHorizontal: 7,
                paddingVertical: 1.5,
              }}
            >
              <Text
                style={{
                  fontSize: 10.5,
                  fontWeight: '700',
                  color: COLORS.textMuted,
                }}
              >
                à venir
              </Text>
            </View>
          </View>
        </View>
      </View>
    </Card>
  );
}

/* ---------- Classements: UCI Ranking Row ---------- */

function RankingRowItem({
  row,
  index,
  isLast,
  onPress,
}: {
  row: CyclingRankingRow;
  index: number;
  isLast: boolean;
  onPress: () => void;
}) {
  const flag = flagCodeToEmoji(row.nationality);
  const displayName = row.name || row.rider;
  const isFrench = row.nationality?.toUpperCase() === 'FRA';

  const delta =
    row.previous_rank != null && row.previous_rank > 0
      ? row.previous_rank - row.rank
      : null;

  return (
    <TouchableOpacity
      activeOpacity={0.78}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 8.5,
        backgroundColor: isFrench
          ? ACCENT_SOFT
          : index % 2 === 1
            ? COLORS.zebra
            : 'transparent',
        borderLeftWidth: isFrench ? 3 : 0,
        borderLeftColor: isFrench ? ACCENT : 'transparent',
        paddingLeft: isFrench ? 7 : 10,
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: COLORS.borderSubtle,
      }}
    >
      {/* Rank Medal + Delta */}
      <View style={{ width: 42, alignItems: 'center', marginRight: 6 }}>
        <MedalRankPill rank={row.rank} />
        {delta !== null && delta !== 0 ? (
          <Text
            style={[
              TABULAR_NUMS,
              {
                fontSize: 9.5,
                fontWeight: '700',
                color: delta > 0 ? OK_COLOR : COLORS.lossText,
                marginTop: 1,
              },
            ]}
          >
            {delta > 0 ? `▲${delta}` : `▼${Math.abs(delta)}`}
          </Text>
        ) : null}
      </View>

      {/* Flag */}
      <Text style={{ fontSize: 15, marginRight: 8 }}>{flag}</Text>

      {/* Rider + Team */}
      <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
        <Text
          style={{
            fontSize: 13.5,
            fontWeight: row.rank <= 3 ? '700' : '600',
            color: COLORS.text,
          }}
          numberOfLines={1}
        >
          {displayName}
        </Text>
        {row.team ? (
          <Text
            style={{ fontSize: 11.5, color: COLORS.textMuted, marginTop: 1 }}
            numberOfLines={1}
          >
            {row.team}
          </Text>
        ) : null}
      </View>

      {/* Bold White Points */}
      <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
        <Text
          style={[
            TABULAR_NUMS,
            { fontSize: 13.5, fontWeight: '700', color: COLORS.text },
          ]}
        >
          {formatPoints(row.points)}
        </Text>
        <Text style={{ fontSize: 10, color: COLORS.textMuted }}>pts</Text>
      </View>
    </TouchableOpacity>
  );
}

/* ---------- Classements: FDJ United Series View ---------- */

function FdjUnitedSeriesView({
  data,
  racesById,
  onOpenRace,
}: {
  data?: FdjUnitedSeriesPayload | null;
  racesById: Map<string, CyclingRaceSummary>;
  onOpenRace: (raceId: string) => void;
}) {
  if (!data) {
    return (
      <EmptyState
        title="FDJ United Series indisponible"
        description="Le classement FDJ United Series n’est pas encore publié pour cette saison."
      />
    );
  }

  const indiv = data.individual ?? [];
  const races = data.races ?? [];

  return (
    <View style={{ gap: 16 }}>
      <View>
        <SectionHeader
          title={`Classement individuel${data.updated ? ` · ${formatFrenchDate(data.updated) ?? data.updated}` : ''}`}
          accentColor={ACCENT}
        />
        {indiv.length === 0 ? (
          <EmptyState
            title="Classement non publié"
            description="Aucun classement individuel FDJ United Series disponible."
          />
        ) : (
          <View
            style={{
              borderRadius: RADIUS.card,
              overflow: 'hidden',
              borderWidth: 1,
              borderColor: COLORS.border,
              backgroundColor: COLORS.surface,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: 10,
                paddingVertical: 8,
                backgroundColor: SEG_BG,
                borderBottomWidth: 1,
                borderBottomColor: COLORS.border,
              }}
            >
              <Text
                style={{
                  width: 38,
                  textAlign: 'center',
                  fontSize: 10.5,
                  fontWeight: '700',
                  textTransform: 'uppercase',
                  color: COLORS.textMuted,
                }}
              >
                Rang
              </Text>
              <Text
                style={{
                  flex: 1,
                  fontSize: 10.5,
                  fontWeight: '700',
                  textTransform: 'uppercase',
                  color: COLORS.textMuted,
                }}
              >
                Coureur
              </Text>
              <Text
                style={{
                  fontSize: 10.5,
                  fontWeight: '700',
                  textTransform: 'uppercase',
                  color: COLORS.textMuted,
                }}
              >
                Points
              </Text>
            </View>
            {indiv.map((row, idx) => (
              <View
                key={`${row.rank}-${row.rider}-${idx}`}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: 10,
                  paddingVertical: 8.5,
                  backgroundColor: idx % 2 === 1 ? COLORS.zebra : 'transparent',
                  borderBottomWidth: idx === indiv.length - 1 ? 0 : 1,
                  borderBottomColor: COLORS.borderSubtle,
                }}
              >
                <View style={{ width: 38, alignItems: 'center' }}>
                  <MedalRankPill rank={row.rank} />
                </View>
                <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                  <Text
                    style={{
                      fontSize: 13.5,
                      fontWeight: '600',
                      color: COLORS.text,
                    }}
                    numberOfLines={1}
                  >
                    {row.rider}
                  </Text>
                  {row.team ? (
                    <Text
                      style={{ fontSize: 11.5, color: COLORS.textMuted }}
                      numberOfLines={1}
                    >
                      {row.team}
                    </Text>
                  ) : null}
                </View>
                <Text
                  style={[
                    TABULAR_NUMS,
                    { fontSize: 13.5, fontWeight: '700', color: COLORS.text },
                  ]}
                >
                  {formatPoints(row.points)}{' '}
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '500',
                      color: COLORS.textMuted,
                    }}
                  >
                    pts
                  </Text>
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>

      {races.length > 0 && (
        <View>
          <SectionHeader title="Manches" accentColor={ACCENT} />
          <View style={{ gap: 6 }}>
            {races.map((m, idx) => {
              const hasRace = Boolean(m.race_id && racesById.has(m.race_id));
              return (
                <Card
                  key={`${m.name}-${idx}`}
                  accentColor="#2563EB"
                  compact
                  onPress={
                    hasRace && m.race_id
                      ? () => onOpenRace(m.race_id!)
                      : undefined
                  }
                  style={{
                    paddingVertical: 10,
                    paddingHorizontal: 12,
                    borderRadius: RADIUS.card,
                    opacity: hasRace ? 1 : 0.6,
                  }}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <Text
                      style={[
                        TABULAR_NUMS,
                        {
                          width: 66,
                          fontSize: 11.5,
                          fontWeight: '600',
                          color: COLORS.textMuted,
                        },
                      ]}
                    >
                      {formatShortDate(m.date)}
                    </Text>
                    <Text
                      style={{
                        flex: 1,
                        fontSize: 13.5,
                        fontWeight: '700',
                        color: COLORS.text,
                      }}
                      numberOfLines={2}
                    >
                      {m.name}
                    </Text>
                    {hasRace ? (
                      <ChevronRight size={15} color={COLORS.textMuted} />
                    ) : null}
                  </View>
                </Card>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}

/* ---------- Main Screen ---------- */

type MonthGroup<T> = { month: string; items: T[] };

export default function CyclingHubScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    tab?: string;
    season?: string;
    category?: string;
  }>();

  const { isSpoilerHidden } = usePreferences();
  const spoilerHidden = isSpoilerHidden('cycling');

  const tabParam = readSingleParam(params.tab);
  const seasonParam = readSingleParam(params.season);
  const categoryParam = readSingleParam(params.category);

  const [activeTab, setActiveTab] = useState<CyclingTabKey>(
    () => parseTabParam(tabParam) ?? 'accueil',
  );
  const [coursesSubView, setCoursesSubView] =
    useState<CoursesSubView>('resultats');
  const [classementsSubView, setClassementsSubView] =
    useState<ClassementsSubView>('uci');

  const [selectedSeason, setSelectedSeason] = useState<number | null>(() => {
    if (!seasonParam) return null;
    const parsed = Number.parseInt(seasonParam, 10);
    return Number.isFinite(parsed) ? parsed : null;
  });
  const [seasonDropdownOpen, setSeasonDropdownOpen] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>(
    () => parseCategoryParam(categoryParam) ?? 'all',
  );
  const [calendarLimit, setCalendarLimit] = useState(CALENDAR_PAGE_SIZE);

  // UCI ranking filters & pagination
  const [rankingSearch, setRankingSearch] = useState('');
  const [frenchOnlyRanking, setFrenchOnlyRanking] = useState(false);
  const [rankingLimit, setRankingLimit] = useState(RANKING_PAGE_SIZE);

  // Sync URL search params when navigated via deep links
  useEffect(() => {
    const nextTab = parseTabParam(tabParam);
    if (nextTab) setActiveTab(nextTab);
  }, [tabParam]);

  useEffect(() => {
    const nextCategory = parseCategoryParam(categoryParam);
    if (nextCategory) setSelectedCategory(nextCategory);
  }, [categoryParam]);

  useEffect(() => {
    if (!seasonParam) return;
    const parsed = Number.parseInt(seasonParam, 10);
    if (Number.isFinite(parsed)) setSelectedSeason(parsed);
  }, [seasonParam]);

  // 1. Load available seasons
  const {
    data: availableSeasons,
    isLoading: isSeasonsLoading,
    refetch: refetchSeasons,
  } = useQuery({
    queryKey: ['cycling-seasons'],
    queryFn: fetchAllAvailableSeasons,
  });

  const seasonsList = useMemo<CyclingSeasonOption[]>(() => {
    if (availableSeasons && availableSeasons.length > 0) {
      return availableSeasons;
    }
    return [DEFAULT_SEASON_OPTION];
  }, [availableSeasons]);

  const selectedSeasonOption = useMemo<CyclingSeasonOption>(() => {
    if (selectedSeason !== null) {
      const matched = seasonsList.find((opt) => opt.season === selectedSeason);
      if (matched) return matched;
    }
    const currentOpt = seasonsList.find((opt) => opt.isCurrent);
    return currentOpt ?? seasonsList[0] ?? DEFAULT_SEASON_OPTION;
  }, [seasonsList, selectedSeason]);

  useEffect(() => {
    setCalendarLimit(CALENDAR_PAGE_SIZE);
    setRankingLimit(RANKING_PAGE_SIZE);
  }, [selectedSeasonOption.season, selectedSeasonOption.source]);

  useEffect(() => {
    setCalendarLimit(CALENDAR_PAGE_SIZE);
  }, [selectedCategory, coursesSubView]);

  useEffect(() => {
    setRankingLimit(RANKING_PAGE_SIZE);
  }, [rankingSearch, frenchOnlyRanking]);

  // 2. Load season index
  const {
    data: seasonIndex,
    isLoading: isIndexLoading,
    isRefetching: isIndexRefetching,
    refetch: refetchIndex,
  } = useQuery({
    queryKey: [
      'cycling-index',
      selectedSeasonOption.season,
      selectedSeasonOption.source,
    ],
    queryFn: () =>
      fetchSeasonIndex(
        selectedSeasonOption.season,
        selectedSeasonOption.source,
      ),
  });

  // 3. Load UCI ranking (used on Accueil Top 10 and Classements tab)
  const {
    data: rankingData,
    isLoading: isRankingLoading,
    isRefetching: isRankingRefetching,
    refetch: refetchRanking,
  } = useQuery({
    queryKey: [
      'cycling-ranking',
      selectedSeasonOption.season,
      selectedSeasonOption.source,
    ],
    queryFn: () =>
      fetchRanking({
        season: selectedSeasonOption.season,
        source: selectedSeasonOption.source,
      }),
    enabled: activeTab === 'accueil' || activeTab === 'classements',
  });

  const handleRefresh = useCallback(() => {
    void refetchSeasons();
    void refetchIndex();
    if (activeTab === 'accueil' || activeTab === 'classements') {
      void refetchRanking();
    }
  }, [activeTab, refetchIndex, refetchRanking, refetchSeasons]);

  const isRefreshing =
    isIndexRefetching ||
    ((activeTab === 'accueil' || activeTab === 'classements') &&
      isRankingRefetching);

  // Derived data from seasonIndex
  const allRaces = useMemo<CyclingRaceSummary[]>(
    () => (Array.isArray(seasonIndex?.races) ? seasonIndex.races : []),
    [seasonIndex],
  );

  const racesById = useMemo(() => {
    const map = new Map<string, CyclingRaceSummary>();
    for (const r of allRaces) {
      map.set(r.id, r);
    }
    return map;
  }, [allRaces]);

  const allUpcoming = useMemo<CyclingUpcomingRace[]>(
    () => (Array.isArray(seasonIndex?.upcoming) ? seasonIndex.upcoming : []),
    [seasonIndex],
  );

  const latestItems = useMemo<CyclingLatestItem[]>(
    () => (Array.isArray(seasonIndex?.latest) ? seasonIndex.latest : []),
    [seasonIndex],
  );

  const frenchWins = useMemo<CyclingFrenchWin[]>(() => {
    const list = Array.isArray(seasonIndex?.french_wins)
      ? seasonIndex.french_wins
      : [];
    return [...list].sort((a, b) =>
      (b.date ?? '').localeCompare(a.date ?? ''),
    );
  }, [seasonIndex]);

  const ongoingRaces = useMemo<CyclingRaceSummary[]>(
    () => allRaces.filter((race) => isRaceOngoingStatus(race.status)),
    [allRaces],
  );

  const fdjRaceIds = useMemo<Set<string>>(() => {
    const ids = new Set<string>();
    const refs = seasonIndex?.fdj_united_series?.races;
    if (Array.isArray(refs)) {
      for (const ref of refs) {
        if (ref.race_id) ids.add(ref.race_id);
      }
    }
    return ids;
  }, [seasonIndex]);

  // Accueil derived lists (no duplicate between .une hero and Derniers résultats)
  const heroOngoing = ongoingRaces[0];
  const heroLatest = heroOngoing ? undefined : latestItems[0];
  const otherOngoing = ongoingRaces.slice(1);
  const accueilLatest = useMemo(
    () => latestItems.slice(heroLatest ? 1 : 0, 6),
    [latestItems, heroLatest],
  );
  const topFrenchWins = useMemo(() => frenchWins.slice(0, 5), [frenchWins]);
  const top10Uci = useMemo(
    () => (Array.isArray(rankingData?.rows) ? rankingData.rows.slice(0, 10) : []),
    [rankingData],
  );

  // Courses tab: filtered & sorted races or upcoming, grouped by month
  const filteredResultsRaces = useMemo<CyclingRaceSummary[]>(() => {
    return allRaces
      .filter((r) =>
        matchesCategoryFilter(r.category, selectedCategory, r.id, fdjRaceIds),
      )
      .sort(
        (a, b) =>
          (b.start_date ?? '').localeCompare(a.start_date ?? '') ||
          (a.name ?? '').localeCompare(b.name ?? ''),
      );
  }, [allRaces, selectedCategory, fdjRaceIds]);

  const filteredUpcomingRaces = useMemo<CyclingUpcomingRace[]>(() => {
    return allUpcoming
      .filter((u) =>
        matchesCategoryFilter(u.category, selectedCategory, u.id, fdjRaceIds),
      )
      .sort((a, b) => (a.start_date ?? '').localeCompare(b.start_date ?? ''));
  }, [allUpcoming, selectedCategory, fdjRaceIds]);

  const groupedResultsByMonth = useMemo<MonthGroup<CyclingRaceSummary>[]>(() => {
    const visible = filteredResultsRaces.slice(0, calendarLimit);
    const groups: MonthGroup<CyclingRaceSummary>[] = [];
    for (const race of visible) {
      const month = getMonthHeader(race.start_date);
      const last = groups[groups.length - 1];
      if (!last || last.month !== month) {
        groups.push({ month, items: [race] });
      } else {
        last.items.push(race);
      }
    }
    return groups;
  }, [filteredResultsRaces, calendarLimit]);

  const groupedUpcomingByMonth = useMemo<
    MonthGroup<CyclingUpcomingRace>[]
  >(() => {
    const visible = filteredUpcomingRaces.slice(0, calendarLimit);
    const groups: MonthGroup<CyclingUpcomingRace>[] = [];
    for (const u of visible) {
      const month = getMonthHeader(u.start_date);
      const last = groups[groups.length - 1];
      if (!last || last.month !== month) {
        groups.push({ month, items: [u] });
      } else {
        last.items.push(u);
      }
    }
    return groups;
  }, [filteredUpcomingRaces, calendarLimit]);

  const activeCoursesTotal =
    coursesSubView === 'avenir'
      ? filteredUpcomingRaces.length
      : filteredResultsRaces.length;

  // Filtered UCI ranking rows
  const filteredRankingRows = useMemo<CyclingRankingRow[]>(() => {
    const rows = Array.isArray(rankingData?.rows) ? rankingData.rows : [];
    const query = normalizeText(rankingSearch);

    return rows.filter((row) => {
      if (frenchOnlyRanking && row.nationality?.toUpperCase() !== 'FRA') {
        return false;
      }
      if (!query) return true;
      const haystack = normalizeText(
        `${row.name} ${row.rider} ${row.team ?? ''} ${row.nationality ?? ''}`,
      );
      return haystack.includes(query);
    });
  }, [rankingData, rankingSearch, frenchOnlyRanking]);

  const visibleRankingRows = useMemo(
    () => filteredRankingRows.slice(0, rankingLimit),
    [filteredRankingRows, rankingLimit],
  );

  const openRace = useCallback(
    (raceId: string, stage?: number | 'final') => {
      router.push(
        buildRaceDeepLink(raceId, {
          season: selectedSeasonOption.season,
          source: selectedSeasonOption.source,
          stage,
        }) as Href,
      );
    },
    [router, selectedSeasonOption.season, selectedSeasonOption.source],
  );

  const openRider = useCallback(
    (riderId: string) => {
      router.push(
        buildRiderDeepLink(riderId, {
          season: selectedSeasonOption.season,
        }) as Href,
      );
    },
    [router, selectedSeasonOption.season],
  );

  const headerSubtitle = spoilerHidden
    ? `Saison ${selectedSeasonOption.season} • Résultats masqués`
    : `Saison ${selectedSeasonOption.season}`;

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      edges={['top', 'left', 'right']}
    >
      {/* Header */}
      <ScreenHeader
        title="Courses cyclistes"
        subtitle={headerSubtitle}
        onBack={() => router.back()}
        accentColor={ACCENT}
        bordered={false}
        rightSlot={
          spoilerHidden ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                borderRadius: RADIUS.pill,
                backgroundColor: ACCENT_SOFT,
                borderWidth: 1,
                borderColor: ACCENT,
                paddingHorizontal: 8,
                paddingVertical: 5,
              }}
            >
              <EyeOff size={12} color={ACCENT} />
            </View>
          ) : undefined
        }
      />

      {/* 3-Tab Top Navigation (Accueil | Courses | Classements) */}
      <TabsBar
        tabs={MAIN_TABS}
        activeKey={activeTab}
        onChange={setActiveTab}
        accentColor={ACCENT}
      />

      {/* Main Content */}
      <ScrollView
        contentContainerStyle={{ padding: 14, paddingBottom: 36 }}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={ACCENT}
          />
        }
      >
        {/* ================= TAB 1: ACCUEIL ================= */}
        {activeTab === 'accueil' && (
          <View style={{ gap: 18 }}>
            {isIndexLoading && !seasonIndex ? (
              <Card style={{ alignItems: 'center', paddingVertical: 36 }}>
                <ActivityIndicator size="small" color={ACCENT} />
                <Text
                  style={[
                    TABULAR_NUMS,
                    { fontSize: 12, color: COLORS.textMuted, marginTop: 10 },
                  ]}
                >
                  Chargement de la saison {selectedSeasonOption.season}…
                </Text>
              </Card>
            ) : (
              <>
                {/* Featured .une Hero Banner */}
                {(heroOngoing || heroLatest) && (
                  <FeaturedHeroBanner
                    ongoingRace={heroOngoing}
                    latestItem={heroLatest}
                    latestRaceMeta={
                      heroLatest ? racesById.get(heroLatest.race_id) : undefined
                    }
                    spoilerHidden={spoilerHidden}
                    onPress={() => {
                      if (heroOngoing) {
                        openRace(heroOngoing.id);
                      } else if (heroLatest) {
                        openRace(
                          heroLatest.race_id,
                          heroLatest.stage_number ?? 'final',
                        );
                      }
                    }}
                  />
                )}

                {/* Aussi en cours (if multiple ongoing races) */}
                {otherOngoing.length > 0 && (
                  <View>
                    <SectionHeader
                      title="Aussi en cours"
                      accentColor={ACCENT}
                      rightSlot={
                        <TouchableOpacity
                          activeOpacity={0.78}
                          onPress={() => {
                            setCoursesSubView('resultats');
                            setActiveTab('courses');
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12.5,
                              fontWeight: '600',
                              color: ACCENT,
                            }}
                          >
                            Courses →
                          </Text>
                        </TouchableOpacity>
                      }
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
                      {otherOngoing.map((race, idx) => {
                        const cat = getCategoryMeta(race.category);
                        const flag = flagCodeToEmoji(race.flag ?? race.country);
                        return (
                          <TouchableOpacity
                            key={`other-ongoing-${race.id}`}
                            activeOpacity={0.78}
                            onPress={() => openRace(race.id)}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 8,
                              paddingVertical: 10,
                              paddingHorizontal: 12,
                              borderLeftWidth: 4,
                              borderLeftColor: cat.bgHex,
                              borderTopWidth: idx === 0 ? 0 : 1,
                              borderTopColor: COLORS.borderSubtle,
                            }}
                          >
                            <Text
                              style={[
                                TABULAR_NUMS,
                                {
                                  width: 62,
                                  fontSize: 11.5,
                                  fontWeight: '600',
                                  color: COLORS.textMuted,
                                },
                              ]}
                            >
                              {formatCompactDateRange(
                                race.start_date,
                                race.end_date,
                              )}
                            </Text>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text
                                style={{
                                  fontSize: 13.5,
                                  fontWeight: '700',
                                  color: COLORS.text,
                                }}
                                numberOfLines={1}
                              >
                                {flag ? `${flag} ` : ''}
                                {race.name}
                              </Text>
                              <Text
                                style={[
                                  TABULAR_NUMS,
                                  { fontSize: 11.5, color: COLORS.textMuted },
                                ]}
                                numberOfLines={1}
                              >
                                {race.race_type === 'stage_race'
                                  ? `${race.stages_done ?? 0}${race.stages_total ? `/${race.stages_total}` : ''} étapes`
                                  : "course d'un jour"}
                                {!spoilerHidden && race.leader?.name
                                  ? ` · leader : ${race.leader.name}`
                                  : ''}
                              </Text>
                            </View>
                            <CategoryBadge
                              category={race.category}
                              uciClass={race.uci_class}
                              size="sm"
                            />
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                )}

                {/* Derniers résultats (.rcard with 4px category stripe & collapsible Résumé) */}
                <View>
                  <SectionHeader
                    title="Derniers résultats"
                    accentColor={ACCENT}
                    rightSlot={
                      <TouchableOpacity
                        activeOpacity={0.78}
                        onPress={() => {
                          setCoursesSubView('resultats');
                          setActiveTab('courses');
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 12.5,
                            fontWeight: '600',
                            color: ACCENT,
                          }}
                        >
                          Tous les résultats →
                        </Text>
                      </TouchableOpacity>
                    }
                  />

                  {accueilLatest.length === 0 ? (
                    <EmptyState
                      title="Aucun résultat récent"
                      description={`Aucun résultat disponible pour la saison ${selectedSeasonOption.season}.`}
                    />
                  ) : (
                    <View style={{ gap: 10 }}>
                      {accueilLatest.map((item, idx) => (
                        <LatestResultCard
                          key={`${item.race_id}-${item.stage_number ?? 'final'}-${idx}`}
                          item={item}
                          raceMeta={racesById.get(item.race_id)}
                          spoilerHidden={spoilerHidden}
                          onPress={() =>
                            openRace(
                              item.race_id,
                              item.stage_number ?? 'final',
                            )
                          }
                        />
                      ))}
                    </View>
                  )}
                </View>

                {/* Français à la une (Top 5 recent French wins + total count line) */}
                {topFrenchWins.length > 0 && (
                  <View>
                    <SectionHeader
                      title="Français à la une"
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
                      {topFrenchWins.map((win, idx) => (
                        <TouchableOpacity
                          key={`${win.race_id}-${win.stage_number ?? 'final'}-${win.rider}-${idx}`}
                          activeOpacity={0.78}
                          onPress={() =>
                            openRace(
                              win.race_id,
                              win.stage_number ?? 'final',
                            )
                          }
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 10,
                            paddingVertical: 9,
                            paddingHorizontal: 12,
                            borderTopWidth: idx === 0 ? 0 : 1,
                            borderTopColor: COLORS.borderSubtle,
                          }}
                        >
                          <Text
                            style={[
                              TABULAR_NUMS,
                              {
                                width: 58,
                                fontSize: 11.5,
                                fontWeight: '600',
                                color: COLORS.textMuted,
                              },
                            ]}
                          >
                            {formatShortDate(win.date)}
                          </Text>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            {spoilerHidden ? (
                              <Text
                                style={{
                                  fontSize: 12.5,
                                  color: COLORS.textMuted,
                                }}
                              >
                                Vainqueur masqué
                              </Text>
                            ) : (
                              <Text
                                style={{
                                  fontSize: 13.5,
                                  fontWeight: '700',
                                  color: COLORS.text,
                                }}
                                numberOfLines={1}
                              >
                                {win.rider}
                              </Text>
                            )}
                            <Text
                              style={{
                                fontSize: 11.5,
                                color: COLORS.textMuted,
                                marginTop: 1,
                              }}
                              numberOfLines={1}
                            >
                              {win.race_name}
                              {win.label && win.label !== 'Course'
                                ? ` · ${win.label}`
                                : ''}
                            </Text>
                          </View>
                          <View
                            style={{
                              borderRadius: RADIUS.pill,
                              backgroundColor: ACCENT_SOFT,
                              borderWidth: 1,
                              borderColor: ACCENT,
                              paddingHorizontal: 7,
                              paddingVertical: 1.5,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 10.5,
                                fontWeight: '700',
                                color: ACCENT,
                              }}
                            >
                              1er
                            </Text>
                          </View>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <Text
                      style={[
                        TABULAR_NUMS,
                        {
                          fontSize: 12,
                          color: COLORS.textMuted,
                          marginTop: 6,
                          paddingHorizontal: 2,
                        },
                      ]}
                    >
                      {frenchWins.length} victoire
                      {frenchWins.length > 1 ? 's' : ''} française
                      {frenchWins.length > 1 ? 's' : ''} en{' '}
                      {selectedSeasonOption.season}
                    </Text>
                  </View>
                )}

                {/* Classement UCI (Top 10 preview) */}
                {top10Uci.length > 0 && (
                  <View>
                    <SectionHeader
                      title="Classement UCI"
                      accentColor={ACCENT}
                      rightSlot={
                        <TouchableOpacity
                          activeOpacity={0.78}
                          onPress={() => {
                            setClassementsSubView('uci');
                            setActiveTab('classements');
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12.5,
                              fontWeight: '600',
                              color: ACCENT,
                            }}
                          >
                            Classement complet →
                          </Text>
                        </TouchableOpacity>
                      }
                    />
                    <View
                      style={{
                        borderRadius: RADIUS.card,
                        overflow: 'hidden',
                        borderWidth: 1,
                        borderColor: COLORS.border,
                        backgroundColor: COLORS.surface,
                      }}
                    >
                      <View
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 7,
                          backgroundColor: SEG_BG,
                          borderBottomWidth: 1,
                          borderBottomColor: COLORS.border,
                        }}
                      >
                        <Text
                          style={[
                            TABULAR_NUMS,
                            {
                              fontSize: 11,
                              fontWeight: '700',
                              textTransform: 'uppercase',
                              letterSpacing: 0.5,
                              color: COLORS.textMuted,
                            },
                          ]}
                        >
                          {rankingData?.name || 'Classement UCI'}
                          {rankingData?.date
                            ? ` · au ${formatFrenchDate(rankingData.date) ?? rankingData.date}`
                            : ''}
                        </Text>
                      </View>
                      {top10Uci.map((row, idx) => (
                        <RankingRowItem
                          key={`home-uci-${row.rider_id}-${row.rank}`}
                          row={row}
                          index={idx}
                          isLast={idx === top10Uci.length - 1}
                          onPress={() => openRider(row.rider_id)}
                        />
                      ))}
                    </View>
                  </View>
                )}
              </>
            )}
          </View>
        )}

        {/* ================= TAB 2: COURSES ================= */}
        {activeTab === 'courses' && (
          <View style={{ gap: 12 }}>
            {/* Segmented Pill Sub-Nav: Résultats | À venir */}
            <SegmentedPillNav<CoursesSubView>
              items={[
                { key: 'resultats', label: `Résultats (${allRaces.length})` },
                { key: 'avenir', label: `À venir (${allUpcoming.length})` },
              ]}
              activeKey={coursesSubView}
              onChange={setCoursesSubView}
            />

            {/* Collapsible Full-Width Season Selector Card */}
            <View style={{ gap: 6 }}>
              <TouchableOpacity
                activeOpacity={0.78}
                onPress={() => setSeasonDropdownOpen((prev) => !prev)}
                accessibilityRole="button"
                accessibilityLabel={`Saison ${selectedSeasonOption.season}`}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: COLORS.surface,
                  borderWidth: 1,
                  borderColor: seasonDropdownOpen ? ACCENT : COLORS.border,
                  borderRadius: RADIUS.md,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                }}
              >
                <Text
                  style={[
                    TABULAR_NUMS,
                    {
                      fontSize: 14,
                      fontWeight: '600',
                      color: COLORS.text,
                    },
                  ]}
                >
                  Saison {selectedSeasonOption.season}
                  {selectedSeasonOption.source === 'archive' ? ' (archives)' : ''}
                </Text>
                {isSeasonsLoading ? (
                  <ActivityIndicator size="small" color={ACCENT} />
                ) : seasonDropdownOpen ? (
                  <ChevronUp size={16} color={ACCENT} />
                ) : (
                  <ChevronDown size={16} color={COLORS.textMuted} />
                )}
              </TouchableOpacity>

              {seasonDropdownOpen && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 6, paddingVertical: 2 }}
                >
                  {seasonsList.map((option) => {
                    const active =
                      option.season === selectedSeasonOption.season;
                    return (
                      <TouchableOpacity
                        key={`${option.season}-${option.source}`}
                        activeOpacity={0.78}
                        onPress={() => {
                          setSelectedSeason(option.season);
                          setSeasonDropdownOpen(false);
                        }}
                        style={{
                          borderRadius: RADIUS.pill,
                          borderWidth: 1,
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          backgroundColor: active ? ACCENT : COLORS.surface,
                          borderColor: active ? ACCENT : COLORS.border,
                        }}
                      >
                        <Text
                          style={[
                            TABULAR_NUMS,
                            {
                              fontSize: 12.5,
                              fontWeight: '700',
                              color: active
                                ? COLORS.onBright
                                : COLORS.textSecondary,
                            },
                          ]}
                        >
                          {option.season}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}
            </View>

            {/* Single Horizontal Category FilterChips */}
            <View style={{ marginHorizontal: -14 }}>
              <FilterChips
                options={CATEGORY_FILTER_OPTIONS}
                activeKey={selectedCategory}
                onChange={setSelectedCategory}
                accentColor={ACCENT}
              />
            </View>

            {/* Month-Grouped Race List */}
            {isIndexLoading && !seasonIndex ? (
              <Card style={{ alignItems: 'center', paddingVertical: 36 }}>
                <ActivityIndicator size="small" color={ACCENT} />
                <Text
                  style={[
                    TABULAR_NUMS,
                    { fontSize: 12, color: COLORS.textMuted, marginTop: 10 },
                  ]}
                >
                  Chargement des courses {selectedSeasonOption.season}…
                </Text>
              </Card>
            ) : activeCoursesTotal === 0 ? (
              <EmptyState
                title="Aucune course trouvée"
                description={
                  selectedCategory !== 'all'
                    ? 'Aucune course dans cette catégorie.'
                    : coursesSubView === 'avenir'
                      ? 'Aucune course à venir dans le calendrier.'
                      : 'Aucune course courue pour cette saison.'
                }
              />
            ) : coursesSubView === 'resultats' ? (
              <View style={{ gap: 6 }}>
                {groupedResultsByMonth.map((group) => (
                  <View key={group.month} style={{ gap: 6 }}>
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.7,
                        color: COLORS.textMuted,
                        marginTop: 8,
                        marginBottom: 2,
                      }}
                    >
                      {group.month}
                    </Text>
                    {group.items.map((race) => (
                      <RaceCard
                        key={`res-${race.id}`}
                        race={race}
                        spoilerHidden={spoilerHidden}
                        highlighted={isRaceOngoingStatus(race.status)}
                        onPress={() => openRace(race.id)}
                      />
                    ))}
                  </View>
                ))}

                {filteredResultsRaces.length > calendarLimit && (
                  <TouchableOpacity
                    activeOpacity={0.78}
                    onPress={() =>
                      setCalendarLimit((prev) => prev + CALENDAR_PAGE_SIZE)
                    }
                    style={{
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: RADIUS.tile,
                      backgroundColor: COLORS.surface,
                      borderWidth: 1,
                      borderColor: COLORS.border,
                      paddingVertical: 11,
                      marginTop: 6,
                    }}
                  >
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 13, fontWeight: '700', color: ACCENT },
                      ]}
                    >
                      Afficher plus ({filteredResultsRaces.length - calendarLimit}{' '}
                      restantes)
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              <View style={{ gap: 6 }}>
                {groupedUpcomingByMonth.map((group) => (
                  <View key={group.month} style={{ gap: 6 }}>
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.7,
                        color: COLORS.textMuted,
                        marginTop: 8,
                        marginBottom: 2,
                      }}
                    >
                      {group.month}
                    </Text>
                    {group.items.map((u, idx) => (
                      <UpcomingRaceRow
                        key={`up-${u.id ?? u.name}-${idx}`}
                        race={u}
                      />
                    ))}
                  </View>
                ))}

                {filteredUpcomingRaces.length > calendarLimit && (
                  <TouchableOpacity
                    activeOpacity={0.78}
                    onPress={() =>
                      setCalendarLimit((prev) => prev + CALENDAR_PAGE_SIZE)
                    }
                    style={{
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: RADIUS.tile,
                      backgroundColor: COLORS.surface,
                      borderWidth: 1,
                      borderColor: COLORS.border,
                      paddingVertical: 11,
                      marginTop: 6,
                    }}
                  >
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 13, fontWeight: '700', color: ACCENT },
                      ]}
                    >
                      Afficher plus (
                      {filteredUpcomingRaces.length - calendarLimit} restantes)
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>
        )}

        {/* ================= TAB 3: CLASSEMENTS ================= */}
        {activeTab === 'classements' && (
          <View style={{ gap: 12 }}>
            {/* Segmented Pill Sub-Nav: UCI | FDJ United Series */}
            <SegmentedPillNav<ClassementsSubView>
              items={[
                { key: 'uci', label: 'UCI' },
                { key: 'fdj', label: 'FDJ United Series' },
              ]}
              activeKey={classementsSubView}
              onChange={setClassementsSubView}
            />

            {classementsSubView === 'fdj' ? (
              <FdjUnitedSeriesView
                data={seasonIndex?.fdj_united_series}
                racesById={racesById}
                onOpenRace={(raceId) => openRace(raceId)}
              />
            ) : isRankingLoading && !rankingData ? (
              <Card style={{ alignItems: 'center', paddingVertical: 36 }}>
                <ActivityIndicator size="small" color={ACCENT} />
                <Text
                  style={{ fontSize: 12, color: COLORS.textMuted, marginTop: 10 }}
                >
                  Chargement du classement UCI…
                </Text>
              </Card>
            ) : (
              <View
                style={{
                  borderRadius: RADIUS.card,
                  overflow: 'hidden',
                  borderWidth: 1,
                  borderColor: COLORS.border,
                  backgroundColor: COLORS.surface,
                }}
              >
                {/* Header strip */}
                <View
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    backgroundColor: SEG_BG,
                    borderBottomWidth: 1,
                    borderBottomColor: COLORS.border,
                  }}
                >
                  <Text
                    style={[
                      TABULAR_NUMS,
                      {
                        fontSize: 11,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.5,
                        color: COLORS.textMuted,
                      },
                    ]}
                  >
                    {rankingData?.name ||
                      `Classement UCI ${selectedSeasonOption.season}`}
                    {rankingData?.date
                      ? ` · au ${formatFrenchDate(rankingData.date) ?? rankingData.date}`
                      : ''}
                  </Text>
                </View>

                {/* Search + Français seulement switch & count */}
                <View
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    gap: 8,
                    borderBottomWidth: 1,
                    borderBottomColor: COLORS.border,
                  }}
                >
                  <SearchInputBar
                    value={rankingSearch}
                    onChangeText={setRankingSearch}
                    placeholder="Coureur, équipe, pays…"
                  />
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <ToggleSwitch
                      label="Français seulement"
                      value={frenchOnlyRanking}
                      onToggle={() => setFrenchOnlyRanking((prev) => !prev)}
                    />
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 12, color: COLORS.textMuted },
                      ]}
                    >
                      {filteredRankingRows.length} coureur
                      {filteredRankingRows.length > 1 ? 's' : ''}
                    </Text>
                  </View>
                </View>

                {/* Rows */}
                {visibleRankingRows.length === 0 ? (
                  <View style={{ padding: 24, alignItems: 'center' }}>
                    <Text style={{ fontSize: 13, color: COLORS.textMuted }}>
                      {rankingSearch || frenchOnlyRanking
                        ? 'Aucun coureur ne correspond à vos filtres.'
                        : `Aucun classement UCI disponible pour la saison ${selectedSeasonOption.season}.`}
                    </Text>
                  </View>
                ) : (
                  <>
                    {visibleRankingRows.map((row, idx) => (
                      <RankingRowItem
                        key={`${row.rider_id}-${row.rank}`}
                        row={row}
                        index={idx}
                        isLast={idx === visibleRankingRows.length - 1}
                        onPress={() => openRider(row.rider_id)}
                      />
                    ))}

                    {filteredRankingRows.length > visibleRankingRows.length && (
                      <TouchableOpacity
                        activeOpacity={0.78}
                        onPress={() =>
                          setRankingLimit((prev) => prev + RANKING_PAGE_SIZE)
                        }
                        style={{
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderTopWidth: 1,
                          borderTopColor: COLORS.border,
                          paddingVertical: 11,
                        }}
                      >
                        <Text
                          style={[
                            TABULAR_NUMS,
                            {
                              fontSize: 13,
                              fontWeight: '700',
                              color: ACCENT,
                            },
                          ]}
                        >
                          Afficher plus (
                          {filteredRankingRows.length -
                            visibleRankingRows.length}{' '}
                          restants)
                        </Text>
                      </TouchableOpacity>
                    )}
                  </>
                )}
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
