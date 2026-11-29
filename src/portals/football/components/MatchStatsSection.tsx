import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { COLORS, RADIUS, TABULAR_NUMS } from '@/ui/theme';
import { flagCodeToEmoji } from '../api';
import type { MatchStat, MatchTeam, ResolvedMatchColors } from '../types';

export interface TeamColorToken {
  fond: string;
  encre?: string;
  ink?: string;
  bord?: string | null;
  texte?: string;
}

export type MatchColorsProp =
  | { home: TeamColorToken; away: TeamColorToken }
  | ResolvedMatchColors;

export type StatsPeriodKey = 'all' | '1st' | '2nd';

export interface MatchStatsSectionProps {
  statsByPeriod: {
    all?: MatchStat[];
    '1st'?: MatchStat[];
    '2nd'?: MatchStat[];
  };
  homeTeam: MatchTeam;
  awayTeam: MatchTeam;
  colors: MatchColorsProp;
  hasOpta?: boolean;
}

const STAT_GROUPS: ReadonlyArray<readonly [string, readonly string[]]> = [
  [
    'TIRS',
    [
      'xgot',
      'xg_sans_penalty',
      'attempts',
      'attempts_on_target',
      'attempts_off_target',
      'attempts_blocked',
      'shot_in_penalty_area',
      'big_chances',
      'woodwork',
    ],
  ],
  [
    'CONSTRUCTION / PASSES',
    [
      'xa',
      'passes_attempted',
      'passes_completed',
      'passes_accuracy',
      'key_passes',
      'delivery_into_penalty_area',
      'box_entries',
      'final_third_entries',
      'touches_opp_box',
      'cross_attempted',
      'long_balls',
    ],
  ],
  ['ATTAQUE', ['attacks', 'counterattack', 'dribbles', 'corners', 'offsides']],
  [
    'DÉFENSE / GARDIEN',
    [
      'saves',
      'recovered_ball',
      'tackles',
      'tackles_won',
      'interceptions',
      'clearances',
      'duels_won',
      'aerials_won',
      'ppda',
    ],
  ],
  ['DISCIPLINE', ['fouls_committed', 'yellow_cards', 'red_cards']],
  ['PHYSIQUE', ['distance_covered', 'top_speed', 'sprints']],
];

const XG_KEYS = new Set(['xg', 'xgot', 'xg_sans_penalty', 'xa']);

const PERIOD_OPTIONS: ReadonlyArray<{ key: StatsPeriodKey; label: string }> = [
  { key: 'all', label: 'Match complet' },
  { key: '1st', label: '1re mi-temps' },
  { key: '2nd', label: '2e mi-temps' },
];

function resolvePair(colors: MatchColorsProp): {
  home: TeamColorToken;
  away: TeamColorToken;
} {
  if ('home' in colors) {
    return { home: colors.home, away: colors.away };
  }
  return { home: colors.dom, away: colors.ext };
}

function resolveInk(color: TeamColorToken): string {
  return color.encre ?? color.ink ?? color.fond;
}

function formatFrenchNumber(value: number, forceTwoDecimals: boolean): string {
  if (!Number.isFinite(value)) {
    return '—';
  }
  if (forceTwoDecimals) {
    return value.toFixed(2).replace('.', ',');
  }
  if (Number.isInteger(value)) {
    return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
  }
  return value.toFixed(1).replace(/\.0$/, '').replace('.', ',');
}

function fmtStat(
  value: number,
  isPct: boolean,
  forceTwoDecimals: boolean,
): string {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return '—';
  }
  const formatted = formatFrenchNumber(num, forceTwoDecimals);
  return isPct ? `${formatted}\u202f%` : formatted;
}

interface StatRowProps {
  stat: MatchStat;
  homeColor: TeamColorToken;
  awayColor: TeamColorToken;
  homeInk: string;
  awayInk: string;
  isLast: boolean;
}

