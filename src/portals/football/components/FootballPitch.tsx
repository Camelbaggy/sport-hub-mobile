import React, { useCallback, useMemo, useState } from 'react';
import {
  LayoutChangeEvent,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Rect, Stop } from 'react-native-svg';
import { COLORS, RADIUS, TABULAR_NUMS } from '../../../ui/theme';
import { normalizeHex, pickTextColor } from '../colors';
import type { LineupStarter, LineupSub, MatchTeam, StyledTeamColor } from '../types';

export type PitchTeamColor = Pick<StyledTeamColor, 'fond'> & {
  texte?: StyledTeamColor['texte'] | string;
  bord?: string | null;
  encre?: string;
  ink?: string;
};

export type ResolvedTeamColors = PitchTeamColor;

export interface FootballPitchProps {
  homeTeam: MatchTeam;
  awayTeam: MatchTeam;
  homeFormation?: string | null;
  awayFormation?: string | null;
  homeStarters: LineupStarter[];
  awayStarters: LineupStarter[];
  homeSubs: LineupSub[];
  awaySubs: LineupSub[];
  homeCoach?: string | null;
  awayCoach?: string | null;
  colors: { home: PitchTeamColor; away: PitchTeamColor };
  spoilerHidden?: boolean;
  onSelectPlayer?: (
    playerId: string | null | undefined,
    playerName: string,
    side: 'home' | 'away',
  ) => void;
}

interface PlacedPlayer {
  key: string;
  player: LineupStarter;
  side: 'home' | 'away';
  displayName: string;
  x: number;
  y: number;
  hw: number;
  hh: number;
}

interface RatingStyle {
  bg: string;
  fg: string;
}

function getRatingColors(rating: number): RatingStyle {
  if (rating >= 8) return { bg: '#38BDF8', fg: '#0B0F17' };
  if (rating >= 7) return { bg: '#22C55E', fg: '#0B0F17' };
  if (rating >= 6) return { bg: '#EAB308', fg: '#0B0F17' };
  if (rating >= 5) return { bg: '#F97316', fg: '#0B0F17' };
  return { bg: '#EF4444', fg: '#FFFFFF' };
}

function resolveShirtTextColor(color: PitchTeamColor): string {
  if (color.texte) {
    return color.texte.toLowerCase() === '#000000' ? '#0B0F17' : '#FFFFFF';
  }
  const normalized = normalizeHex(color.fond);
  if (!normalized) return '#FFFFFF';
  return pickTextColor(normalized) === '#000000' ? '#0B0F17' : '#FFFFFF';
}

function resolveInkColor(color: PitchTeamColor): string {
  return color.ink ?? color.encre ?? COLORS.text;
}

function lineupRows(
  list: LineupStarter[],
  formation: string | null | undefined,
  side: 'home' | 'away',
): LineupStarter[][] {
  if (!list.length) return [];

  const depth = (p: LineupStarter): number =>
    side === 'home' ? (p.y ?? 50) : 100 - (p.y ?? 50);

  let gk = list.find((p) => p.pos === 'GOALKEEPER');
  if (!gk) {
    gk = list.reduce((best, p) => (depth(p) < depth(best) ? p : best), list[0]);
  }

  const out = list
    .filter((p) => p !== gk)
    .sort((a, b) => depth(a) - depth(b) || (a.x ?? 50) - (b.x ?? 50));

  const counts = String(formation || '')
    .split('-')
    .map((part) => Number(part.trim()));

  let rows: LineupStarter[][] = [];
  if (
    counts.length > 0 &&
    counts.every((n) => Number.isFinite(n) && n > 0) &&
    counts.reduce((acc, n) => acc + n, 0) === out.length
  ) {
    let idx = 0;
    for (const n of counts) {
      rows.push(out.slice(idx, idx + n));
      idx += n;
    }
  } else {
    for (const p of out) {
      const last = rows[rows.length - 1];
      if (last && depth(p) - depth(last[last.length - 1]) <= 3.5) {
        last.push(p);
      } else {
        rows.push([p]);
      }
    }
  }

  rows = rows.map((row) =>
    row.slice().sort((a, b) => (a.x ?? 50) - (b.x ?? 50)),
  );

  return gk ? [[gk], ...rows] : rows;
}

function estimateLabelWidth(text: string): number {
  return Math.ceil(text.length * 6.0) + 12;
}

