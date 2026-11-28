import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';

import {
  flagCodeToEmoji,
  formatGapSeconds,
  formatRank,
  formatTimeSeconds,
} from '../api';
import type {
  CyclingResultRow,
  CyclingRiderRef,
  CyclingTeamResultRow,
} from '../types';

export type ResultsTableMode = 'time' | 'points' | 'teams';

export interface ResultsTableProps {
  rows: CyclingResultRow[];
  teamRows?: CyclingTeamResultRow[];
  ridersMap?: Record<string, CyclingRiderRef>;
  mode: ResultsTableMode;
  favoriteRiderIds?: Set<string>;
  onPressRider?: (riderId: string) => void;
  maxInitialRows?: number;
}

function getRankColorClass(rank?: number | null): string {
  if (rank === 1) return 'text-amber-400 font-bold';
  if (rank === 2) return 'text-slate-200 font-bold';
  if (rank === 3) return 'text-amber-600 font-bold';
  return 'text-slate-400 font-semibold';
}

function formatTimeOrGap(
  rank: number | null | undefined,
  timeSeconds: number | null | undefined,
  gapSeconds: number | null | undefined,
): string {
  if (rank === 1) {
    return formatTimeSeconds(timeSeconds);
  }
  if (gapSeconds != null) {
    return formatGapSeconds(gapSeconds);
  }
  return formatTimeSeconds(timeSeconds);
}

