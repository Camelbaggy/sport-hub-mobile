import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  EyeOff,
  Search,
  Sparkles,
  Trophy,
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
  Badge,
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

const ACCENT = COLORS.cycling;
const CALENDAR_PAGE_SIZE = 40;
const RANKING_PAGE_SIZE = 50;

type CyclingTabKey = 'latest' | 'calendar' | 'french_wins' | 'ranking';
type CategoryFilter = 'all' | CyclingCategory;
type StatusFilter = 'all' | 'ongoing' | 'finished' | 'upcoming';

const MAIN_TABS: TabBarItem<CyclingTabKey>[] = [
  { key: 'latest', label: 'Dernières' },
  { key: 'calendar', label: 'Calendrier' },
  { key: 'french_wins', label: 'Victoires FR' },
  { key: 'ranking', label: 'UCI' },
];

const CATEGORY_FILTER_OPTIONS: FilterChipOption<CategoryFilter>[] = [
  { key: 'all', label: 'Tous', accentColor: ACCENT },
  ...CYCLING_CATEGORIES.map((cat) => ({
    key: cat as CategoryFilter,
    label: cat,
    accentColor: getCategoryMeta(cat).bgHex,
  })),
];

const STATUS_FILTER_OPTIONS: FilterChipOption<StatusFilter>[] = [
  { key: 'all', label: 'Toutes' },
  { key: 'ongoing', label: 'En cours', accentColor: COLORS.live },
  { key: 'finished', label: 'Terminées' },
  { key: 'upcoming', label: 'À venir', accentColor: COLORS.primary },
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
  if (
    value === 'latest' ||
    value === 'calendar' ||
    value === 'french_wins' ||
    value === 'ranking'
  ) {
    return value;
  }
  return null;
}

function parseCategoryParam(value?: string): CategoryFilter | null {
  if (!value) {
    return null;
  }
  if (value.toLowerCase() === 'all') {
    return 'all';
  }
  const exact = CYCLING_CATEGORIES.find(
    (cat) => cat.toLowerCase() === value.toLowerCase(),
  );
  return exact ?? null;
}

function parseIsoDate(iso?: string): { year: number; month: number; day: number } | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function formatFrenchDate(iso?: string): string | null {
  const parsed = parseIsoDate(iso);
  if (!parsed) {
    return iso ?? null;
  }
  return `${parsed.day} ${FRENCH_MONTHS_SHORT[parsed.month - 1]} ${parsed.year}`;
}

function formatDateRange(startDate?: string, endDate?: string): string | null {
  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);

  if (!start && !end) {
    return startDate ?? endDate ?? null;
  }
  if (
    start &&
    (!end ||
      (start.year === end.year &&
        start.month === end.month &&
        start.day === end.day))
  ) {
    return `${start.day} ${FRENCH_MONTHS_SHORT[start.month - 1]} ${start.year}`;
  }
  if (!start && end) {
    return `${end.day} ${FRENCH_MONTHS_SHORT[end.month - 1]} ${end.year}`;
  }
  if (start && end) {
    if (start.year === end.year && start.month === end.month) {
      return `${start.day}–${end.day} ${FRENCH_MONTHS_SHORT[start.month - 1]} ${start.year}`;
    }
    if (start.year === end.year) {
      return `${start.day} ${FRENCH_MONTHS_SHORT[start.month - 1]} – ${end.day} ${FRENCH_MONTHS_SHORT[end.month - 1]} ${start.year}`;
    }
    return `${start.day} ${FRENCH_MONTHS_SHORT[start.month - 1]} ${start.year} – ${end.day} ${FRENCH_MONTHS_SHORT[end.month - 1]} ${end.year}`;
  }
  return null;
}

function isRaceOngoingStatus(status?: string): boolean {
  const normalized = (status ?? '').toLowerCase();
  return (
    normalized === 'in_progress' ||
    normalized === 'ongoing' ||
    normalized === 'live'
  );
}

function isRaceUpcomingStatus(status?: string): boolean {
  return (status ?? '').toLowerCase() === 'upcoming';
}

function matchesCategoryFilter(
  category: string | undefined,
  filter: CategoryFilter,
  raceId?: string,
  fdjRaceIds?: ReadonlySet<string>,
): boolean {
  if (filter === 'all') {
    return true;
  }
  if (filter === 'FDJ' && raceId && fdjRaceIds?.has(raceId)) {
    return true;
  }
  if (!category) {
    return false;
  }
  if (category === filter) {
    return true;
  }
  const meta = getCategoryMeta(category);
  return meta.key === filter;
}

function formatPoints(points: number): string {
  if (!Number.isFinite(points)) {
    return '—';
  }
  const rounded = Math.round(points);
  if (Math.abs(points - rounded) < 0.05) {
    return String(rounded);
  }
  return points.toFixed(1);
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

interface SearchInputBarProps {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
}

function SearchInputBar({
  value,
  onChangeText,
  placeholder,
}: SearchInputBarProps) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
        borderRadius: RADIUS.tile,
        paddingHorizontal: 12,
        paddingVertical: 9,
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
        <Pressable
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
        </Pressable>
      )}
    </View>
  );
}

interface FdjStandingsCardProps {
  data: FdjUnitedSeriesPayload;
  expanded: boolean;
  collapsible: boolean;
  onToggle?: () => void;
}

