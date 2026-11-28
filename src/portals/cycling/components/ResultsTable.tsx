import React, { useMemo, useState } from 'react';
import { Pressable, Text, View, type ViewStyle } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';

import { COLORS, RADIUS, TABULAR_NUMS } from '@/ui';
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

function RankCell({ rank }: { rank?: number | null }) {
  if (rank === 1 || rank === 2 || rank === 3) {
    const bg =
      rank === 1 ? COLORS.gold : rank === 2 ? COLORS.silver : COLORS.bronze;
    return (
      <View style={{ width: 34, alignItems: 'center', marginRight: 6 }}>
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
              {
                fontSize: 12,
                fontWeight: '800',
                color: COLORS.onBright,
              },
            ]}
          >
            {rank}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={{ width: 34, alignItems: 'center', marginRight: 6 }}>
      <Text
        style={[
          TABULAR_NUMS,
          {
            fontSize: 12.5,
            fontWeight: '600',
            color: COLORS.textMuted,
          },
        ]}
      >
        {rank != null ? String(rank) : '—'}
      </Text>
    </View>
  );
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
        <View
          style={{
            borderRadius: RADIUS.tile,
            borderWidth: 1,
            borderColor: COLORS.border,
            backgroundColor: COLORS.surface,
            padding: 20,
            alignItems: 'center',
          }}
        >
          <Text style={{ fontSize: 13, color: COLORS.textMuted }}>
            Aucun classement par équipes disponible.
          </Text>
        </View>
      );
    }

    const visibleTeams = showAll ? allTeams : allTeams.slice(0, maxInitialRows);
    const hasMoreTeams = !showAll && allTeams.length > maxInitialRows;

    return (
      <View
        style={{
          borderRadius: RADIUS.tile,
          borderWidth: 1,
          borderColor: COLORS.border,
          backgroundColor: COLORS.surface,
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            borderBottomWidth: 1,
            borderBottomColor: COLORS.border,
            backgroundColor: COLORS.surfaceInset,
            paddingHorizontal: 10,
            paddingVertical: 8,
          }}
        >
          <Text
            style={{
              width: 34,
              marginRight: 6,
              textAlign: 'center',
              fontSize: 10.5,
              fontWeight: '700',
              textTransform: 'uppercase',
              letterSpacing: 0.6,
              color: COLORS.textMuted,
            }}
          >
            #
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
            Équipe
          </Text>
          <Text
            style={{
              width: 86,
              textAlign: 'right',
              fontSize: 10.5,
              fontWeight: '700',
              textTransform: 'uppercase',
              letterSpacing: 0.6,
              color: COLORS.textMuted,
            }}
          >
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
          const isFrenchTeam = teamRow.nationality?.toUpperCase() === 'FRA';

          return (
            <View
              key={`${teamRow.team}-${teamRow.rank}-${index}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: 10,
                paddingVertical: 9,
                backgroundColor: isFrenchTeam
                  ? COLORS.frenchSoft
                  : index % 2 === 1
                    ? COLORS.zebra
                    : 'transparent',
                borderLeftWidth: isFrenchTeam ? 3 : 0,
                borderLeftColor: isFrenchTeam ? COLORS.french : 'transparent',
                borderBottomWidth: index < visibleTeams.length - 1 ? 1 : 0,
                borderBottomColor: COLORS.borderSubtle,
              }}
            >
              <RankCell rank={teamRow.rank} />

              <View
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  minWidth: 0,
                  paddingRight: 8,
                }}
              >
                {flagEmoji ? (
                  <Text style={{ fontSize: 13 }}>{flagEmoji}</Text>
                ) : null}
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: teamRow.rank === 1 ? '700' : '600',
                    color: COLORS.text,
                    flex: 1,
                  }}
                  numberOfLines={1}
                >
                  {teamRow.team}
                </Text>
              </View>

              <Text
                style={[
                  TABULAR_NUMS,
                  {
                    width: 86,
                    textAlign: 'right',
                    fontSize: 12,
                    fontWeight: teamRow.rank === 1 ? '700' : '500',
                    color:
                      teamRow.rank === 1 ? COLORS.text : COLORS.textSecondary,
                  },
                ]}
              >
                {timeLabel}
              </Text>
            </View>
          );
        })}

        {hasMoreTeams && (
          <Pressable
            onPress={() => setShowAll(true)}
            style={({ pressed }) => ({
              borderTopWidth: 1,
              borderTopColor: COLORS.border,
              backgroundColor: pressed
                ? COLORS.surfaceHover
                : COLORS.surfaceInset,
              paddingVertical: 11,
              alignItems: 'center',
            })}
            accessibilityRole="button"
          >
            <Text
              style={[
                TABULAR_NUMS,
                { fontSize: 12, fontWeight: '700', color: COLORS.cycling },
              ]}
            >
              Voir tout ({allTeams.length})
            </Text>
          </Pressable>
        )}
      </View>
    );
  }

  if (rankedRows.length === 0 && nonFinishers.length === 0) {
    return (
      <View
        style={{
          borderRadius: RADIUS.tile,
          borderWidth: 1,
          borderColor: COLORS.border,
          backgroundColor: COLORS.surface,
          padding: 20,
          alignItems: 'center',
        }}
      >
        <Text style={{ fontSize: 13, color: COLORS.textMuted }}>
          Aucun résultat disponible.
        </Text>
      </View>
    );
  }

  const visibleRows = showAll ? rankedRows : rankedRows.slice(0, maxInitialRows);
  const hasMoreRows = !showAll && rankedRows.length > maxInitialRows;

  return (
    <View style={{ gap: 10 }}>
      <View
        style={{
          borderRadius: RADIUS.tile,
          borderWidth: 1,
          borderColor: COLORS.border,
          backgroundColor: COLORS.surface,
          overflow: 'hidden',
        }}
      >
        {/* Header Row */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            borderBottomWidth: 1,
            borderBottomColor: COLORS.border,
            backgroundColor: COLORS.surfaceInset,
            paddingHorizontal: 10,
            paddingVertical: 8,
          }}
        >
          <Text
            style={{
              width: 34,
              marginRight: 6,
              textAlign: 'center',
              fontSize: 10.5,
              fontWeight: '700',
              textTransform: 'uppercase',
              letterSpacing: 0.6,
              color: COLORS.textMuted,
            }}
          >
            #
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
            Coureur
          </Text>
          <Text
            style={{
              width: 86,
              textAlign: 'right',
              fontSize: 10.5,
              fontWeight: '700',
              textTransform: 'uppercase',
              letterSpacing: 0.6,
              color: COLORS.textMuted,
            }}
          >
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

          const baseBg = isFavorite
            ? COLORS.warnSoft
            : isFrench
              ? COLORS.frenchSoft
              : index % 2 === 1
                ? COLORS.zebra
                : 'transparent';

          const leftAccent = isFavorite
            ? COLORS.cycling
            : isFrench
              ? COLORS.french
              : undefined;

          const rowStyle: ViewStyle = {
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 10,
            paddingVertical: 8.5,
            backgroundColor: baseBg,
            borderBottomWidth: index < visibleRows.length - 1 ? 1 : 0,
            borderBottomColor: COLORS.borderSubtle,
            ...(leftAccent
              ? {
                  borderLeftWidth: 3,
                  borderLeftColor: leftAccent,
                  paddingLeft: 7,
                }
              : {}),
          };

          const rowContent = (
            <>
              <RankCell rank={row.rank} />

              <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  {flagEmoji ? (
                    <Text style={{ fontSize: 13 }}>{flagEmoji}</Text>
                  ) : null}
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight:
                        isFavorite || row.rank === 1 ? '700' : '600',
                      color: isFavorite ? COLORS.warnText : COLORS.text,
                      flexShrink: 1,
                    }}
                    numberOfLines={1}
                  >
                    {riderName}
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
                        style={{
                          fontSize: 9,
                          fontWeight: '800',
                          color: COLORS.french,
                        }}
                      >
                        FR
                      </Text>
                    </View>
                  ) : null}
                </View>

                {rider?.team ? (
                  <Text
                    style={{
                      marginTop: 1,
                      fontSize: 11,
                      color: COLORS.textMuted,
                    }}
                    numberOfLines={1}
                  >
                    {rider.team}
                  </Text>
                ) : null}
              </View>

              <Text
                style={[
                  TABULAR_NUMS,
                  {
                    width: 86,
                    textAlign: 'right',
                    fontSize: 12,
                    fontWeight: row.rank === 1 ? '700' : '500',
                    color:
                      row.rank === 1 ? COLORS.text : COLORS.textSecondary,
                  },
                ]}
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
                style={({ pressed }) => [
                  rowStyle,
                  pressed ? { backgroundColor: COLORS.surfaceHover } : undefined,
                ]}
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
              style={rowStyle}
            >
              {rowContent}
            </View>
          );
        })}

        {/* Expand All Button */}
        {hasMoreRows && (
          <Pressable
            onPress={() => setShowAll(true)}
            style={({ pressed }) => ({
              borderTopWidth: 1,
              borderTopColor: COLORS.border,
              backgroundColor: pressed
                ? COLORS.surfaceHover
                : COLORS.surfaceInset,
              paddingVertical: 11,
              alignItems: 'center',
            })}
            accessibilityRole="button"
          >
            <Text
              style={[
                TABULAR_NUMS,
                { fontSize: 12, fontWeight: '700', color: COLORS.cycling },
              ]}
            >
              Voir tout ({rankedRows.length})
            </Text>
          </Pressable>
        )}
      </View>

      {/* Non-Finishers Collapsible Footer */}
      {nonFinishers.length > 0 && (
        <View
          style={{
            borderRadius: RADIUS.tile,
            borderWidth: 1,
            borderColor: COLORS.border,
            backgroundColor: COLORS.surface,
            overflow: 'hidden',
          }}
        >
          <Pressable
            onPress={() => setShowNonFinishers((prev) => !prev)}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 12,
              paddingVertical: 10,
              backgroundColor: pressed ? COLORS.surfaceHover : 'transparent',
            })}
            accessibilityRole="button"
          >
            <Text
              style={[
                TABULAR_NUMS,
                { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
              ]}
            >
              Abandons / Non classés ({nonFinishers.length})
            </Text>
            {showNonFinishers ? (
              <ChevronUp size={16} color={COLORS.textMuted} />
            ) : (
              <ChevronDown size={16} color={COLORS.textMuted} />
            )}
          </Pressable>

          {showNonFinishers && (
            <View
              style={{
                borderTopWidth: 1,
                borderTopColor: COLORS.border,
              }}
            >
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

                const dnfStyle: ViewStyle = {
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                  backgroundColor: isFavorite
                    ? COLORS.warnSoft
                    : isFrench
                      ? COLORS.frenchSoft
                      : index % 2 === 1
                        ? COLORS.zebra
                        : 'transparent',
                  borderBottomWidth: index < nonFinishers.length - 1 ? 1 : 0,
                  borderBottomColor: COLORS.borderSubtle,
                  ...(isFavorite
                    ? {
                        borderLeftWidth: 3,
                        borderLeftColor: COLORS.cycling,
                        paddingLeft: 7,
                      }
                    : isFrench
                      ? {
                          borderLeftWidth: 3,
                          borderLeftColor: COLORS.french,
                          paddingLeft: 7,
                        }
                      : {}),
                };

                const inner = (
                  <>
                    <View style={{ width: 44, marginRight: 6 }}>
                      <View
                        style={{
                          alignSelf: 'flex-start',
                          borderRadius: 5,
                          backgroundColor: COLORS.surfaceElevated,
                          borderWidth: 1,
                          borderColor: COLORS.border,
                          paddingHorizontal: 5,
                          paddingVertical: 1.5,
                        }}
                      >
                        <Text
                          style={[
                            TABULAR_NUMS,
                            {
                              fontSize: 10,
                              fontWeight: '700',
                              color: COLORS.textMuted,
                            },
                          ]}
                        >
                          {statusLabel}
                        </Text>
                      </View>
                    </View>

                    <View
                      style={{
                        flex: 1,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        minWidth: 0,
                      }}
                    >
                      {flagEmoji ? (
                        <Text style={{ fontSize: 12 }}>{flagEmoji}</Text>
                      ) : null}
                      <Text
                        style={{
                          fontSize: 12.5,
                          color: COLORS.textSecondary,
                          flexShrink: 1,
                        }}
                        numberOfLines={1}
                      >
                        {riderName}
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
                            style={{
                              fontSize: 9,
                              fontWeight: '800',
                              color: COLORS.french,
                            }}
                          >
                            FR
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {rider?.team ? (
                      <Text
                        style={{
                          marginLeft: 8,
                          maxWidth: 110,
                          textAlign: 'right',
                          fontSize: 11,
                          color: COLORS.textMuted,
                        }}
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
                      style={({ pressed }) => [
                        dnfStyle,
                        pressed
                          ? { backgroundColor: COLORS.surfaceHover }
                          : undefined,
                      ]}
                      accessibilityRole="button"
                    >
                      {inner}
                    </Pressable>
                  );
                }

                return (
                  <View
                    key={`dnf-${row.rider_id}-${index}`}
                    style={dnfStyle}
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
