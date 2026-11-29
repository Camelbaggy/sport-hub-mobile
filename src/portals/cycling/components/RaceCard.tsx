import React from 'react';
import { Text, View } from 'react-native';

import { COLORS, Card, RADIUS, SpoilerText, TABULAR_NUMS } from '@/ui';
import { flagCodeToEmoji, formatRank, getCategoryMeta } from '../api';
import type { CyclingRaceSummary } from '../types';
import { CategoryBadge } from './CategoryBadge';

const ACCENT = '#6AA9FF';
const ACCENT_SOFT = 'rgba(106, 169, 255, 0.14)';
const OK_COLOR = '#34D399';

export interface RaceCardProps {
  race: CyclingRaceSummary;
  spoilerHidden?: boolean;
  highlighted?: boolean;
  onPress?: () => void;
}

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

function formatCompactDateRange(startDate?: string, endDate?: string): string {
  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);

  if (!start && !end) {
    return startDate ?? endDate ?? '—';
  }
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
    if (start.month === end.month && start.year === end.year) {
      return `${start.day}–${end.day} ${FRENCH_MONTHS_SHORT[start.month - 1]}`;
    }
    return `${start.day} ${FRENCH_MONTHS_SHORT[start.month - 1]} – ${end.day} ${FRENCH_MONTHS_SHORT[end.month - 1]}`;
  }
  return '—';
}

export function RaceCard({
  race,
  spoilerHidden = false,
  highlighted = false,
  onPress,
}: RaceCardProps) {
  const catMeta = getCategoryMeta(race.category);
  const flagEmoji = flagCodeToEmoji(race.flag ?? race.country);
  const dateLabel = formatCompactDateRange(race.start_date, race.end_date);

  const normalizedStatus = (race.status ?? '').toLowerCase();
  const isOngoing =
    normalizedStatus === 'in_progress' ||
    normalizedStatus === 'ongoing' ||
    normalizedStatus === 'live';
  const isUpcoming = normalizedStatus === 'upcoming';

  const isStageRace =
    race.race_type === 'stage_race' ||
    (race.stages_total != null && race.stages_total > 1);

  const primaryRider = race.winner ?? race.leader;
  const primaryLabel = race.winner ? 'Vainqueur' : 'Leader';
  const isFrenchPrimary = Boolean(
    primaryRider?.is_french ||
      primaryRider?.nationality?.toUpperCase() === 'FRA',
  );

  const bestFrench = race.best_french;
  const showBestFrench = Boolean(
    bestFrench?.rider?.name && bestFrench.rank !== 1 && !isUpcoming,
  );

  const hasResultSection = Boolean(
    !isUpcoming && (primaryRider?.name || showBestFrench),
  );

  const combinedSpoilerText = (() => {
    const parts: string[] = [];
    if (primaryRider?.name) {
      parts.push(`${primaryLabel} : ${primaryRider.name}`);
    }
    if (showBestFrench && bestFrench) {
      parts.push(
        `Meilleur FR : ${bestFrench.rider.name} (${formatRank(bestFrench.rank)})`,
      );
    }
    return parts.join(' • ');
  })();

  return (
    <Card
      onPress={isUpcoming ? undefined : onPress}
      accentColor={catMeta.bgHex}
      compact
      style={{
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: RADIUS.card,
        opacity: isUpcoming ? 0.6 : 1,
        ...(highlighted
          ? {
              borderColor: `${catMeta.bgHex}88`,
            }
          : {}),
      }}
    >
      {/* 2-column .cal-item layout: 66px date left | flag + race + badges + winner right */}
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
          {/* Flag + Race Name */}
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
                fontWeight: isUpcoming ? '600' : '700',
                color: COLORS.text,
                flex: 1,
                lineHeight: 18,
              }}
              numberOfLines={2}
            >
              {race.name}
            </Text>
          </View>

          {/* Category + Status / Stage Count Badges */}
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

            {isUpcoming ? (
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
            ) : isOngoing ? (
              <View
                style={{
                  borderRadius: RADIUS.pill,
                  borderWidth: 1,
                  borderColor: OK_COLOR,
                  backgroundColor: 'transparent',
                  paddingHorizontal: 7,
                  paddingVertical: 1.5,
                }}
              >
                <Text
                  style={[
                    TABULAR_NUMS,
                    {
                      fontSize: 10.5,
                      fontWeight: '700',
                      color: OK_COLOR,
                    },
                  ]}
                >
                  en cours
                  {isStageRace && race.stages_done != null
                    ? ` · ${race.stages_done}${race.stages_total ? `/${race.stages_total}` : ''} étapes`
                    : ''}
                </Text>
              </View>
            ) : isStageRace && race.stages_done != null ? (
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
                  style={[
                    TABULAR_NUMS,
                    {
                      fontSize: 10.5,
                      fontWeight: '700',
                      color: COLORS.textMuted,
                    },
                  ]}
                >
                  {race.stages_done} étape{race.stages_done > 1 ? 's' : ''}
                </Text>
              </View>
            ) : null}
          </View>

          {/* Winner / Leader line */}
          {hasResultSection && (
            <View style={{ marginTop: 5 }}>
              {spoilerHidden ? (
                <SpoilerText
                  value={combinedSpoilerText}
                  hidden={true}
                  placeholder="Résultat masqué — toucher pour révéler"
                  className="text-xs"
                />
              ) : (
                <View style={{ gap: 2 }}>
                  {primaryRider?.name ? (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 4,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          color: COLORS.textSecondary,
                        }}
                        numberOfLines={1}
                      >
                        {primaryLabel} :{' '}
                        <Text style={{ fontWeight: '700', color: COLORS.text }}>
                          {primaryRider.name}
                        </Text>
                      </Text>
                      {isFrenchPrimary ? (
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
                  ) : null}

                  {showBestFrench && bestFrench ? (
                    <Text
                      style={[
                        TABULAR_NUMS,
                        { fontSize: 11.5, color: COLORS.textMuted },
                      ]}
                      numberOfLines={1}
                    >
                      Meilleur FR :{' '}
                      <Text style={{ fontWeight: '600', color: COLORS.textSecondary }}>
                        {bestFrench.rider.name}
                      </Text>{' '}
                      ({formatRank(bestFrench.rank)})
                    </Text>
                  ) : null}
                </View>
              )}
            </View>
          )}
        </View>
      </View>
    </Card>
  );
}