function FdjStandingsCard({
  data,
  expanded,
  collapsible,
  onToggle,
}: FdjStandingsCardProps) {
  const rows = (data.individual ?? []).slice(0, 5);
  if (rows.length === 0) {
    return null;
  }

  return (
    <Card accentColor="#2563EB" compact>
      <Pressable
        onPress={collapsible ? onToggle : undefined}
        disabled={!collapsible}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <View style={{ flex: 1, marginRight: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <CategoryBadge category="FDJ" size="sm" />
            <Text style={{ fontSize: 14, fontWeight: '700', color: COLORS.text }}>
              FDJ United Series
            </Text>
          </View>
          <Text
            style={[
              TABULAR_NUMS,
              { fontSize: 11.5, color: COLORS.textMuted, marginTop: 4 },
            ]}
          >
            Classement individuel — Top {rows.length}
            {data.updated
              ? ` • MAJ ${formatFrenchDate(data.updated) ?? data.updated}`
              : ''}
          </Text>
        </View>
        {collapsible && (
          <View
            style={{
              width: 30,
              height: 30,
              borderRadius: RADIUS.sm,
              backgroundColor: COLORS.surfaceElevated,
              borderWidth: 1,
              borderColor: COLORS.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {expanded ? (
              <ChevronUp size={15} color={COLORS.french} />
            ) : (
              <ChevronDown size={15} color={COLORS.french} />
            )}
          </View>
        )}
      </Pressable>

      {expanded && (
        <View
          style={{
            marginTop: 10,
            paddingTop: 8,
            borderTopWidth: 1,
            borderTopColor: COLORS.borderSubtle,
            gap: 7,
          }}
        >
          {rows.map((row) => (
            <View
              key={`${row.rank}-${row.rider}`}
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
                  flex: 1,
                  marginRight: 10,
                  minWidth: 0,
                  gap: 8,
                }}
              >
                <View style={{ width: 24, alignItems: 'center' }}>
                  <MedalRankPill rank={row.rank} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={{
                      fontSize: 12.5,
                      fontWeight: '700',
                      color: COLORS.text,
                    }}
                    numberOfLines={1}
                  >
                    {row.rider}
                  </Text>
                  {row.team ? (
                    <Text
                      style={{ fontSize: 11, color: COLORS.textMuted }}
                      numberOfLines={1}
                    >
                      {row.team}
                    </Text>
                  ) : null}
                </View>
              </View>
              <View
                style={{
                  borderRadius: 6,
                  backgroundColor: COLORS.surfaceElevated,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                }}
              >
                <Text
                  style={[
                    TABULAR_NUMS,
                    { fontSize: 11.5, fontWeight: '700', color: COLORS.french },
                  ]}
                >
                  {formatPoints(row.points)} pts
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

interface UpcomingRaceCardProps {
  race: CyclingUpcomingRace;
}

function UpcomingRaceCard({ race }: UpcomingRaceCardProps) {
  const catMeta = getCategoryMeta(race.category);
  const flagEmoji = flagCodeToEmoji(race.flag ?? race.country);
  const dateLabel = formatDateRange(race.start_date, race.end_date);

  return (
    <Card
      accentColor={catMeta.bgHex}
      compact
      style={{
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: RADIUS.tile,
        opacity: 0.92,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 7,
            flex: 1,
            minWidth: 0,
          }}
        >
          {flagEmoji ? <Text style={{ fontSize: 16 }}>{flagEmoji}</Text> : null}
          <Text
            style={{
              fontSize: 14.5,
              fontWeight: '700',
              color: COLORS.text,
              flex: 1,
              letterSpacing: -0.1,
            }}
            numberOfLines={2}
          >
            {race.name}
          </Text>
        </View>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            flexShrink: 0,
          }}
        >
          <CategoryBadge
            category={race.category}
            uciClass={race.uci_class}
            size="sm"
          />
          <Badge variant="upcoming" label="À venir" />
        </View>
      </View>

      {dateLabel ? (
        <View
          style={{
            marginTop: 7,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <Calendar size={12} color={COLORS.textMuted} />
          <Text
            style={[TABULAR_NUMS, { fontSize: 12, color: COLORS.textMuted }]}
          >
            {dateLabel}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

interface LatestResultCardProps {
  item: CyclingLatestItem;
  spoilerHidden: boolean;
  onPress: () => void;
}

function LatestResultCard({
  item,
  spoilerHidden,
  onPress,
}: LatestResultCardProps) {
  const dateLabel = formatFrenchDate(item.date);
  const stageLabel =
    item.label?.trim() ||
    (item.stage_number != null ? formatStageChip(item.stage_number) : null);

  const winner = item.winner;
  const winnerFlag = winner
    ? flagCodeToEmoji(winner.flag ?? winner.nationality)
    : '';
  const bestFrench = item.best_french;

  const spoilerResultText = (() => {
    const parts: string[] = [];
    if (winner?.name) {
      parts.push(
        `Vainqueur : ${winnerFlag ? `${winnerFlag} ` : ''}${winner.name}`,
      );
    }
    if (bestFrench?.rider?.name) {
      parts.push(
        `Meilleur FR : ${bestFrench.rider.name} (${formatRank(bestFrench.rank)})`,
      );
    }
    return parts.join(' • ');
  })();

  return (
    <Card
      onPress={onPress}
      accentColor={ACCENT}
      compact
      style={{
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: RADIUS.tile,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={{
              fontSize: 14.5,
              fontWeight: '700',
              color: COLORS.text,
              letterSpacing: -0.1,
            }}
            numberOfLines={2}
          >
            {item.race_name}
          </Text>
          <View
            style={{
              marginTop: 5,
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 7,
            }}
          >
            {stageLabel ? (
              <View
                style={{
                  borderRadius: 6,
                  backgroundColor: COLORS.warnSoft,
                  borderWidth: 1,
                  borderColor: 'rgba(245, 158, 11, 0.38)',
                  paddingHorizontal: 7,
                  paddingVertical: 2,
                }}
              >
                <Text
                  style={[
                    TABULAR_NUMS,
                    { fontSize: 11, fontWeight: '700', color: COLORS.warnText },
                  ]}
                >
                  {stageLabel}
                </Text>
              </View>
            ) : null}
            {dateLabel ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Calendar size={12} color={COLORS.textMuted} />
                <Text
                  style={[
                    TABULAR_NUMS,
                    { fontSize: 11.5, color: COLORS.textMuted },
                  ]}
                >
                  {dateLabel}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
        <ChevronRight size={17} color={COLORS.placeholder} />
      </View>

      {(winner?.name || bestFrench?.rider?.name) && (
        <View
          style={{
            marginTop: 9,
            paddingTop: 8,
            borderTopWidth: 1,
            borderTopColor: COLORS.borderSubtle,
          }}
        >
          {spoilerHidden ? (
            <SpoilerText
              value={spoilerResultText}
              hidden={true}
              placeholder="Résultat masqué — toucher pour révéler"
              className="text-xs"
            />
          ) : (
            <View style={{ gap: 5 }}>
              {winner?.name ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Trophy size={12.5} color={ACCENT} />
                  <Text style={{ fontSize: 12, color: COLORS.textMuted }}>
                    Vainqueur :
                  </Text>
                  {winnerFlag ? (
                    <Text style={{ fontSize: 12 }}>{winnerFlag}</Text>
                  ) : null}
                  <Text
                    style={{
                      fontSize: 12.5,
                      fontWeight: '700',
                      color: COLORS.text,
                      flex: 1,
                    }}
                    numberOfLines={1}
                  >
                    {winner.name}
                  </Text>
                </View>
              ) : null}

              {bestFrench?.rider?.name ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View
                    style={{
                      borderRadius: 4,
                      backgroundColor: COLORS.frenchSoft,
                      borderWidth: 1,
                      borderColor: 'rgba(96, 165, 250, 0.38)',
                      paddingHorizontal: 5,
                      paddingVertical: 1,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 9.5,
                        fontWeight: '800',
                        color: COLORS.french,
                      }}
                    >
                      FR
                    </Text>
                  </View>
                  <Text
                    style={[
                      TABULAR_NUMS,
                      { fontSize: 12, color: COLORS.textSecondary, flex: 1 },
                    ]}
                    numberOfLines={1}
                  >
                    Meilleur FR :{' '}
                    <Text style={{ fontWeight: '700', color: COLORS.text }}>
                      {bestFrench.rider.name}
                    </Text>{' '}
                    ({formatRank(bestFrench.rank)})
                  </Text>
                </View>
              ) : null}
            </View>
          )}
        </View>
      )}

      {!spoilerHidden && item.ai_summary ? (
        <View
          style={{
            marginTop: 8,
            paddingTop: 7,
            borderTopWidth: 1,
            borderTopColor: COLORS.borderSubtle,
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: 6,
          }}
        >
          <Sparkles size={12} color={COLORS.warnText} style={{ marginTop: 2 }} />
          <Text
            style={{
              fontSize: 12,
              color: COLORS.textMuted,
              lineHeight: 17,
              flex: 1,
            }}
            numberOfLines={2}
          >
            {item.ai_summary}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

interface FrenchWinCardProps {
  win: CyclingFrenchWin;
  spoilerHidden: boolean;
  onPressRider?: () => void;
  onPressRace: () => void;
}

function FrenchWinCard({
  win,
  spoilerHidden,
  onPressRider,
  onPressRace,
}: FrenchWinCardProps) {
  const dateLabel = formatFrenchDate(win.date);
  const stageLabel =
    win.label?.trim() ||
    (win.stage_number != null ? formatStageChip(win.stage_number) : null);

  return (
    <Card
      accentColor={COLORS.french}
      highlightFrench
      compact
      style={{
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: RADIUS.tile,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          marginBottom: 6,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={{ fontSize: 15 }}>🇫🇷</Text>
          {dateLabel ? (
            <Text
              style={[TABULAR_NUMS, { fontSize: 11.5, color: COLORS.textMuted }]}
            >
              {dateLabel}
            </Text>
          ) : null}
        </View>
        {stageLabel ? (
          <View
            style={{
              borderRadius: 6,
              backgroundColor: COLORS.warnSoft,
              borderWidth: 1,
              borderColor: 'rgba(245, 158, 11, 0.38)',
              paddingHorizontal: 7,
              paddingVertical: 2,
            }}
          >
            <Text
              style={[
                TABULAR_NUMS,
                { fontSize: 11, fontWeight: '700', color: COLORS.warnText },
              ]}
            >
              {stageLabel}
            </Text>
          </View>
        ) : null}
      </View>

      {spoilerHidden ? (
        <View style={{ marginBottom: 8 }}>
          <SpoilerText
            value={`Vainqueur : ${win.rider}`}
            hidden={true}
            placeholder="Vainqueur masqué — toucher pour révéler"
            className="text-xs"
          />
        </View>
      ) : onPressRider ? (
        <Pressable
          onPress={onPressRider}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingVertical: 3,
            marginBottom: 6,
            opacity: pressed ? 0.75 : 1,
          })}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 7,
              flex: 1,
              minWidth: 0,
            }}
          >
            <Trophy size={14} color={ACCENT} />
            <Text
              style={{
                fontSize: 15,
                fontWeight: '700',
                color: COLORS.warnText,
                flex: 1,
              }}
              numberOfLines={1}
            >
              {win.rider}
            </Text>
          </View>
          <ChevronRight size={15} color={ACCENT} />
        </Pressable>
      ) : (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 7,
            paddingVertical: 3,
            marginBottom: 6,
          }}
        >
          <Trophy size={14} color={ACCENT} />
          <Text
            style={{
              fontSize: 15,
              fontWeight: '700',
              color: COLORS.text,
              flex: 1,
            }}
            numberOfLines={1}
          >
            {win.rider}
          </Text>
        </View>
      )}

      <Pressable
        onPress={onPressRace}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingTop: 7,
          borderTopWidth: 1,
          borderTopColor: COLORS.borderSubtle,
          opacity: pressed ? 0.75 : 1,
        })}
      >
        <Text
          style={{
            fontSize: 12.5,
            fontWeight: '600',
            color: COLORS.textSecondary,
            flex: 1,
            marginRight: 8,
          }}
          numberOfLines={2}
        >
          {win.race_name}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Text style={{ fontSize: 11, fontWeight: '600', color: COLORS.textMuted }}>
            Course
          </Text>
          <ChevronRight size={14} color={COLORS.textMuted} />
        </View>
      </Pressable>
    </Card>
  );
}

interface RankingRowItemProps {
  row: CyclingRankingRow;
  index: number;
  isLast: boolean;
  onPress: () => void;
}

function RankingRowItem({ row, index, isLast, onPress }: RankingRowItemProps) {
  const flag = flagCodeToEmoji(row.nationality);
  const displayName = row.name || row.rider;
  const isFrench = row.nationality?.toUpperCase() === 'FRA';

  const delta =
    row.previous_rank != null && row.previous_rank > 0
      ? row.previous_rank - row.rank
      : null;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 9,
        backgroundColor: pressed
          ? COLORS.surfaceHover
          : isFrench
            ? COLORS.frenchSoft
            : index % 2 === 1
              ? COLORS.zebra
              : 'transparent',
        borderLeftWidth: isFrench ? 3 : 0,
        borderLeftColor: isFrench ? COLORS.french : 'transparent',
        paddingLeft: isFrench ? 7 : 10,
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: COLORS.borderSubtle,
      })}
    >
      {/* Rank Medal + Delta */}
      <View style={{ width: 44, alignItems: 'center', marginRight: 6 }}>
        <MedalRankPill rank={row.rank} />
        {delta !== null ? (
          delta > 0 ? (
            <Text
              style={[
                TABULAR_NUMS,
                {
                  fontSize: 10,
                  fontWeight: '700',
                  color: COLORS.winText,
                  marginTop: 2,
                },
              ]}
            >
              ▲{delta}
            </Text>
          ) : delta < 0 ? (
            <Text
              style={[
                TABULAR_NUMS,
                {
                  fontSize: 10,
                  fontWeight: '700',
                  color: COLORS.lossText,
                  marginTop: 2,
                },
              ]}
            >
              ▼{Math.abs(delta)}
            </Text>
          ) : (
            <Text
              style={[
                TABULAR_NUMS,
                { fontSize: 10, color: COLORS.placeholder, marginTop: 2 },
              ]}
            >
              —
            </Text>
          )
        ) : (
          <Text
            style={[
              TABULAR_NUMS,
              { fontSize: 10, color: COLORS.placeholder, marginTop: 2 },
            ]}
          >
            —
          </Text>
        )}
      </View>

      {/* Flag */}
      <Text style={{ fontSize: 15, marginRight: 8 }}>{flag}</Text>

      {/* Rider + Team */}
      <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Text
            style={{
              fontSize: 13.5,
              fontWeight: row.rank <= 3 ? '700' : '600',
              color: COLORS.text,
              flexShrink: 1,
            }}
            numberOfLines={1}
          >
            {displayName}
          </Text>
          {isFrench ? (
            <View
              style={{
                borderRadius: 4,
                backgroundColor: COLORS.frenchSoft,
                borderWidth: 1,
                borderColor: 'rgba(96, 165, 250, 0.38)',
                paddingHorizontal: 4,
                paddingVertical: 0.5,
              }}
            >
              <Text
                style={{ fontSize: 9, fontWeight: '800', color: COLORS.french }}
              >
                FR
              </Text>
            </View>
          ) : null}
        </View>
        {row.team ? (
          <Text
            style={{ fontSize: 11.5, color: COLORS.textMuted, marginTop: 1 }}
            numberOfLines={1}
          >
            {row.team}
          </Text>
        ) : null}
      </View>

      {/* Points */}
      <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
        <Text
          style={[
            TABULAR_NUMS,
            { fontSize: 13.5, fontWeight: '800', color: COLORS.warnText },
          ]}
        >
          {formatPoints(row.points)}
        </Text>
        <Text style={{ fontSize: 10, color: COLORS.textMuted }}>pts</Text>
      </View>
    </Pressable>
  );
}

type CalendarDisplayItem =
  | { kind: 'race'; key: string; race: CyclingRaceSummary }
  | { kind: 'upcoming'; key: string; upcoming: CyclingUpcomingRace };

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
    () => parseTabParam(tabParam) ?? 'latest',
  );
  const [selectedSeason, setSelectedSeason] = useState<number | null>(() => {
    if (!seasonParam) return null;
    const parsed = Number.parseInt(seasonParam, 10);
    return Number.isFinite(parsed) ? parsed : null;
  });

  // Calendar filters & pagination
  const [calendarSearch, setCalendarSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>(
    () => parseCategoryParam(categoryParam) ?? 'all',
  );
  const [selectedStatus, setSelectedStatus] = useState<StatusFilter>('all');
  const [fdjExpanded, setFdjExpanded] = useState(false);
  const [calendarLimit, setCalendarLimit] = useState(CALENDAR_PAGE_SIZE);

  // French wins filter
  const [frenchWinsSearch, setFrenchWinsSearch] = useState('');

  // UCI ranking filters & pagination
  const [rankingSearch, setRankingSearch] = useState('');
  const [frenchOnlyRanking, setFrenchOnlyRanking] = useState(false);
  const [rankingLimit, setRankingLimit] = useState(RANKING_PAGE_SIZE);

  // Sync URL search params when navigated via deep links
  useEffect(() => {
    const nextTab = parseTabParam(tabParam);
    if (nextTab) {
      setActiveTab(nextTab);
    }
  }, [tabParam]);

  useEffect(() => {
    const nextCategory = parseCategoryParam(categoryParam);
    if (nextCategory) {
      setSelectedCategory(nextCategory);
    }
  }, [categoryParam]);

  useEffect(() => {
    if (!seasonParam) return;
    const parsed = Number.parseInt(seasonParam, 10);
    if (Number.isFinite(parsed)) {
      setSelectedSeason(parsed);
    }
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
      if (matched) {
        return matched;
      }
    }
    const currentOpt = seasonsList.find((opt) => opt.isCurrent);
    return currentOpt ?? seasonsList[0] ?? DEFAULT_SEASON_OPTION;
  }, [seasonsList, selectedSeason]);

  // Reset pagination when season or filters change
  useEffect(() => {
    setCalendarLimit(CALENDAR_PAGE_SIZE);
    setRankingLimit(RANKING_PAGE_SIZE);
  }, [selectedSeasonOption.season, selectedSeasonOption.source]);

  useEffect(() => {
    setCalendarLimit(CALENDAR_PAGE_SIZE);
  }, [calendarSearch, selectedCategory, selectedStatus]);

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

  // 3. Load UCI ranking (enabled when on UCI tab)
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
    enabled: activeTab === 'ranking',
  });

  const handleRefresh = useCallback(() => {
    void refetchSeasons();
    void refetchIndex();
    if (activeTab === 'ranking') {
      void refetchRanking();
    }
  }, [activeTab, refetchIndex, refetchRanking, refetchSeasons]);

  const isRefreshing =
    isIndexRefetching || (activeTab === 'ranking' && isRankingRefetching);

  // Derived data from seasonIndex
  const allRaces = useMemo<CyclingRaceSummary[]>(
    () => (Array.isArray(seasonIndex?.races) ? seasonIndex.races : []),
    [seasonIndex],
  );

  const allUpcoming = useMemo<CyclingUpcomingRace[]>(
    () => (Array.isArray(seasonIndex?.upcoming) ? seasonIndex.upcoming : []),
    [seasonIndex],
  );

  const latestItems = useMemo<CyclingLatestItem[]>(
    () => (Array.isArray(seasonIndex?.latest) ? seasonIndex.latest : []),
    [seasonIndex],
  );

  const frenchWins = useMemo<CyclingFrenchWin[]>(
    () =>
      Array.isArray(seasonIndex?.french_wins) ? seasonIndex.french_wins : [],
    [seasonIndex],
  );

  const ongoingRaces = useMemo<CyclingRaceSummary[]>(
    () => allRaces.filter((race) => isRaceOngoingStatus(race.status)),
    [allRaces],
  );

  const fdjRaceIds = useMemo<Set<string>>(() => {
    const ids = new Set<string>();
    const refs = seasonIndex?.fdj_united_series?.races;
    if (Array.isArray(refs)) {
      for (const ref of refs) {
        if (ref.race_id) {
          ids.add(ref.race_id);
        }
      }
    }
    return ids;
  }, [seasonIndex]);

  // Filtered calendar items
  const filteredCalendarItems = useMemo<CalendarDisplayItem[]>(() => {
    const query = normalizeText(calendarSearch);
    const items: CalendarDisplayItem[] = [];

    const includeRaces = selectedStatus !== 'upcoming';
    const includeUpcomingRacesFromRaces =
      selectedStatus === 'all' || selectedStatus === 'upcoming';

    for (const race of allRaces) {
      const ongoing = isRaceOngoingStatus(race.status);
      const upcoming = isRaceUpcomingStatus(race.status);

      if (selectedStatus === 'ongoing' && !ongoing) continue;
      if (selectedStatus === 'finished' && (ongoing || upcoming)) continue;
      if (selectedStatus === 'upcoming' && !upcoming) continue;
      if (!includeRaces && !includeUpcomingRacesFromRaces) continue;

      if (
        !matchesCategoryFilter(
          race.category,
          selectedCategory,
          race.id,
          fdjRaceIds,
        )
      ) {
        continue;
      }

      if (query) {
        const haystack = normalizeText(
          `${race.name} ${race.country ?? ''} ${race.uci_class ?? ''} ${race.winner?.name ?? ''} ${race.leader?.name ?? ''}`,
        );
        if (!haystack.includes(query)) {
          continue;
        }
      }

      items.push({ kind: 'race', key: `race-${race.id}`, race });
    }

    if (selectedStatus === 'all' || selectedStatus === 'upcoming') {
      allUpcoming.forEach((upcoming, idx) => {
        if (
          !matchesCategoryFilter(
            upcoming.category,
            selectedCategory,
            upcoming.id,
            fdjRaceIds,
          )
        ) {
          return;
        }

        if (query) {
          const haystack = normalizeText(
            `${upcoming.name} ${upcoming.country ?? ''} ${upcoming.uci_class ?? ''}`,
          );
          if (!haystack.includes(query)) {
            return;
          }
        }

        items.push({
          kind: 'upcoming',
          key: `upcoming-${upcoming.id ?? upcoming.name}-${idx}`,
          upcoming,
        });
      });
    }

    return items;
  }, [
    allRaces,
    allUpcoming,
    calendarSearch,
    fdjRaceIds,
    selectedCategory,
    selectedStatus,
  ]);

  const visibleCalendarItems = useMemo(
    () => filteredCalendarItems.slice(0, calendarLimit),
    [filteredCalendarItems, calendarLimit],
  );

  // Filtered French wins
  const filteredFrenchWins = useMemo<CyclingFrenchWin[]>(() => {
    const query = normalizeText(frenchWinsSearch);
    if (!query) {
      return frenchWins;
    }
    return frenchWins.filter((win) => {
      const haystack = normalizeText(
        `${win.rider} ${win.race_name} ${win.label ?? ''}`,
      );
      return haystack.includes(query);
    });
  }, [frenchWins, frenchWinsSearch]);

  // Filtered UCI ranking rows
  const filteredRankingRows = useMemo<CyclingRankingRow[]>(() => {
    const rows = Array.isArray(rankingData?.rows) ? rankingData.rows : [];
    const query = normalizeText(rankingSearch);

    return rows.filter((row) => {
      if (frenchOnlyRanking && row.nationality?.toUpperCase() !== 'FRA') {
        return false;
      }
      if (!query) {
        return true;
      }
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

  // Header subtitle
  const totalSeasonRaces =
    allRaces.length + allUpcoming.length ||
    selectedSeasonOption.racesCount ||
    0;

  const headerSubtitle = spoilerHidden
    ? `Saison ${selectedSeasonOption.season} • Résultats masqués`
    : totalSeasonRaces > 0
      ? `Saison ${selectedSeasonOption.season} • ${totalSeasonRaces} course${totalSeasonRaces > 1 ? 's' : ''}`
      : `Saison ${selectedSeasonOption.season}`;

  const hasFdjStandings = Boolean(
    seasonIndex?.fdj_united_series?.individual &&
      seasonIndex.fdj_united_series.individual.length > 0,
  );

  const [seasonPickerOpen, setSeasonPickerOpen] = useState(false);

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      edges={['top', 'left', 'right']}
    >
      {/* Compact Header with Season Selector Pill on right */}
      <ScreenHeader
        title="Cyclisme"
        subtitle={headerSubtitle}
        onBack={() => router.back()}
        accentColor={ACCENT}
        bordered={false}
        rightSlot={
          <>
            {spoilerHidden && (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  borderRadius: RADIUS.pill,
                  backgroundColor: COLORS.warnSoft,
                  borderWidth: 1,
                  borderColor: 'rgba(245, 158, 11, 0.38)',
                  paddingHorizontal: 8,
                  paddingVertical: 5,
                }}
              >
                <EyeOff size={12} color={ACCENT} />
              </View>
            )}
            <Pressable
              onPress={() => setSeasonPickerOpen((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel={`Changer de saison (${selectedSeasonOption.season})`}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                borderRadius: RADIUS.pill,
                borderWidth: 1,
                paddingHorizontal: 11,
                paddingVertical: 6,
                backgroundColor: seasonPickerOpen
                  ? COLORS.warnSoft
                  : pressed
                    ? COLORS.surfaceElevated
                    : COLORS.surface,
                borderColor: seasonPickerOpen
                  ? 'rgba(245, 158, 11, 0.50)'
                  : COLORS.border,
              })}
            >
              <Text
                style={[
                  TABULAR_NUMS,
                  {
                    fontSize: 12.5,
                    fontWeight: '700',
                    color: seasonPickerOpen ? COLORS.warnText : COLORS.text,
                  },
                ]}
              >
                {selectedSeasonOption.season}
              </Text>
              {isSeasonsLoading ? (
                <ActivityIndicator size="small" color={ACCENT} />
              ) : seasonPickerOpen ? (
                <ChevronUp size={13} color={COLORS.warnText} />
              ) : (
                <ChevronDown size={13} color={COLORS.textMuted} />
              )}
            </Pressable>
          </>
        }
      />

      {/* Collapsible Season Picker Strip */}
      {seasonPickerOpen && (
        <View
          style={{
            backgroundColor: COLORS.surfaceInset,
            borderTopWidth: 1,
            borderBottomWidth: 1,
            borderColor: COLORS.border,
          }}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{
              paddingHorizontal: 14,
              paddingVertical: 8,
              gap: 6,
            }}
          >
            {seasonsList.map((option) => {
              const isActive = option.season === selectedSeasonOption.season;
              return (
                <Pressable
                  key={`${option.season}-${option.source}`}
                  onPress={() => {
                    setSelectedSeason(option.season);
                    setSeasonPickerOpen(false);
                  }}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    borderRadius: RADIUS.pill,
                    borderWidth: 1,
                    paddingHorizontal: 12,
                    paddingVertical: 5,
                    backgroundColor: isActive
                      ? COLORS.warnSoft
                      : pressed
                        ? COLORS.surfaceHover
                        : COLORS.surface,
                    borderColor: isActive
                      ? 'rgba(245, 158, 11, 0.55)'
                      : COLORS.border,
                  })}
                >
                  <Text
                    style={[
                      TABULAR_NUMS,
                      {
                        fontSize: 12,
                        fontWeight: '700',
                        color: isActive ? COLORS.warnText : COLORS.textSecondary,
                      },
                    ]}
                  >
                    {option.season}
                  </Text>
                  {option.source === 'archive' && (
                    <View
                      style={{
                        marginLeft: 5,
                        borderRadius: 4,
                        paddingHorizontal: 4,
                        paddingVertical: 1,
                        backgroundColor: isActive
                          ? 'rgba(245, 158, 11, 0.25)'
                          : COLORS.surfaceElevated,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 9,
                          fontWeight: '700',
                          textTransform: 'uppercase',
                          color: isActive ? COLORS.warnText : COLORS.textMuted,
                        }}
                      >
                        Arch.
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* 4 Main Underline Tabs */}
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
        {/* TAB 1: DERNIÈRES */}
        {activeTab === 'latest' && (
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
                  Chargement des résultats {selectedSeasonOption.season}...
                </Text>
              </Card>
            ) : (
              <>
                {/* Ongoing Races Highlight */}
                {ongoingRaces.length > 0 && (
                  <View>
                    <SectionHeader
                      title="En cours"
                      accentColor={COLORS.live}
                      rightSlot={
                        <Badge
                          variant="live"
                          label={`${ongoingRaces.length} en cours`}
                        />
                      }
                    />
                    <View style={{ gap: 9 }}>
                      {ongoingRaces.map((race) => (
                        <RaceCard
                          key={`ongoing-${race.id}`}
                          race={race}
                          spoilerHidden={spoilerHidden}
                          highlighted={true}
                          onPress={() =>
                            router.push(
                              buildRaceDeepLink(race.id, {
                                season: selectedSeasonOption.season,
                                source: selectedSeasonOption.source,
                              }) as Href,
                            )
                          }
                        />
                      ))}
                    </View>
                  </View>
                )}

                {/* Latest Results */}
                <View>
                  <SectionHeader
                    title="Derniers résultats"
                    accentColor={ACCENT}
                    rightSlot={
                      <Badge
                        variant="neutral"
                        color={ACCENT}
                        label={String(latestItems.length)}
                      />
                    }
                  />

                  {latestItems.length === 0 ? (
                    <EmptyState
                      title="Aucun résultat récent"
                      description={`Aucun résultat disponible pour la saison ${selectedSeasonOption.season}.`}
                    />
                  ) : (
                    <View style={{ gap: 9 }}>
                      {latestItems.map((item, idx) => (
                        <LatestResultCard
                          key={`${item.race_id}-${item.stage_number ?? 'final'}-${idx}`}
                          item={item}
                          spoilerHidden={spoilerHidden}
                          onPress={() =>
                            router.push(
                              buildRaceDeepLink(item.race_id, {
                                season: selectedSeasonOption.season,
                                source: selectedSeasonOption.source,
                                stage: item.stage_number ?? 'final',
                              }) as Href,
                            )
                          }
                        />
                      ))}
                    </View>
                  )}
                </View>
              </>
            )}
          </View>
        )}

        {/* TAB 2: CALENDRIER */}
        {activeTab === 'calendar' && (
          <View style={{ gap: 11 }}>
            <SearchInputBar
              value={calendarSearch}
              onChangeText={setCalendarSearch}
              placeholder="Rechercher une course, un pays, un vainqueur..."
            />

            {/* Category Filter Chips */}
            <View style={{ marginHorizontal: -14 }}>
              <FilterChips
                options={CATEGORY_FILTER_OPTIONS}
                activeKey={selectedCategory}
                onChange={setSelectedCategory}
                accentColor={ACCENT}
              />
            </View>

            {/* Status Filter Chips */}
            <View style={{ marginHorizontal: -14 }}>
              <FilterChips
                options={STATUS_FILTER_OPTIONS}
                activeKey={selectedStatus}
                onChange={setSelectedStatus}
                accentColor={ACCENT}
              />
            </View>

            {/* FDJ United Series Standings Card */}
            {hasFdjStandings &&
              seasonIndex?.fdj_united_series &&
              (selectedCategory === 'FDJ' || selectedCategory === 'all') && (
                <FdjStandingsCard
                  data={seasonIndex.fdj_united_series}
                  expanded={selectedCategory === 'FDJ' ? true : fdjExpanded}
                  collapsible={selectedCategory === 'all'}
                  onToggle={() => setFdjExpanded((prev) => !prev)}
                />
              )}

            {/* Results Count */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingTop: 2,
              }}
            >
              <Text
                style={[
                  TABULAR_NUMS,
                  { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
                ]}
              >
                {filteredCalendarItems.length} course
                {filteredCalendarItems.length > 1 ? 's' : ''}
              </Text>
              {(calendarSearch.length > 0 ||
                selectedCategory !== 'all' ||
                selectedStatus !== 'all') && (
                <Pressable
                  onPress={() => {
                    setCalendarSearch('');
                    setSelectedCategory('all');
                    setSelectedStatus('all');
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: ACCENT,
                    }}
                  >
                    Réinitialiser
                  </Text>
                </Pressable>
              )}
            </View>

            {/* Race List */}
            {isIndexLoading && !seasonIndex ? (
              <Card style={{ alignItems: 'center', paddingVertical: 36 }}>
                <ActivityIndicator size="small" color={ACCENT} />
                <Text
                  style={[
                    TABULAR_NUMS,
                    { fontSize: 12, color: COLORS.textMuted, marginTop: 10 },
                  ]}
                >
                  Chargement du calendrier {selectedSeasonOption.season}...
                </Text>
              </Card>
            ) : visibleCalendarItems.length === 0 ? (
              <EmptyState
                title="Aucune course trouvée"
                description="Essayez d’élargir vos filtres ou votre recherche."
              />
            ) : (
              <View style={{ gap: 9 }}>
                {visibleCalendarItems.map((entry) =>
                  entry.kind === 'race' ? (
                    <RaceCard
                      key={entry.key}
                      race={entry.race}
                      spoilerHidden={spoilerHidden}
                      highlighted={isRaceOngoingStatus(entry.race.status)}
                      onPress={() =>
                        router.push(
                          buildRaceDeepLink(entry.race.id, {
                            season: selectedSeasonOption.season,
                            source: selectedSeasonOption.source,
                          }) as Href,
                        )
                      }
                    />
                  ) : (
                    <UpcomingRaceCard
                      key={entry.key}
                      race={entry.upcoming}
                    />
                  ),
                )}

                {filteredCalendarItems.length > visibleCalendarItems.length && (
                  <Pressable
                    onPress={() =>
                      setCalendarLimit((prev) => prev + CALENDAR_PAGE_SIZE)
                    }
                    style={({ pressed }) => ({
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: RADIUS.tile,
                      backgroundColor: pressed
                        ? COLORS.surfaceHover
                        : COLORS.surface,
                      borderWidth: 1,
                      borderColor: 'rgba(245, 158, 11, 0.45)',
                      paddingVertical: 11,
                      marginTop: 4,
                    })}
                  >
                    <Text
                      style={[
                        TABULAR_NUMS,
                        {
                          fontSize: 13,
                          fontWeight: '700',
                          color: COLORS.warnText,
                        },
                      ]}
                    >
                      Voir plus (
                      {filteredCalendarItems.length -
                        visibleCalendarItems.length}{' '}
                      restantes)
                    </Text>
                  </Pressable>
                )}
              </View>
            )}
          </View>
        )}

        {/* TAB 3: VICTOIRES FR */}
        {activeTab === 'french_wins' && (
          <View style={{ gap: 11 }}>
            {/* Summary Card */}
            <Card accentColor={COLORS.french} highlightFrench compact>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <View style={{ flex: 1, marginRight: 12 }}>
                  <Text
                    style={[
                      TABULAR_NUMS,
                      {
                        fontSize: 11,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.7,
                        color: COLORS.french,
                      },
                    ]}
                  >
                    Bilan tricolore {selectedSeasonOption.season}
                  </Text>
                  {spoilerHidden ? (
                    <View style={{ marginTop: 6 }}>
                      <SpoilerText
                        value={`${frenchWins.length} victoire${frenchWins.length > 1 ? 's' : ''} française${frenchWins.length > 1 ? 's' : ''}`}
                        hidden={true}
                        placeholder="Total masqué — toucher pour révéler"
                        className="text-sm font-bold"
                      />
                    </View>
                  ) : (
                    <Text
                      style={[
                        TABULAR_NUMS,
                        {
                          fontSize: 22,
                          fontWeight: '800',
                          color: COLORS.text,
                          marginTop: 3,
                        },
                      ]}
                    >
                      {frenchWins.length} victoire
                      {frenchWins.length > 1 ? 's' : ''} 🇫🇷
                    </Text>
                  )}
                </View>
                <View
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: RADIUS.tile,
                    backgroundColor: COLORS.warnSoft,
                    borderWidth: 1,
                    borderColor: 'rgba(245, 158, 11, 0.38)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Trophy size={20} color={ACCENT} />
                </View>
              </View>
            </Card>

            <SearchInputBar
              value={frenchWinsSearch}
              onChangeText={setFrenchWinsSearch}
              placeholder="Filtrer par coureur ou course..."
            />

            {isIndexLoading && !seasonIndex ? (
              <Card style={{ alignItems: 'center', paddingVertical: 36 }}>
                <ActivityIndicator size="small" color={ACCENT} />
                <Text
                  style={{ fontSize: 12, color: COLORS.textMuted, marginTop: 10 }}
                >
                  Chargement des victoires françaises...
                </Text>
              </Card>
            ) : filteredFrenchWins.length === 0 ? (
              <EmptyState
                title="Aucune victoire française"
                description={
                  frenchWinsSearch
                    ? 'Aucun résultat ne correspond à votre recherche.'
                    : `Aucune victoire française enregistrée pour la saison ${selectedSeasonOption.season}.`
                }
              />
            ) : (
              <View style={{ gap: 9 }}>
                {filteredFrenchWins.map((win, idx) => (
                  <FrenchWinCard
                    key={`${win.race_id}-${win.stage_number ?? 'final'}-${win.rider}-${idx}`}
                    win={win}
                    spoilerHidden={spoilerHidden}
                    onPressRider={
                      win.rider_id
                        ? () =>
                            router.push(
                              buildRiderDeepLink(win.rider_id!, {
                                season: selectedSeasonOption.season,
                              }) as Href,
                            )
                        : undefined
                    }
                    onPressRace={() =>
                      router.push(
                        buildRaceDeepLink(win.race_id, {
                          season: selectedSeasonOption.season,
                          source: selectedSeasonOption.source,
                          stage: win.stage_number ?? 'final',
                        }) as Href,
                      )
                    }
                  />
                ))}
              </View>
            )}
          </View>
        )}

        {/* TAB 4: CLASSEMENT UCI */}
        {activeTab === 'ranking' && (
          <View style={{ gap: 11 }}>
            {/* Ranking Header Meta */}
            <Card accentColor={ACCENT} compact>
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: '700',
                  color: COLORS.text,
                  letterSpacing: -0.2,
                }}
              >
                {rankingData?.name ||
                  `Classement UCI ${selectedSeasonOption.season}`}
              </Text>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginTop: 4,
                }}
              >
                <Text
                  style={[
                    TABULAR_NUMS,
                    { fontSize: 12, color: COLORS.textMuted },
                  ]}
                >
                  {rankingData?.date
                    ? `Mis à jour le ${formatFrenchDate(rankingData.date) ?? rankingData.date}`
                    : `Saison ${selectedSeasonOption.season}`}
                </Text>
                <Text
                  style={[
                    TABULAR_NUMS,
                    { fontSize: 12, fontWeight: '700', color: COLORS.warnText },
                  ]}
                >
                  {filteredRankingRows.length} coureur
                  {filteredRankingRows.length > 1 ? 's' : ''}
                </Text>
              </View>
            </Card>

            <SearchInputBar
              value={rankingSearch}
              onChangeText={setRankingSearch}
              placeholder="Rechercher un coureur, une équipe, un pays..."
            />

            {/* French Only Toggle */}
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Pressable
                onPress={() => setFrenchOnlyRanking((prev) => !prev)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  borderRadius: RADIUS.pill,
                  borderWidth: 1,
                  paddingHorizontal: 13,
                  paddingVertical: 7,
                  backgroundColor: frenchOnlyRanking
                    ? COLORS.frenchSoft
                    : pressed
                      ? COLORS.surfaceHover
                      : COLORS.surface,
                  borderColor: frenchOnlyRanking
                    ? COLORS.french
                    : COLORS.border,
                })}
              >
                <Text style={{ fontSize: 13, marginRight: 6 }}>🇫🇷</Text>
                <Text
                  style={{
                    fontSize: 12.5,
                    fontWeight: '700',
                    color: frenchOnlyRanking
                      ? COLORS.french
                      : COLORS.textSecondary,
                  }}
                >
                  Français uniquement
                </Text>
              </Pressable>
            </View>

            {isRankingLoading && !rankingData ? (
              <Card style={{ alignItems: 'center', paddingVertical: 36 }}>
                <ActivityIndicator size="small" color={ACCENT} />
                <Text
                  style={{ fontSize: 12, color: COLORS.textMuted, marginTop: 10 }}
                >
                  Chargement du classement UCI...
                </Text>
              </Card>
            ) : visibleRankingRows.length === 0 ? (
              <EmptyState
                title="Classement indisponible"
                description={
                  rankingSearch || frenchOnlyRanking
                    ? 'Aucun coureur ne correspond à vos filtres.'
                    : `Aucun classement UCI disponible pour la saison ${selectedSeasonOption.season}.`
                }
              />
            ) : (
              <View>
                <View
                  style={{
                    borderRadius: RADIUS.tile,
                    overflow: 'hidden',
                    borderWidth: 1,
                    borderColor: COLORS.border,
                    backgroundColor: COLORS.surface,
                  }}
                >
                  {/* Table Header */}
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                      backgroundColor: COLORS.surfaceInset,
                      borderBottomWidth: 1,
                      borderBottomColor: COLORS.border,
                    }}
                  >
                    <Text
                      style={{
                        width: 44,
                        textAlign: 'center',
                        fontSize: 10.5,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.6,
                        color: COLORS.textMuted,
                        marginRight: 6,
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
                        letterSpacing: 0.6,
                        color: COLORS.textMuted,
                      }}
                    >
                      Coureur / Équipe
                    </Text>
                    <Text
                      style={{
                        fontSize: 10.5,
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: 0.6,
                        color: COLORS.textMuted,
                      }}
                    >
                      Points
                    </Text>
                  </View>

                  {visibleRankingRows.map((row, idx) => (
                    <RankingRowItem
                      key={`${row.rider_id}-${row.rank}`}
                      row={row}
                      index={idx}
                      isLast={idx === visibleRankingRows.length - 1}
                      onPress={() =>
                        router.push(
                          buildRiderDeepLink(row.rider_id, {
                            season: selectedSeasonOption.season,
                          }) as Href,
                        )
                      }
                    />
                  ))}
                </View>

                {filteredRankingRows.length > visibleRankingRows.length && (
                  <Pressable
                    onPress={() =>
                      setRankingLimit((prev) => prev + RANKING_PAGE_SIZE)
                    }
                    style={({ pressed }) => ({
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: RADIUS.tile,
                      backgroundColor: pressed
                        ? COLORS.surfaceHover
                        : COLORS.surface,
                      borderWidth: 1,
                      borderColor: 'rgba(245, 158, 11, 0.45)',
                      paddingVertical: 11,
                      marginTop: 10,
                    })}
                  >
                    <Text
                      style={[
                        TABULAR_NUMS,
                        {
                          fontSize: 13,
                          fontWeight: '700',
                          color: COLORS.warnText,
                        },
                      ]}
                    >
                      Afficher plus (
                      {filteredRankingRows.length - visibleRankingRows.length}{' '}
                      restants)
                    </Text>
                  </Pressable>
                )}
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