function pickShortDisplayName(
  player: LineupStarter,
  rowCount: number,
  pitchWidth: number,
): string {
  const prefix = (player.captain ? '© ' : '') + (player.potm ? '⭐ ' : '');
  const maxW = Math.min(84, Math.max(48, (pitchWidth - 8) / Math.max(1, rowCount) - 8));
  const raw = String(player.name || '').trim();
  const words = raw.split(/\s+/).filter(Boolean);

  const candidates: string[] = [raw];
  if (words.length > 1) {
    candidates.push(`${words[0][0]}. ${words.slice(1).join(' ')}`);
    candidates.push(`${words[0][0]}. ${words[words.length - 1]}`);
    candidates.push(words[words.length - 1]);
  }
  const lastCand = candidates[candidates.length - 1] ?? raw;
  if (/\S-\S/.test(lastCand)) {
    candidates.push(lastCand.replace(/-(\S)\S*$/, '-$1.'));
  }

  for (const cand of candidates) {
    if (estimateLabelWidth(prefix + cand) <= maxW) {
      return cand;
    }
  }

  return candidates[candidates.length - 1] ?? raw;
}

function computePitchLayout(
  homeRows: LineupStarter[][],
  awayRows: LineupStarter[][],
  pitchWidth: number,
  spoilerHidden: boolean,
): { halfHeight: number; totalHeight: number; nodes: PlacedPlayer[] } {
  const rMax = Math.max(1, homeRows.length, awayRows.length);
  const halfHeight = Math.max(265, 24 + 56 * rMax);
  const totalHeight = halfHeight * 2;

  const sides: Array<{ side: 'home' | 'away'; rows: LineupStarter[][] }> = [
    { side: 'home', rows: homeRows },
    { side: 'away', rows: awayRows },
  ];

  interface WorkingPoint {
    key: string;
    player: LineupStarter;
    side: 'home' | 'away';
    displayName: string;
    x: number;
    y: number;
    y0: number;
    hw: number;
    hh: number;
  }

  const pts: WorkingPoint[] = [];

  for (const s of sides) {
    const rowTotal = s.rows.length;
    s.rows.forEach((row, rIdx) => {
      const k = row.length;
      row.forEach((p, i) => {
        const displayName = pickShortDisplayName(p, k, pitchWidth);
        const prefix = (p.captain ? '© ' : '') + (p.potm ? '★ ' : '');
        const labelW = Math.min(104, Math.max(46, estimateLabelWidth(prefix + displayName) + 12));
        const hasRating = p.rating != null && !spoilerHidden;
        const minDotW = hasRating ? 54 : 36;
        const nodeW = Math.max(minDotW, labelW);
        const nodeH = p.subbed_out ? 68 : 54;
        const hw = nodeW / 2;
        const hh = nodeH / 2;

        const c0 = 34;
        const c1 = halfHeight - 34;
        const yr = rowTotal > 1 ? c0 + ((c1 - c0) * rIdx) / (rowTotal - 1) : c0;
        const y0 = s.side === 'home' ? yr : totalHeight - yr;

        let x: number;
        if (k === 1) {
          x = Math.max(0.2, Math.min(0.8, (p.x ?? 50) / 100)) * pitchWidth;
        } else {
          x = pitchWidth * (0.13 + (0.74 * i) / (k - 1));
        }

        const clampedX = Math.max(hw + 4, Math.min(pitchWidth - hw - 4, x));

        pts.push({
          key: `${s.side}-${p.id || p.number || p.name}-${rIdx}-${i}`,
          player: p,
          side: s.side,
          displayName,
          x: clampedX,
          y: y0,
          y0,
          hw,
          hh,
        });
      });
    });
  }

  const gap = 3;
  const maxVertDrift = 16;

  for (let iter = 0; iter < 80; iter += 1) {
    let moved = false;

    for (let a = 0; a < pts.length; a += 1) {
      for (let b = a + 1; b < pts.length; b += 1) {
        const A = pts[a];
        const B = pts[b];
        const dx = B.x - A.x;
        const dy = B.y - A.y;
        const ox = A.hw + B.hw + gap - Math.abs(dx);
        const oy = A.hh + B.hh + gap - Math.abs(dy);

        if (ox > 0 && oy > 0) {
          moved = true;
          if (ox <= oy * 1.4 || Math.abs(dy) < 6) {
            const dir = dx === 0 ? (a % 2 === 0 ? -1 : 1) : Math.sign(dx);
            A.x -= (dir * ox) / 2;
            B.x += (dir * ox) / 2;
          } else {
            const dir = dy === 0 ? (a % 2 === 0 ? -1 : 1) : Math.sign(dy);
            A.y -= (dir * oy) / 2;
            B.y += (dir * oy) / 2;
          }
        }
      }
    }

    for (const P of pts) {
      P.x = Math.max(P.hw + 4, Math.min(pitchWidth - P.hw - 4, P.x));
      P.y = Math.max(P.y0 - maxVertDrift, Math.min(P.y0 + maxVertDrift, P.y));
      if (P.side === 'home') {
        P.y = Math.max(P.hh + 4, Math.min(halfHeight - P.hh - 4, P.y));
      } else {
        P.y = Math.max(halfHeight + P.hh + 4, Math.min(totalHeight - P.hh - 4, P.y));
      }
    }

    if (!moved) break;
  }

  return {
    halfHeight,
    totalHeight,
    nodes: pts.map(({ y0: _y0, ...rest }) => rest),
  };
}

