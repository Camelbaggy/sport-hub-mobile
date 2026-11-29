import React, { useId, useMemo, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import { COLORS, RADIUS, TABULAR_NUMS } from '@/ui/theme';
import type {
  MatchEvent,
  MatchMomentumPoint,
  MatchTeam,
  ResolvedMatchColors,
} from '../types';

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

export interface MatchMomentumChartProps {
  momentum: MatchMomentumPoint[];
  events: MatchEvent[];
  homeTeam: MatchTeam;
  awayTeam: MatchTeam;
  colors: MatchColorsProp;
  spoilerHidden?: boolean;
}

const MO = {
  W: 300,
  X0: 5,
  MID: 66,
  AMP: 60,
  BOTTOM: 132,
  VIEW_W: 310,
  VIEW_H: 146,
} as const;

const TICK_MINUTES = [15, 30, 45, 60, 75, 90] as const;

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

function labelOf(point: MatchMomentumPoint): string {
  return point.label || `${point.minute}'`;
}

export function MatchMomentumChart({
  momentum,
  events,
  homeTeam,
  awayTeam,
  colors,
  spoilerHidden = false,
}: MatchMomentumChartProps) {
  const rawUid = useId();
  const uid = rawUid.replace(/[^a-zA-Z0-9]/g, '') || 'mo';

  const [chartWidth, setChartWidth] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const { home: homeColor, away: awayColor } = resolvePair(colors);
  const homeInk = resolveInk(homeColor);
  const awayInk = resolveInk(awayColor);
  const homeShort = homeTeam.short || homeTeam.name;
  const awayShort = awayTeam.short || awayTeam.name;

  const pts = momentum ?? [];
  const n = pts.length;

  const computed = useMemo(() => {
    if (n === 0) {
      return null;
    }
    const { W, X0, MID, AMP } = MO;
    const xOf = (i: number): number =>
      X0 + (n > 1 ? (i * W) / (n - 1) : W / 2);
    const yOf = (v: number): number =>
      MID - (Math.max(-100, Math.min(100, Number(v) || 0)) / 100) * AMP;

    const lineCoords = pts
      .map((p, i) => `${xOf(i).toFixed(2)},${yOf(p.value).toFixed(2)}`)
      .join(' L ');
    const areaPath = `M ${xOf(0).toFixed(2)},${MID} L ${lineCoords} L ${xOf(n - 1).toFixed(2)},${MID} Z`;

    const htIdx = pts.findIndex((p) => p.phase === 'SECOND_HALF');
    const htX =
      htIdx > 0
        ? (xOf(htIdx - 1) + xOf(htIdx)) / 2
        : n > 1
          ? X0 + W / 2
          : null;

    const ticks: Array<{ minute: number; x: number }> = [];
    for (const mn of TICK_MINUTES) {
      if (mn === 45 && htX !== null) {
        continue;
      }
      const idx = pts.findIndex(
        (p) => p.minute === mn && !String(labelOf(p)).includes('+'),
      );
      if (idx >= 0) {
        ticks.push({ minute: mn, x: xOf(idx) });
      }
    }

    const idxOfLabel = (lbl: string, minute: number): number => {
      const exact = pts.findIndex((p) => labelOf(p) === lbl);
      if (exact >= 0) {
        return exact;
      }
      let best = 0;
      let bestDist = Math.abs(pts[0].minute - minute);
      for (let j = 1; j < n; j += 1) {
        const d = Math.abs(pts[j].minute - minute);
        if (d < bestDist) {
          best = j;
          bestDist = d;
        }
      }
      return best;
    };

    const goalMarkers = (events ?? [])
      .filter((e) => e.type === 'goal')
      .map((e, idx) => {
        const ptIdx = idxOfLabel(e.minute_label, e.minute);
        return {
          key: `goal-${idx}-${e.minute_label || e.minute}-${e.team}`,
          x: xOf(ptIdx),
          isHome: e.team === 'home',
        };
      });

    return { xOf, yOf, areaPath, htX, ticks, goalMarkers };
  }, [pts, n, events]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && w !== chartWidth) {
      setChartWidth(w);
    }
  };

  const handleTouch = (e: GestureResponderEvent) => {
    if (chartWidth <= 0 || n === 0) {
      return;
    }
    const locX = e.nativeEvent.locationX;
    const svgX = (locX / chartWidth) * MO.VIEW_W;
    const idx =
      n > 1
        ? Math.max(
            0,
            Math.min(n - 1, Math.round(((svgX - MO.X0) / MO.W) * (n - 1))),
          )
        : 0;
    setSelectedIdx(idx);
  };

  if (n === 0 || !computed) {
    return (
      <View style={styles.card}>
        <Text style={styles.emptyText}>
          Actions du match indisponibles : pas de graphique de pression pour cette rencontre.
        </Text>
      </View>
    );
  }

  const activePoint =
    selectedIdx !== null && selectedIdx >= 0 && selectedIdx < n
      ? pts[selectedIdx]
      : null;

  const readoutText = activePoint
    ? `${labelOf(activePoint)} · ${
        activePoint.value > 15
          ? `pression ${homeShort}`
          : activePoint.value < -15
            ? `pression ${awayShort}`
            : 'équilibré'
      }`
    : 'Touchez le graphique';

  const clipHomeId = `clip-home-${uid}`;
  const clipAwayId = `clip-away-${uid}`;
  const gradHomeId = `grad-home-${uid}`;
  const gradAwayId = `grad-away-${uid}`;

  const cursorX =
    selectedIdx !== null && activePoint ? computed.xOf(selectedIdx) : null;
  const cursorY =
    selectedIdx !== null && activePoint ? computed.yOf(activePoint.value) : null;

  return (
    <View style={styles.card}>
      <View style={styles.legendRow}>
        <Text style={[styles.legendTeam, { color: homeInk }]} numberOfLines={1}>
          ▲ {homeShort}
        </Text>
        <Text
          style={[
            styles.readout,
            TABULAR_NUMS,
            activePoint ? styles.readoutActive : null,
          ]}
          numberOfLines={1}
        >
          {readoutText}
        </Text>
        <Text
          style={[styles.legendTeam, styles.legendAway, { color: awayInk }]}
          numberOfLines={1}
        >
          ▼ {awayShort}
        </Text>
      </View>

      <View
        style={styles.svgWrap}
        onLayout={handleLayout}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={handleTouch}
        onResponderMove={handleTouch}
      >
        <Svg
          width={chartWidth > 0 ? chartWidth : '100%'}
          height={chartWidth > 0 ? Math.round((chartWidth * MO.VIEW_H) / MO.VIEW_W) : 172}
          viewBox={`0 0 ${MO.VIEW_W} ${MO.VIEW_H}`}
          preserveAspectRatio="xMidYMid meet"
        >
          <Defs>
            <ClipPath id={clipHomeId}>
              <Rect x={0} y={0} width={MO.VIEW_W} height={MO.MID} />
            </ClipPath>
            <ClipPath id={clipAwayId}>
              <Rect
                x={0}
                y={MO.MID}
                width={MO.VIEW_W}
                height={MO.BOTTOM - MO.MID}
              />
            </ClipPath>
            <LinearGradient id={gradHomeId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={homeColor.fond} stopOpacity={0.95} />
              <Stop offset="1" stopColor={homeColor.fond} stopOpacity={0.25} />
            </LinearGradient>
            <LinearGradient id={gradAwayId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={awayColor.fond} stopOpacity={0.25} />
              <Stop offset="1" stopColor={awayColor.fond} stopOpacity={0.95} />
            </LinearGradient>
          </Defs>

          {computed.htX !== null && (
            <>
              <Line
                x1={computed.htX}
                y1={2}
                x2={computed.htX}
                y2={MO.BOTTOM}
                stroke="#475569"
                strokeDasharray="2,2"
                strokeWidth={0.6}
              />
              <SvgText
                x={computed.htX}
                y={141}
                fontSize={8}
                fill="#94A3B8"
                textAnchor="middle"
              >
                MT
              </SvgText>
            </>
          )}

          <Path
            d={computed.areaPath}
            fill={`url(#${gradHomeId})`}
            clipPath={`url(#${clipHomeId})`}
            stroke={homeColor.bord ?? undefined}
            strokeWidth={homeColor.bord ? 0.8 : 0}
          />
          <Path
            d={computed.areaPath}
            fill={`url(#${gradAwayId})`}
            clipPath={`url(#${clipAwayId})`}
            stroke={awayColor.bord ?? undefined}
            strokeWidth={awayColor.bord ? 0.8 : 0}
          />

          <Line
            x1={0}
            y1={MO.MID}
            x2={MO.VIEW_W}
            y2={MO.MID}
            stroke="#475569"
            strokeWidth={0.6}
          />

          {!spoilerHidden &&
            computed.goalMarkers.map((g) => (
              <React.Fragment key={g.key}>
                <Line
                  x1={g.x}
                  y1={g.isHome ? 12 : MO.MID}
                  x2={g.x}
                  y2={g.isHome ? MO.MID : MO.BOTTOM - 10}
                  stroke={g.isHome ? homeColor.fond : awayColor.fond}
                  strokeOpacity={0.55}
                  strokeWidth={0.6}
                  strokeDasharray="1.5,1.5"
                />
                <SvgText
                  x={g.x}
                  y={g.isHome ? 9 : 129}
                  fontSize={9}
                  textAnchor="middle"
                >
                  ⚽
                </SvgText>
              </React.Fragment>
            ))}

          {computed.ticks.map((t) => (
            <SvgText
              key={`tick-${t.minute}`}
              x={t.x}
              y={141}
              fontSize={8}
              fill="#94A3B8"
              textAnchor="middle"
            >
              {`${t.minute}'`}
            </SvgText>
          ))}

          {cursorX !== null && cursorY !== null && (
            <>
              <Line
                x1={cursorX}
                y1={2}
                x2={cursorX}
                y2={MO.BOTTOM}
                stroke="#E2E8F0"
                strokeWidth={0.7}
              />
              <Circle
                cx={cursorX}
                cy={cursorY}
                r={2.5}
                fill="#F1F5F9"
                stroke="#0B0F17"
                strokeWidth={0.8}
              />
            </>
          )}
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surfaceInset,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.tile,
    padding: 12,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  legendTeam: {
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  legendAway: {
    textAlign: 'right',
  },
  readout: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.textMuted,
    textAlign: 'center',
    flexShrink: 1,
  },
  readoutActive: {
    color: COLORS.text,
    fontWeight: '600',
  },
  svgWrap: {
    width: '100%',
    height: 155,
  },
  emptyText: {
    fontSize: 12,
    color: COLORS.textMuted,
    lineHeight: 18,
    textAlign: 'center',
  },
});