export function ResultsTable({
  rows,
  teamRows,
  ridersMap,
  mode,
  favoriteRiderIds,
  onPressRider,
  maxInitialRows = 30,
}: ResultsTableProps) {
  const [showAll, setShowAll] = useState(false);
  const [showNonFinishers, setShowNonFinishers] = useState(false);

  const { rankedRows, nonFinishers } = useMemo(() => {
    const ranked: CyclingResultRow[] = [];
    const dnfList: CyclingResultRow[] = [];

    for (const row of rows) {
      if (row.rank != null && !row.status) {
        ranked.push(row);
      } else {
        dnfList.push(row);
      }
    }

    return { rankedRows: ranked, nonFinishers: dnfList };
  }, [rows]);

  if (mode === 'teams') {
    const allTeams = teamRows ?? [];
    if (allTeams.length === 0) {
      return (
        <View className="rounded-2xl border border-slate-800 bg-slate-900 p-5 items-center">
          <Text className="text-sm text-slate-400">
            Aucun classement par équipes disponible.
          </Text>
        </View>
      );
    }

    const visibleTeams = showAll ? allTeams : allTeams.slice(0, maxInitialRows);
    const hasMoreTeams = !showAll && allTeams.length > maxInitialRows;

    return (
      <View className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden">
        {/* Header */}
        <View className="flex-row items-center border-b border-slate-800 bg-slate-950/60 px-3 py-2.5">
          <Text className="w-10 text-xs font-semibold uppercase tracking-wider text-slate-400">
            #
          </Text>
          <Text className="flex-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Équipe
          </Text>
          <Text className="w-24 text-right text-xs font-semibold uppercase tracking-wider text-slate-400">
            Temps / Écart
          </Text>
        </View>

        {visibleTeams.map((teamRow, index) => {
          const flagEmoji = flagCodeToEmoji(teamRow.nationality);
          const timeLabel = formatTimeOrGap(
            teamRow.rank,
            teamRow.time_s,
            teamRow.gap_s,
          );

          return (
            <View
              key={`${teamRow.team}-${teamRow.rank}-${index}`}
              className={`flex-row items-center px-3 py-2.5 ${
                index < visibleTeams.length - 1 ? 'border-b border-slate-800/70' : ''
              }`}
            >
              <Text className={`w-10 text-xs ${getRankColorClass(teamRow.rank)}`}>
                {formatRank(teamRow.rank)}
              </Text>

              <View className="flex-1 flex-row items-center gap-2 min-w-0 pr-2">
                {flagEmoji ? <Text className="text-sm">{flagEmoji}</Text> : null}
                <Text
                  className="text-sm font-medium text-slate-100 flex-1"
                  numberOfLines={1}
                >
                  {teamRow.team}
                </Text>
              </View>

              <Text className="w-24 text-right text-xs font-mono text-slate-300">
                {timeLabel}
              </Text>
            </View>
          );
        })}

        {hasMoreTeams && (
          <Pressable
            onPress={() => setShowAll(true)}
            style={({ pressed }) => (pressed ? { opacity: 0.75 } : undefined)}
            className="border-t border-slate-800 bg-slate-950/40 py-3 items-center"
            accessibilityRole="button"
          >
            <Text className="text-xs font-semibold text-amber-400">
              Voir tout ({allTeams.length})
            </Text>
          </Pressable>
        )}
      </View>
    );
  }

  if (rankedRows.length === 0 && nonFinishers.length === 0) {
    return (
      <View className="rounded-2xl border border-slate-800 bg-slate-900 p-5 items-center">
        <Text className="text-sm text-slate-400">
          Aucun résultat disponible.
        </Text>
      </View>
    );
  }

  const visibleRows = showAll ? rankedRows : rankedRows.slice(0, maxInitialRows);
  const hasMoreRows = !showAll && rankedRows.length > maxInitialRows;

  return (
    <View className="gap-3">
      <View className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden">
        {/* Header Row */}
        <View className="flex-row items-center border-b border-slate-800 bg-slate-950/60 px-3 py-2.5">
          <Text className="w-10 text-xs font-semibold uppercase tracking-wider text-slate-400">
            #
          </Text>
          <Text className="flex-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Coureur
          </Text>
          <Text className="w-24 text-right text-xs font-semibold uppercase tracking-wider text-slate-400">
            {mode === 'points' ? 'Pts' : 'Temps / Écart'}
          </Text>
        </View>

        {/* Ranked Rider Rows */}
        {visibleRows.map((row, index) => {
          const rider = ridersMap?.[row.rider_id];
          const riderName = rider?.name ?? row.rider_id;
          const flagEmoji = flagCodeToEmoji(rider?.flag ?? rider?.nationality);
          const isFrench = Boolean(
            rider?.is_french || rider?.nationality?.toUpperCase() === 'FRA',
          );
          const isFavorite = Boolean(favoriteRiderIds?.has(row.rider_id));

          const valueLabel =
            mode === 'points'
              ? `${row.points ?? 0} pts`
              : formatTimeOrGap(row.rank, row.time_s, row.gap_s);

          const rowClasses = [
            'flex-row items-center px-3 py-2.5',
            index < visibleRows.length - 1 ? 'border-b border-slate-800/70' : '',
            isFavorite ? 'bg-amber-500/10 border-l-2 border-amber-500' : '',
          ]
            .filter(Boolean)
            .join(' ');

          const rowContent = (
            <>
              <Text className={`w-10 text-xs ${getRankColorClass(row.rank)}`}>
                {formatRank(row.rank)}
              </Text>

              <View className="flex-1 min-w-0 pr-2">
                <View className="flex-row items-center gap-1.5">
                  {flagEmoji ? <Text className="text-sm">{flagEmoji}</Text> : null}
                  <Text
                    className={`text-sm font-medium shrink ${
                      isFavorite ? 'text-amber-200 font-semibold' : 'text-slate-100'
                    }`}
                    numberOfLines={1}
                  >
                    {riderName}
                  </Text>
                  {isFrench ? (
                    <View className="rounded bg-indigo-500/20 border border-indigo-400/40 px-1 py-0.5">
                      <Text className="text-[9px] font-bold text-indigo-300">
                        FR
                      </Text>
                    </View>
                  ) : null}
                </View>

                {rider?.team ? (
                  <Text
                    className="mt-0.5 text-[11px] text-slate-400"
                    numberOfLines={1}
                  >
                    {rider.team}
                  </Text>
                ) : null}
              </View>

              <Text
                className={`w-24 text-right text-xs font-mono ${
                  row.rank === 1 ? 'font-bold text-slate-50' : 'text-slate-300'
                }`}
              >
                {valueLabel}
              </Text>
            </>
          );

          if (onPressRider) {
            return (
              <Pressable
                key={`${row.rider_id}-${row.rank ?? index}`}
                onPress={() => onPressRider(row.rider_id)}
                style={({ pressed }) => (pressed ? { opacity: 0.75 } : undefined)}
                className={rowClasses}
                accessibilityRole="button"
                accessibilityLabel={`${formatRank(row.rank)} ${riderName}`}
              >
                {rowContent}
              </Pressable>
            );
          }

          return (
            <View
              key={`${row.rider_id}-${row.rank ?? index}`}
              className={rowClasses}
            >
              {rowContent}
            </View>
          );
        })}

        {/* Expand All Button */}
        {hasMoreRows && (
          <Pressable
            onPress={() => setShowAll(true)}
            style={({ pressed }) => (pressed ? { opacity: 0.75 } : undefined)}
            className="border-t border-slate-800 bg-slate-950/40 py-3 items-center"
            accessibilityRole="button"
          >
            <Text className="text-xs font-semibold text-amber-400">
              Voir tout ({rankedRows.length})
            </Text>
          </Pressable>
        )}
      </View>

      {/* Non-Finishers Collapsible Footer */}
      {nonFinishers.length > 0 && (
        <View className="rounded-2xl border border-slate-800 bg-slate-900/70 overflow-hidden">
          <Pressable
            onPress={() => setShowNonFinishers((prev) => !prev)}
            style={({ pressed }) => (pressed ? { opacity: 0.8 } : undefined)}
            className="flex-row items-center justify-between px-3.5 py-2.5"
            accessibilityRole="button"
          >
            <Text className="text-xs font-semibold text-slate-400">
              Abandons / Non classés ({nonFinishers.length})
            </Text>
            {showNonFinishers ? (
              <ChevronUp size={16} color="#94A3B8" />
            ) : (
              <ChevronDown size={16} color="#94A3B8" />
            )}
          </Pressable>

          {showNonFinishers && (
            <View className="border-t border-slate-800">
              {nonFinishers.map((row, index) => {
                const rider = ridersMap?.[row.rider_id];
                const riderName = rider?.name ?? row.rider_id;
                const flagEmoji = flagCodeToEmoji(
                  rider?.flag ?? rider?.nationality,
                );
                const statusLabel = (row.status ?? 'DNF').toUpperCase();
                const isFrench = Boolean(
                  rider?.is_french || rider?.nationality?.toUpperCase() === 'FRA',
                );
                const isFavorite = Boolean(favoriteRiderIds?.has(row.rider_id));

                const rowClasses = [
                  'flex-row items-center px-3 py-2',
                  index < nonFinishers.length - 1
                    ? 'border-b border-slate-800/60'
                    : '',
                  isFavorite ? 'bg-amber-500/10 border-l-2 border-amber-500' : '',
                ]
                  .filter(Boolean)
                  .join(' ');

                const inner = (
                  <>
                    <View className="w-12">
                      <View className="self-start rounded bg-slate-800 border border-slate-700 px-1.5 py-0.5">
                        <Text className="text-[10px] font-bold text-slate-400">
                          {statusLabel}
                        </Text>
                      </View>
                    </View>

                    <View className="flex-1 flex-row items-center gap-1.5 min-w-0">
                      {flagEmoji ? (
                        <Text className="text-xs">{flagEmoji}</Text>
                      ) : null}
                      <Text
                        className="text-xs text-slate-300 shrink"
                        numberOfLines={1}
                      >
                        {riderName}
                      </Text>
                      {isFrench ? (
                        <View className="rounded bg-indigo-500/20 border border-indigo-400/40 px-1 py-0.5">
                          <Text className="text-[9px] font-bold text-indigo-300">
                            FR
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {rider?.team ? (
                      <Text
                        className="ml-2 max-w-[110px] text-right text-[11px] text-slate-500"
                        numberOfLines={1}
                      >
                        {rider.team}
                      </Text>
                    ) : null}
                  </>
                );

                if (onPressRider) {
                  return (
                    <Pressable
                      key={`dnf-${row.rider_id}-${index}`}
                      onPress={() => onPressRider(row.rider_id)}
                      style={({ pressed }) =>
                        pressed ? { opacity: 0.75 } : undefined
                      }
                      className={rowClasses}
                      accessibilityRole="button"
                    >
                      {inner}
                    </Pressable>
                  );
                }

                return (
                  <View
                    key={`dnf-${row.rider_id}-${index}`}
                    className={rowClasses}
                  >
                    {inner}
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}
    </View>
  );
}