function StatRow({
  stat,
  homeColor,
  awayColor,
  homeInk,
  awayInk,
  isLast,
}: StatRowProps) {
  const h = Number(stat.home);
  const a = Number(stat.away);
  const isPct = /\(%\)/.test(stat.label || '');
  const cleanLabel = String(stat.label || '').replace(/\s*\(%\)/, '');
  const isDec = XG_KEYS.has(stat.key);

  const safeH = Number.isFinite(h) ? h : 0;
  const safeA = Number.isFinite(a) ? a : 0;
  const total = safeH + safeA;
  const hp = total > 0 ? Math.round((safeH / total) * 100) : 0;
  const ap = total > 0 ? 100 - hp : 0;

  const homeLeading = safeH > safeA;
  const awayLeading = safeA > safeH;
  const isTie = safeH === safeA;

  const homeTextStyle = homeLeading
    ? [styles.statVal, TABULAR_NUMS, styles.statValBold, { color: homeInk }]
    : isTie
      ? [styles.statVal, TABULAR_NUMS, styles.statValTie]
      : [styles.statVal, TABULAR_NUMS];

  const awayTextStyle = awayLeading
    ? [
        styles.statVal,
        styles.statValAway,
        TABULAR_NUMS,
        styles.statValBold,
        { color: awayInk },
      ]
    : isTie
      ? [styles.statVal, styles.statValAway, TABULAR_NUMS, styles.statValTie]
      : [styles.statVal, styles.statValAway, TABULAR_NUMS];

  return (
    <View style={[styles.statRow, isLast ? styles.statRowLast : null]}>
      <View style={styles.statTop}>
        <Text style={homeTextStyle} numberOfLines={1}>
          {fmtStat(stat.home, isPct, isDec)}
        </Text>
        <Text style={styles.statLabel} numberOfLines={2}>
          {cleanLabel}
        </Text>
        <Text style={awayTextStyle} numberOfLines={1}>
          {fmtStat(stat.away, isPct, isDec)}
        </Text>
      </View>

      <View style={styles.barRow}>
        <View style={[styles.barHalf, styles.barHalfLeft]}>
          <View
            style={[
              styles.barFill,
              {
                width: `${hp}%`,
                backgroundColor: homeColor.fond,
                opacity: awayLeading ? 0.35 : 1,
                borderColor: homeColor.bord ?? 'transparent',
                borderWidth: homeColor.bord ? 0.75 : 0,
              },
            ]}
          />
        </View>
        <View style={[styles.barHalf, styles.barHalfRight]}>
          <View
            style={[
              styles.barFill,
              {
                width: `${ap}%`,
                backgroundColor: awayColor.fond,
                opacity: homeLeading ? 0.35 : 1,
                borderColor: awayColor.bord ?? 'transparent',
                borderWidth: awayColor.bord ? 0.75 : 0,
              },
            ]}
          />
        </View>
      </View>
    </View>
  );
}