export const FootballPitch: React.FC<FootballPitchProps> = ({
  homeTeam,
  awayTeam,
  homeFormation,
  awayFormation,
  homeStarters,
  awayStarters,
  homeSubs,
  awaySubs,
  homeCoach,
  awayCoach,
  colors,
  spoilerHidden = false,
  onSelectPlayer,
}) => {
  const [pitchWidth, setPitchWidth] = useState<number>(340);

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const innerW = Math.max(240, Math.round(e.nativeEvent.layout.width - 4));
    setPitchWidth((prev) => (Math.abs(prev - innerW) >= 1 ? innerW : prev));
  }, []);

  const resolvedHomeFormation = homeFormation ?? homeTeam.formation ?? null;
  const resolvedAwayFormation = awayFormation ?? awayTeam.formation ?? null;

  const homeRows = useMemo(
    () => lineupRows(homeStarters, resolvedHomeFormation, 'home'),
    [homeStarters, resolvedHomeFormation],
  );

  const awayRows = useMemo(
    () => lineupRows(awayStarters, resolvedAwayFormation, 'away'),
    [awayStarters, resolvedAwayFormation],
  );

  const layout = useMemo(
    () => computePitchLayout(homeRows, awayRows, pitchWidth, spoilerHidden),
    [homeRows, awayRows, pitchWidth, spoilerHidden],
  );

  const homeTextOnShirt = useMemo(
    () => resolveShirtTextColor(colors.home),
    [colors.home],
  );
  const awayTextOnShirt = useMemo(
    () => resolveShirtTextColor(colors.away),
    [colors.away],
  );

  const homeInk = useMemo(() => resolveInkColor(colors.home), [colors.home]);
  const awayInk = useMemo(() => resolveInkColor(colors.away), [colors.away]);

  if (!homeStarters.length && !awayStarters.length) {
    return (
      <View style={styles.emptyBox}>
        <Text style={styles.emptyText}>Compositions indisponibles.</Text>
      </View>
    );
  }

  const W = pitchWidth;
  const Hh = layout.halfHeight;
  const Hc = layout.totalHeight;
  const stripeCount = 10;
  const stripeH = Hc / stripeCount;
  const penW = W * 0.56;
  const penH = Math.min(72, Hh * 0.25);
  const penX = (W - penW) / 2;
  const goalW = W * 0.28;
  const goalH = Math.min(28, Hh * 0.1);
  const goalX = (W - goalW) / 2;
  const lineStroke = 'rgba(255, 255, 255, 0.35)';

  const renderSubsRow = (
    label: string,
    inkColor: string,
    subs: LineupSub[],
    side: 'home' | 'away',
  ) => (
    <View style={styles.subsRow}>
      <Text style={[styles.subsLabel, { color: inkColor }]}>
        Entrés ({label}) :
      </Text>
      {subs.length === 0 ? (
        <Text style={styles.subsEmpty}>—</Text>
      ) : (
        subs.map((sub, idx) => {
          const ratingStyle =
            sub.rating != null && !spoilerHidden
              ? getRatingColors(sub.rating)
              : null;
          return (
            <TouchableOpacity
              key={`${side}-sub-${sub.id || sub.number || sub.name}-${idx}`}
              activeOpacity={0.78}
              disabled={!onSelectPlayer}
              onPress={() => onSelectPlayer?.(sub.id, sub.name, side)}
              style={styles.subChip}
            >
              <Text style={styles.subChipText}>
                {sub.number ? `#${sub.number} ` : ''}
                {sub.potm ? '⭐ ' : ''}
                {sub.name}
                {sub.minute ? ` (${sub.minute})` : ''}
              </Text>
              {ratingStyle && sub.rating != null ? (
                <View
                  style={[
                    styles.subRatingPill,
                    { backgroundColor: ratingStyle.bg },
                  ]}
                >
                  <Text
                    style={[
                      styles.subRatingText,
                      TABULAR_NUMS,
                      { color: ratingStyle.fg },
                    ]}
                  >
                    {Number(sub.rating).toFixed(1)}
                  </Text>
                </View>
              ) : null}
            </TouchableOpacity>
          );
        })
      )}
    </View>
  );

  return (
    <View style={styles.wrapper}>
      {/* Formation header above pitch */}
      <View style={styles.headerRow}>
        <View style={styles.headerSide}>
          <View
            style={[
              styles.swatch,
              {
                backgroundColor: colors.home.fond,
                borderWidth: colors.home.bord ? 1 : 0,
                borderColor: colors.home.bord ?? 'transparent',
              },
            ]}
          />
          <Text style={styles.headerTeam} numberOfLines={1}>
            {homeTeam.short}
          </Text>
          {resolvedHomeFormation ? (
            <Text style={[styles.headerFormation, TABULAR_NUMS]}>
              {resolvedHomeFormation}
            </Text>
          ) : null}
        </View>

        <View style={styles.headerSideRight}>
          {resolvedAwayFormation ? (
            <Text style={[styles.headerFormation, TABULAR_NUMS]}>
              {resolvedAwayFormation}
            </Text>
          ) : null}
          <Text style={styles.headerTeam} numberOfLines={1}>
            {awayTeam.short}
          </Text>
          <View
            style={[
              styles.swatch,
              {
                backgroundColor: colors.away.fond,
                borderWidth: colors.away.bord ? 1 : 0,
                borderColor: colors.away.bord ?? 'transparent',
              },
            ]}
          />
        </View>
      </View>

      {/* 2-Half Green Pitch */}
      <View
        style={[styles.pitchContainer, { height: Hc + 4 }]}
        onLayout={handleLayout}
      >
        <Svg
          width={W}
          height={Hc}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        >
          <Defs>
            <LinearGradient id="pitchBgGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#14532D" />
              <Stop offset="50%" stopColor="#166534" />
              <Stop offset="100%" stopColor="#14532D" />
            </LinearGradient>
          </Defs>

          <Rect x={0} y={0} width={W} height={Hc} fill="url(#pitchBgGrad)" />

          {/* Subtle mowing stripes */}
          {Array.from({ length: stripeCount }).map((_, idx) =>
            idx % 2 === 1 ? (
              <Rect
                key={`stripe-${idx}`}
                x={0}
                y={idx * stripeH}
                width={W}
                height={stripeH}
                fill="rgba(255, 255, 255, 0.032)"
              />
            ) : null,
          )}

          {/* Horizontal midline at 50% */}
          <Line
            x1={0}
            y1={Hh}
            x2={W}
            y2={Hh}
            stroke={lineStroke}
            strokeWidth={1.2}
          />

          {/* 72px center circle & center spot */}
          <Circle
            cx={W / 2}
            cy={Hh}
            r={36}
            stroke={lineStroke}
            strokeWidth={1.2}
            fill="none"
          />
          <Circle
            cx={W / 2}
            cy={Hh}
            r={2.5}
            fill="rgba(255, 255, 255, 0.45)"
          />

          {/* Top penalty box & goal area */}
          <Rect
            x={penX}
            y={0}
            width={penW}
            height={penH}
            stroke={lineStroke}
            strokeWidth={1.2}
            fill="none"
          />
          <Rect
            x={goalX}
            y={0}
            width={goalW}
            height={goalH}
            stroke={lineStroke}
            strokeWidth={1.2}
            fill="none"
          />
          <Circle
            cx={W / 2}
            cy={penH * 0.72}
            r={2}
            fill="rgba(255, 255, 255, 0.4)"
          />

          {/* Bottom penalty box & goal area */}
          <Rect
            x={penX}
            y={Hc - penH}
            width={penW}
            height={penH}
            stroke={lineStroke}
            strokeWidth={1.2}
            fill="none"
          />
          <Rect
            x={goalX}
            y={Hc - goalH}
            width={goalW}
            height={goalH}
            stroke={lineStroke}
            strokeWidth={1.2}
            fill="none"
          />
          <Circle
            cx={W / 2}
            cy={Hc - penH * 0.72}
            r={2}
            fill="rgba(255, 255, 255, 0.4)"
          />
        </Svg>

        {/* Player Nodes */}
        {layout.nodes.map((node) => {
          const isHome = node.side === 'home';
          const teamColors = isHome ? colors.home : colors.away;
          const shirtText = isHome ? homeTextOnShirt : awayTextOnShirt;
          const p = node.player;
          const showRating = p.rating != null && !spoilerHidden;
          const ratingStyle =
            showRating && p.rating != null ? getRatingColors(p.rating) : null;

          return (
            <TouchableOpacity
              key={node.key}
              activeOpacity={0.75}
              disabled={!onSelectPlayer}
              onPress={() => onSelectPlayer?.(p.id, p.name, node.side)}
              style={[
                styles.playerNode,
                {
                  left: node.x - node.hw,
                  top: node.y - node.hh,
                  width: node.hw * 2,
                },
              ]}
            >
              <View style={styles.dotWrap}>
                <View
                  style={[
                    styles.playerDot,
                    {
                      backgroundColor: teamColors.fond,
                      borderColor: teamColors.bord || '#FFFFFF',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.shirtNumber,
                      TABULAR_NUMS,
                      { color: shirtText },
                    ]}
                  >
                    {p.number}
                  </Text>
                </View>

                {ratingStyle && p.rating != null ? (
                  <View
                    style={[
                      styles.ratingPill,
                      { backgroundColor: ratingStyle.bg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.ratingText,
                        TABULAR_NUMS,
                        { color: ratingStyle.fg },
                      ]}
                    >
                      {Number(p.rating).toFixed(1)}
                    </Text>
                  </View>
                ) : null}
              </View>

              <View style={[styles.namePill, { maxWidth: 104, flexDirection: 'row', alignItems: 'center' }]}>
                {p.captain ? (
                  <Text style={styles.nameText}>© </Text>
                ) : null}
                {p.potm ? (
                  <Text style={[styles.nameText, { color: '#FACC15' }]}>★ </Text>
                ) : null}
                <Text style={[styles.nameText, { flexShrink: 1 }]} numberOfLines={1} ellipsizeMode="tail">
                  {node.displayName}
                </Text>
              </View>

              {p.subbed_out ? (
                <View style={styles.subOutPill}>
                  <Text style={[styles.subOutText, TABULAR_NUMS]}>
                    ↓{p.subbed_out}
                  </Text>
                </View>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Compact .subs-list footer */}
      <View style={styles.subsList}>
        {renderSubsRow(homeTeam.short, homeInk, homeSubs, 'home')}
        {renderSubsRow(awayTeam.short, awayInk, awaySubs, 'away')}
        <Text style={styles.coachesText}>
          Entraîneurs : {homeCoach || '—'} / {awayCoach || '—'}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  emptyBox: {
    paddingVertical: 24,
    paddingHorizontal: 16,
    borderRadius: RADIUS.tile,
    backgroundColor: COLORS.surfaceInset,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: '500',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    paddingHorizontal: 2,
    gap: 8,
  },
  headerSide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  headerSideRight: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    flexShrink: 1,
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  headerTeam: {
    color: COLORS.text,
    fontSize: 12.5,
    fontWeight: '700',
  },
  headerFormation: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  pitchContainer: {
    position: 'relative',
    width: '100%',
    borderRadius: RADIUS.tile,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    backgroundColor: '#14532D',
    overflow: 'hidden',
  },
  playerNode: {
    position: 'absolute',
    alignItems: 'center',
    paddingTop: 7,
  },
  dotWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shirtNumber: {
    fontSize: 11,
    fontWeight: '800',
    lineHeight: 13,
  },
  ratingPill: {
    position: 'absolute',
    top: -7,
    right: -13,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
  },
  ratingText: {
    fontSize: 9.5,
    fontWeight: '800',
    lineHeight: 11,
  },
  namePill: {
    marginTop: 2,
    backgroundColor: 'rgba(11, 15, 23, 0.85)',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
    maxWidth: 84,
  },
  nameText: {
    color: '#F1F5F9',
    fontSize: 10.5,
    fontWeight: '600',
    lineHeight: 13,
    textAlign: 'center',
  },
  subOutPill: {
    marginTop: 1,
    backgroundColor: 'rgba(11, 15, 23, 0.9)',
    paddingHorizontal: 4,
    paddingVertical: 0.5,
    borderRadius: 4,
  },
  subOutText: {
    color: '#CBD5E1',
    fontSize: 9.5,
    fontWeight: '700',
    lineHeight: 11,
  },
  subsList: {
    marginTop: 10,
    gap: 6,
  },
  subsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
  },
  subsLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  subsEmpty: {
    color: COLORS.textMuted,
    fontSize: 12,
  },
  subChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 6,
    paddingVertical: 2.5,
  },
  subChipText: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '500',
  },
  subRatingPill: {
    paddingHorizontal: 4,
    paddingVertical: 0.5,
    borderRadius: 4,
  },
  subRatingText: {
    fontSize: 10,
    fontWeight: '800',
    lineHeight: 12,
  },
  coachesText: {
    color: '#94A3B8',
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 2,
  },
});

export default FootballPitch;
