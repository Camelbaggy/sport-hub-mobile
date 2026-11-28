import React, { useMemo, useState } from 'react';
import {
  GestureResponderEvent,
  LayoutChangeEvent,
  Pressable,
  View,
} from 'react-native';
import Svg, { Circle, Line, Polygon, Polyline, Rect } from 'react-native-svg';

import type { ChessTurningPoint } from '../types';

export interface WinProbChartProps {
  curve: (number | null)[];
  turningPoints?: ChessTurningPoint[];
  currentPly?: number;
  onSelectPly?: (ply: number) => void;
  height?: number;
}

const VIEW_WIDTH = 320;
const VIEW_HEIGHT = 110;

function getTurningPointColor(type: ChessTurningPoint['type']): string {
  switch (type) {
    case 'gaffe':
      return '#EF4444';
    case 'erreur':
      return '#F59E0B';
    case 'imprecision':
      return '#38BDF8';
    case 'bascule':
    default:
      return '#A855F7';
  }
}

export function WinProbChart({
  curve,
  turningPoints = [],
  currentPly,
  onSelectPly,
  height = 110,
}: WinProbChartProps) {
  const [measuredWidth, setMeasuredWidth] = useState<number>(0);

  const normalized = useMemo(() => {
    let lastValid = 50;
    return curve.map((val) => {
      if (typeof val === 'number' && Number.isFinite(val)) {
        lastValid = Math.max(0, Math.min(100, val));
      }
      return lastValid;
    });
  }, [curve]);

  const count = normalized.length;

  const { polylinePoints, polygonPoints, getX, getY } = useMemo(() => {
    const xForIndex = (index: number): number => {
      if (count <= 1) return VIEW_WIDTH / 2;
      return (index / (count - 1)) * VIEW_WIDTH;
    };

    const yForValue = (wp: number): number => {
      const clamped = Math.max(0, Math.min(100, wp));
      return VIEW_HEIGHT - (clamped / 100) * VIEW_HEIGHT;
    };

    if (count === 0) {
      return {
        polylinePoints: '',
        polygonPoints: '',
        getX: xForIndex,
        getY: yForValue,
      };
    }

    if (count === 1) {
      const y = yForValue(normalized[0]);
      const polyLine = `0,${y.toFixed(1)} ${VIEW_WIDTH},${y.toFixed(1)}`;
      const polyFill = `0,${VIEW_HEIGHT} 0,${y.toFixed(1)} ${VIEW_WIDTH},${y.toFixed(1)} ${VIEW_WIDTH},${VIEW_HEIGHT}`;
      return {
        polylinePoints: polyLine,
        polygonPoints: polyFill,
        getX: xForIndex,
        getY: yForValue,
      };
    }

    const coords = normalized.map((wp, idx) => {
      const x = xForIndex(idx).toFixed(1);
      const y = yForValue(wp).toFixed(1);
      return `${x},${y}`;
    });

    const lineStr = coords.join(' ');
    const areaStr = `0,${VIEW_HEIGHT} ${lineStr} ${VIEW_WIDTH},${VIEW_HEIGHT}`;

    return {
      polylinePoints: lineStr,
      polygonPoints: areaStr,
      getX: xForIndex,
      getY: yForValue,
    };
  }, [count, normalized]);

  const handleLayout = (event: LayoutChangeEvent) => {
    setMeasuredWidth(event.nativeEvent.layout.width);
  };

  const handlePress = (event: GestureResponderEvent) => {
    if (!onSelectPly || count === 0 || measuredWidth <= 0) {
      return;
    }
    const locationX = event.nativeEvent.locationX;
    const ratio = Math.max(0, Math.min(1, locationX / measuredWidth));
    const targetPly =
      count === 1 ? 0 : Math.round(ratio * (count - 1));
    onSelectPly(targetPly);
  };

  const clampedCursorPly =
    currentPly !== undefined && count > 0
      ? Math.max(0, Math.min(count - 1, currentPly))
      : null;

  return (
    <Pressable
      onLayout={handleLayout}
      onPress={handlePress}
      disabled={!onSelectPly || count === 0}
      accessibilityRole={onSelectPly ? 'adjustable' : undefined}
      accessibilityLabel="Courbe de probabilité de victoire"
    >
      <View
        style={{
          height,
          width: '100%',
          overflow: 'hidden',
          borderRadius: 12,
          borderWidth: 1,
          borderColor: '#263248',
          backgroundColor: '#151C28',
        }}
      >
        <Svg
          width="100%"
          height={height}
          viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
          preserveAspectRatio="none"
        >
          {/* Background */}
          <Rect
            x={0}
            y={0}
            width={VIEW_WIDTH}
            height={VIEW_HEIGHT}
            fill="#151C28"
          />

          {/* White advantage area */}
          {polygonPoints ? (
            <Polygon
              points={polygonPoints}
              fill="#E2E8F0"
              fillOpacity={0.85}
            />
          ) : null}

          {/* 50% dashed midline */}
          <Line
            x1={0}
            y1={VIEW_HEIGHT / 2}
            x2={VIEW_WIDTH}
            y2={VIEW_HEIGHT / 2}
            stroke="#64748B"
            strokeWidth={1}
            strokeDasharray="4,4"
          />

          {/* Win probability curve */}
          {polylinePoints ? (
            <Polyline
              points={polylinePoints}
              fill="none"
              stroke="#38BDF8"
              strokeWidth={1.8}
            />
          ) : null}

          {/* Turning point markers */}
          {count > 0 &&
            turningPoints.map((tp, idx) => {
              const plyIdx = Math.max(0, Math.min(count - 1, tp.demi_coup));
              const cx = getX(plyIdx);
              const wp =
                typeof normalized[plyIdx] === 'number'
                  ? normalized[plyIdx]
                  : tp.apres_wp;
              const cy = getY(wp);
              return (
                <Circle
                  key={`${tp.demi_coup}-${tp.san}-${idx}`}
                  cx={cx}
                  cy={cy}
                  r={3.2}
                  fill={getTurningPointColor(tp.type)}
                  stroke="#0B0F17"
                  strokeWidth={0.8}
                />
              );
            })}

          {/* Current ply cursor */}
          {clampedCursorPly !== null && (
            <Line
              x1={getX(clampedCursorPly)}
              y1={0}
              x2={getX(clampedCursorPly)}
              y2={VIEW_HEIGHT}
              stroke="#38BDF8"
              strokeWidth={2}
            />
          )}
        </Svg>
      </View>
    </Pressable>
  );
}