export function MatchStatsSection({
  statsByPeriod,
  homeTeam,
  awayTeam,
  colors,
  hasOpta,
}: MatchStatsSectionProps) {
  const hasHalves =
    (statsByPeriod['1st']?.length ?? 0) > 0 &&
    (statsByPeriod['2nd']?.length ?? 0) > 0;

  const [selectedPeriod, setSelectedPeriod] = useState<StatsPeriodKey>('all');
  const activePeriod: StatsPeriodKey = hasHalves ? selectedPeriod : 'all';

  const { home: homeColor, away: awayColor } = resolvePair(colors);
  const homeInk = resolveInk(homeColor);
  const awayInk = resolveInk(awayColor);

  const homeFlag = flagCodeToEmoji(homeTeam.flag || homeTeam.country);
  const awayFlag = flagCodeToEmoji(awayTeam.flag || awayTeam.country);
  const homeShort = homeTeam.short || homeTeam.name;
  const awayShort = awayTeam.short || awayTeam.name;

  const items = statsByPeriod[activePeriod] ?? [];

  const { possessionStat, xgStat, groupedSections } = useMemo(() => {
    const poss = items.find(
      (s) =>
        s.key === 'ball_possession' &&
        Number.isFinite(Number(s.home)) &&
        Number.isFinite(Number(s.away)) &&
        Number(s.home) + Number(s.away) > 0,
    );

    const xg =
      activePeriod === 'all'
        ? items.find(
            (s) =>
              s.key === 'xg' &&
              Number.isFinite(Number(s.home)) &&
              Number.isFinite(Number(s.away)),
          )
        : undefined;

    const used = new Set<string>();
    if (poss) used.add('ball_possession');
    if (xg) used.add('xg');

    const sections: Array<{ title: string; rows: MatchStat[] }> = [];
    for (const [title, keys] of STAT_GROUPS) {
      const keySet = new Set(keys);
      const rows = items.filter((s) => keySet.has(s.key));
      if (rows.length > 0) {
        rows.forEach((s) => used.add(s.key));
        sections.push({ title, rows });
      }
    }

    const rest = items.filter((s) => !used.has(s.key));
    if (rest.length > 0) {
      sections.push({ title: 'AUTRES', rows: rest });
    }

    return { possessionStat: poss, xgStat: xg, groupedSections: sections };
  }, [items, activePeriod]);

  return (
    <View style={styles.container}>
      {hasHalves && (
        <View style={styles.periodPills}>
          {PERIOD_OPTIONS.map((opt) => {
            const isActive = activePeriod === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                activeOpacity={0.78}
                onPress={() => setSelectedPeriod(opt.key)}
                style={[
                  styles.periodPill,
                  isActive ? styles.periodPillActive : styles.periodPillInactive,
                ]}
              >
                <Text
                  style={[
                    styles.periodPillText,
                    isActive
                      ? styles.periodPillTextActive
                      : styles.periodPillTextInactive,
                  ]}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {items.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>Statistiques indisponibles.</Text>
        </View>
      ) : (
        <>
          <View style={styles.teamHeader}>
            <View style={styles.teamSide}>
              <View
                style={[
                  styles.swatch,
                  {
                    backgroundColor: homeColor.fond,
                    borderColor: homeColor.bord ?? 'transparent',
                    borderWidth: homeColor.bord ? 1 : 0,
                  },
                ]}
              />
              {homeFlag ? <Text style={styles.flag}>{homeFlag}</Text> : null}
              <Text
                style={[styles.teamName, { color: homeInk }]}
                numberOfLines={1}
              >
                {homeShort}
              </Text>
            </View>

            <View style={[styles.teamSide, styles.teamSideAway]}>
              <Text
                style={[styles.teamName, styles.teamNameAway, { color: awayInk }]}
                numberOfLines={1}
              >
                {awayShort}
              </Text>
              {awayFlag ? <Text style={styles.flag}>{awayFlag}</Text> : null}
              <View
                style={[
                  styles.swatch,
                  {
                    backgroundColor: awayColor.fond,
                    borderColor: awayColor.bord ?? 'transparent',
                    borderWidth: awayColor.bord ? 1 : 0,
                  },
                ]}
              />
            </View>
          </View>

          {possessionStat && (() => {
            const hVal = Math.max(0, Number(possessionStat.home));
            const aVal = Math.max(0, Number(possessionStat.away));
            return (
              <View style={styles.kpiCard}>
                <Text style={styles.kpiTitle}>POSSESSION</Text>
                <View style={styles.kpiVals}>
                  <Text style={[styles.kpiValue, TABULAR_NUMS, { color: homeInk }]}>
                    {fmtStat(possessionStat.home, true, false)}
                  </Text>
                  <Text style={[styles.kpiValue, TABULAR_NUMS, { color: awayInk }]}>
                    {fmtStat(possessionStat.away, true, false)}
                  </Text>
                </View>
                <View style={styles.kpiBar}>
                  <View
                    style={[
                      styles.kpiBarSegment,
                      {
                        flex: Math.max(0.01, hVal),
                        backgroundColor: homeColor.fond,
                        borderColor: homeColor.bord ?? 'transparent',
                        borderWidth: homeColor.bord ? 1 : 0,
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.kpiBarSegment,
                      {
                        flex: Math.max(0.01, aVal),
                        backgroundColor: awayColor.fond,
                        borderColor: awayColor.bord ?? 'transparent',
                        borderWidth: awayColor.bord ? 1 : 0,
                      },
                    ]}
                  />
                </View>
              </View>
            );
          })()}

          {xgStat && (() => {
            const hVal = Math.max(0, Number(xgStat.home));
            const aVal = Math.max(0, Number(xgStat.away));
            const total = hVal + aVal;
            const hFlex = total > 0 ? Math.max(0.01, hVal) : 1;
            const aFlex = total > 0 ? Math.max(0.01, aVal) : 1;
            return (
              <View style={[styles.kpiCard, styles.kpiCardSpaced]}>
                <Text style={styles.kpiTitle}>BUTS ATTENDUS (xG)</Text>
                <View style={styles.kpiVals}>
                  <Text style={[styles.kpiValue, TABULAR_NUMS, { color: homeInk }]}>
                    {fmtStat(xgStat.home, false, true)}
                  </Text>
                  <Text style={[styles.kpiValue, TABULAR_NUMS, { color: awayInk }]}>
                    {fmtStat(xgStat.away, false, true)}
                  </Text>
                </View>
                <View style={styles.kpiBar}>
                  <View
                    style={[
                      styles.kpiBarSegment,
                      {
                        flex: hFlex,
                        backgroundColor: homeColor.fond,
                        borderColor: homeColor.bord ?? 'transparent',
                        borderWidth: homeColor.bord ? 1 : 0,
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.kpiBarSegment,
                      {
                        flex: aFlex,
                        backgroundColor: awayColor.fond,
                        borderColor: awayColor.bord ?? 'transparent',
                        borderWidth: awayColor.bord ? 1 : 0,
                      },
                    ]}
                  />
                </View>
              </View>
            );
          })()}

          {groupedSections.map((group) => (
            <View key={group.title} style={styles.sectionBlock}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>{group.title}</Text>
                <View style={styles.sectionRule} />
              </View>
              {group.rows.map((stat, idx) => (
                <StatRow
                  key={`${group.title}-${stat.key}-${idx}`}
                  stat={stat}
                  homeColor={homeColor}
                  awayColor={awayColor}
                  homeInk={homeInk}
                  awayInk={awayInk}
                  isLast={idx === group.rows.length - 1}
                />
              ))}
            </View>
          ))}

          {hasOpta !== undefined && (
            <Text style={styles.sourceNote}>
              {activePeriod !== 'all'
                ? `Par mi-temps : décompte des actions ${hasOpta ? 'Opta (ESPN)' : 'officielles UEFA'} de la période.`
                : `Source : ${hasOpta ? 'ESPN (données Opta)' : 'statistiques officielles UEFA'}.`}
            </Text>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  periodPills: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  periodPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  periodPillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  periodPillInactive: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
  },
  periodPillText: {
    fontSize: 12,
  },
  periodPillTextActive: {
    color: COLORS.onBright,
    fontWeight: '700',
  },
  periodPillTextInactive: {
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  teamHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 10,
    marginBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  teamSide: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  teamSideAway: {
    justifyContent: 'flex-end',
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  flag: {
    fontSize: 13,
  },
  teamName: {
    fontSize: 13,
    fontWeight: '800',
    flexShrink: 1,
  },
  teamNameAway: {
    textAlign: 'right',
  },
  kpiCard: {
    backgroundColor: COLORS.surfaceInset,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.tile,
    padding: 14,
  },
  kpiCardSpaced: {
    marginTop: 8,
  },
  kpiTitle: {
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    letterSpacing: 0.6,
  },
  kpiVals: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: 4,
    marginBottom: 10,
  },
  kpiValue: {
    fontSize: 26,
    fontWeight: '800',
    lineHeight: 30,
  },
  kpiBar: {
    flexDirection: 'row',
    height: 10,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
    gap: 3,
  },
  kpiBarSegment: {
    height: '100%',
  },
  sectionBlock: {
    marginTop: 18,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: COLORS.textMuted,
  },
  sectionRule: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  statRow: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  statRowLast: {
    borderBottomWidth: 0,
  },
  statTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
  },
  statVal: {
    width: 56,
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.textMuted,
  },
  statValAway: {
    textAlign: 'right',
  },
  statValBold: {
    fontWeight: '800',
  },
  statValTie: {
    fontWeight: '800',
    color: COLORS.text,
  },
  statLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12,
    color: COLORS.textMuted,
    lineHeight: 16,
  },
  barRow: {
    flexDirection: 'row',
    gap: 3,
    marginTop: 6,
  },
  barHalf: {
    flex: 1,
    height: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceElevated,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  barHalfLeft: {
    justifyContent: 'flex-end',
  },
  barHalfRight: {
    justifyContent: 'flex-start',
  },
  barFill: {
    height: '100%',
    borderRadius: RADIUS.pill,
  },
  emptyCard: {
    backgroundColor: COLORS.surfaceInset,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.tile,
    padding: 16,
  },
  emptyText: {
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  sourceNote: {
    marginTop: 14,
    fontSize: 11,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 16,
  },
});
