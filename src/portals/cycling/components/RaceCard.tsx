import React from 'react';
import { Text, View } from 'react-native';
import { Calendar, Flag, Trophy } from 'lucide-react-native';

import { Badge, COLORS, Card, RADIUS, SpoilerText, TABULAR_NUMS } from '@/ui';
import { flagCodeToEmoji, formatRank, getCategoryMeta } from '../api';
import type { CyclingRaceSummary } from '../types';
import { CategoryBadge } from './CategoryBadge';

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

function formatDateRange(startDate?: string, endDate?: string): string | null {
  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);

  if (!start && !end) {
    return startDate ?? endDate ?? null;
  }

  if (start && (!end || (start.year === end.year && start.month === end.month && start.day === end.day))) {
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

function StatusPill({ status }: { status?: string }) {
  const normalized = (status ?? '').toLowerCase();

  if (normalized === 'in_progress' || normalized === 'ongoing' || normalized === 'live') {
    return <Badge variant="live" label="En cours" />;
  }

  if (normalized === 'finished') {
    return <Badge variant="finished" label="Terminée" />;
  }

  if (normalized === 'upcoming') {
    return <Badge variant="upcoming" label="À venir" />;
  }

  return null;
}

export function RaceCard({
  race,
  spoilerHidden = false,
  highlighted = false,
  onPress,
}: RaceCardProps) {
  const catMeta = getCategoryMeta(race.category);
  const flagEmoji = flagCodeToEmoji(race.flag ?? race.country);
  const dateLabel = formatDateRange(race.start_date, race.end_date);

  const isStageRace =
    race.race_type === 'stage_race' ||
    (race.stages_total != null && race.stages_total > 1);

  const stageProgressLabel = isStageRace
    ? race.stages_total != null
      ? `Ét. ${race.stages_done ?? 0}/${race.stages_total}`
      : race.stages_done != null
        ? `${race.stages_done} étape${race.stages_done > 1 ? 's' : ''}`
        : null
    : null;

  const primaryRider = race.winner ?? race.leader;
  const primaryLabel = race.winner ? 'Vainqueur' : 'Leader CG';
  const primaryFlag = primaryRider
    ? flagCodeToEmoji(primaryRider.flag ?? primaryRider.nationality)
    : '';

  const bestFrench = race.best_french;
  const hasBestFrench = Boolean(bestFrench?.rider?.name);

  const hasResultSection = Boolean(primaryRider?.name || hasBestFrench);

  const combinedSpoilerText = (() => {
    const parts: string[] = [];
    if (primaryRider?.name) {
      parts.push(
        `${primaryLabel} : ${primaryFlag ? `${primaryFlag} ` : ''}${primaryRider.name}`,
      );
    }
    if (hasBestFrench && bestFrench) {
      parts.push(
        `Meilleur FR : ${bestFrench.rider.name} (${formatRank(bestFrench.rank)})`,
      );
    }
    return parts.join(' • ');
  })();

  return (
    <Card
      onPress={onPress}
      accentColor={catMeta.bgHex}
      compact
      style={{
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: RADIUS.tile,
        ...(highlighted
          ? {
              borderColor: 'rgba(245, 158, 11, 0.45)',
            }
          : {}),
      }}
    >
      {/* Top Row: Flag, Race Name, CategoryBadge, Status */}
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
          <StatusPill status={race.status} />
        </View>
      </View>

      {/* Meta Row: Date Range & Stage Progress */}
      {(dateLabel || stageProgressLabel) && (
        <View
          style={{
            marginTop: 7,
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            columnGap: 10,
            rowGap: 4,
          }}
        >
          {dateLabel ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Calendar size={12} color={COLORS.textMuted} />
              <Text
                style={[
                  TABULAR_NUMS,
                  { fontSize: 12, color: COLORS.textMuted },
                ]}
              >
                {dateLabel}
              </Text>
            </View>
          ) : null}

          {stageProgressLabel ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                backgroundColor: COLORS.warnSoft,
                borderRadius: 6,
                paddingHorizontal: 6,
                paddingVertical: 2,
              }}
            >
              <Flag size={11} color={COLORS.cycling} />
              <Text
                style={[
                  TABULAR_NUMS,
                  { fontSize: 11, fontWeight: '700', color: COLORS.warnText },
                ]}
              >
                {stageProgressLabel}
              </Text>
            </View>
          ) : null}
        </View>
      )}

      {/* Result Row: Winner / GC Leader + Best French */}
      {hasResultSection && (
        <View
          style={{
            marginTop: 9,
            borderTopWidth: 1,
            borderTopColor: COLORS.borderSubtle,
            paddingTop: 8,
          }}
        >
          {spoilerHidden ? (
            <SpoilerText
              value={combinedSpoilerText}
              hidden={true}
              placeholder="Résultat masqué — toucher pour révéler"
              className="text-xs"
            />
          ) : (
            <View style={{ gap: 5 }}>
              {primaryRider?.name ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Trophy size={12.5} color={COLORS.cycling} />
                  <Text style={{ fontSize: 12, color: COLORS.textMuted }}>
                    {primaryLabel} :
                  </Text>
                  {primaryFlag ? (
                    <Text style={{ fontSize: 12 }}>{primaryFlag}</Text>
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
                    {primaryRider.name}
                  </Text>
                </View>
              ) : null}

              {hasBestFrench && bestFrench ? (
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
    </Card>
  );
}
