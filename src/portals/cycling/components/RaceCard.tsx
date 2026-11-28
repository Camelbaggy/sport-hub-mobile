import React from 'react';
import { Text, View } from 'react-native';
import { Calendar, Flag, Trophy } from 'lucide-react-native';

import { Card, SpoilerText } from '@/ui';
import { flagCodeToEmoji, formatRank } from '../api';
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
    return (
      <View className="flex-row items-center rounded-full border border-red-500/40 bg-red-500/15 px-2 py-0.5">
        <View className="mr-1.5 h-1.5 w-1.5 rounded-full bg-red-500" />
        <Text className="text-[10px] font-bold uppercase tracking-wider text-red-400">
          En cours
        </Text>
      </View>
    );
  }

  if (normalized === 'finished') {
    return (
      <View className="rounded-full border border-slate-700/80 bg-slate-800/80 px-2 py-0.5">
        <Text className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Terminée
        </Text>
      </View>
    );
  }

  if (normalized === 'upcoming') {
    return (
      <View className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2 py-0.5">
        <Text className="text-[10px] font-semibold uppercase tracking-wider text-blue-400">
          À venir
        </Text>
      </View>
    );
  }

  return null;
}

export function RaceCard({
  race,
  spoilerHidden = false,
  highlighted = false,
  onPress,
}: RaceCardProps) {
  const flagEmoji = flagCodeToEmoji(race.flag ?? race.country);
  const dateLabel = formatDateRange(race.start_date, race.end_date);

  const isStageRace =
    race.race_type === 'stage_race' ||
    (race.stages_total != null && race.stages_total > 1);

  const stageProgressLabel = isStageRace
    ? race.stages_total != null
      ? `Étapes ${race.stages_done ?? 0}/${race.stages_total}`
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
      accentColor={highlighted ? '#F59E0B' : undefined}
      className={highlighted ? 'border-amber-500/35' : ''}
    >
      {/* Top Row: Flag, Race Name, CategoryBadge, Status */}
      <View className="flex-row items-start justify-between gap-2">
        <View className="flex-row items-center gap-2 flex-1 min-w-0">
          {flagEmoji ? <Text className="text-lg">{flagEmoji}</Text> : null}
          <Text
            className="text-base font-bold text-slate-50 flex-1"
            numberOfLines={2}
          >
            {race.name}
          </Text>
        </View>

        <View className="flex-row items-center gap-1.5 shrink-0">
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
        <View className="mt-2 flex-row flex-wrap items-center gap-x-3 gap-y-1">
          {dateLabel ? (
            <View className="flex-row items-center gap-1.5">
              <Calendar size={12} color="#94A3B8" />
              <Text className="text-xs text-slate-400">{dateLabel}</Text>
            </View>
          ) : null}

          {stageProgressLabel ? (
            <View className="flex-row items-center gap-1.5">
              <Flag size={12} color="#F59E0B" />
              <Text className="text-xs font-medium text-amber-400">
                {stageProgressLabel}
              </Text>
            </View>
          ) : null}
        </View>
      )}

      {/* Result Row: Winner / GC Leader + Best French */}
      {hasResultSection && (
        <View className="mt-3 border-t border-slate-800/80 pt-2.5">
          {spoilerHidden ? (
            <SpoilerText
              text={combinedSpoilerText}
              hidden={true}
              placeholder="Résultat masqué — toucher pour révéler"
              className="text-xs"
            />
          ) : (
            <View className="gap-1.5">
              {primaryRider?.name ? (
                <View className="flex-row items-center gap-1.5">
                  <Trophy size={13} color="#F59E0B" />
                  <Text className="text-xs text-slate-400">{primaryLabel} :</Text>
                  {primaryFlag ? (
                    <Text className="text-xs">{primaryFlag}</Text>
                  ) : null}
                  <Text
                    className="text-xs font-semibold text-slate-100 flex-1"
                    numberOfLines={1}
                  >
                    {primaryRider.name}
                  </Text>
                </View>
              ) : null}

              {hasBestFrench && bestFrench ? (
                <View className="flex-row items-center gap-1.5">
                  <View className="rounded bg-indigo-500/20 border border-indigo-400/40 px-1.5 py-0.5">
                    <Text className="text-[10px] font-bold text-indigo-300">
                      FR
                    </Text>
                  </View>
                  <Text
                    className="text-xs text-slate-300 flex-1"
                    numberOfLines={1}
                  >
                    Meilleur FR :{' '}
                    <Text className="font-semibold text-slate-100">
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
