import React, { useEffect, useMemo, useRef } from 'react';
import { PanResponder, View } from 'react-native';
import Svg, { G, Rect, Text as SvgText } from 'react-native-svg';

import type { BoardGrid, BoardSquare, PieceCode } from '../types';

export interface ChessBoardSvgProps {
  grid: BoardGrid;
  lastMove?: { from: BoardSquare; to: BoardSquare } | null;
  flipped?: boolean;
  size: number;
  onSwipePrev?: () => void;
  onSwipeNext?: () => void;
}

const LIGHT_SQUARE = '#D7CCB8';
const DARK_SQUARE = '#7890A6';
const LAST_MOVE_HIGHLIGHT = 'rgba(250, 204, 21, 0.45)';
const COORD_ON_LIGHT = '#52657A';
const COORD_ON_DARK = '#EBE3D5';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

const PIECE_GLYPHS: Record<PieceCode, string> = {
  K: '♔',
  Q: '♕',
  R: '♖',
  B: '♗',
  N: '♘',
  P: '♙',
  k: '♚',
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
};

const SWIPE_THRESHOLD = 32;

function isWhitePiece(piece: PieceCode): boolean {
  return piece === piece.toUpperCase();
}

export function ChessBoardSvg({
  grid,
  lastMove = null,
  flipped = false,
  size,
  onSwipePrev,
  onSwipeNext,
}: ChessBoardSvgProps) {
  const onSwipePrevRef = useRef(onSwipePrev);
  const onSwipeNextRef = useRef(onSwipeNext);

  useEffect(() => {
    onSwipePrevRef.current = onSwipePrev;
    onSwipeNextRef.current = onSwipeNext;
  }, [onSwipePrev, onSwipeNext]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gestureState) => {
          if (!onSwipePrevRef.current && !onSwipeNextRef.current) {
            return false;
          }
          const absDx = Math.abs(gestureState.dx);
          const absDy = Math.abs(gestureState.dy);
          return absDx > 12 && absDx > absDy * 1.4;
        },
        onPanResponderRelease: (_evt, gestureState) => {
          if (Math.abs(gestureState.dx) < SWIPE_THRESHOLD) {
            return;
          }
          if (Math.abs(gestureState.dx) <= Math.abs(gestureState.dy)) {
            return;
          }
          if (gestureState.dx < -SWIPE_THRESHOLD) {
            onSwipeNextRef.current?.();
          } else if (gestureState.dx > SWIPE_THRESHOLD) {
            onSwipePrevRef.current?.();
          }
        },
      }),
    [],
  );

  const sq = size / 8;
  const pieceFontSize = sq * 0.76;
  const coordFontSize = Math.max(8, Math.round(sq * 0.22));

  const squares: React.ReactNode[] = [];

  for (let displayRow = 0; displayRow < 8; displayRow += 1) {
    const gridRow = flipped ? 7 - displayRow : displayRow;
    const rankLabel = String(8 - gridRow);

    for (let displayCol = 0; displayCol < 8; displayCol += 1) {
      const gridCol = flipped ? 7 - displayCol : displayCol;
      const fileLabel = FILES[gridCol];

      const x = displayCol * sq;
      const y = displayRow * sq;
      const isLight = (gridRow + gridCol) % 2 === 0;
      const fill = isLight ? LIGHT_SQUARE : DARK_SQUARE;

      const isLastMoveSquare =
        lastMove !== null &&
        ((lastMove.from.row === gridRow && lastMove.from.col === gridCol) ||
          (lastMove.to.row === gridRow && lastMove.to.col === gridCol));

      const piece = grid[gridRow]?.[gridCol] ?? null;
      const coordColor = isLight ? COORD_ON_LIGHT : COORD_ON_DARK;

      squares.push(
        <G key={`${displayRow}-${displayCol}`}>
          <Rect x={x} y={y} width={sq} height={sq} fill={fill} />
          {isLastMoveSquare && (
            <Rect
              x={x}
              y={y}
              width={sq}
              height={sq}
              fill={LAST_MOVE_HIGHLIGHT}
            />
          )}

          {displayCol === 0 && (
            <SvgText
              x={x + sq * 0.08}
              y={y + coordFontSize * 1.05}
              fontSize={coordFontSize}
              fontWeight="700"
              fill={coordColor}
            >
              {rankLabel}
            </SvgText>
          )}

          {displayRow === 7 && (
            <SvgText
              x={x + sq - sq * 0.08}
              y={y + sq - sq * 0.08}
              fontSize={coordFontSize}
              fontWeight="700"
              textAnchor="end"
              fill={coordColor}
            >
              {fileLabel}
            </SvgText>
          )}

          {piece !== null && (
            <SvgText
              x={x + sq / 2}
              y={y + sq * 0.74}
              fontSize={pieceFontSize}
              textAnchor="middle"
              fill={isWhitePiece(piece) ? '#FFFFFF' : '#0F172A'}
              stroke={isWhitePiece(piece) ? '#0F172A' : '#E2E8F0'}
              strokeWidth={isWhitePiece(piece) ? 1.2 : 0.6}
            >
              {PIECE_GLYPHS[piece]}
            </SvgText>
          )}
        </G>,
      );
    }
  }

  return (
    <View
      {...panResponder.panHandlers}
      style={{
        width: size,
        height: size,
        overflow: 'hidden',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#263248',
      }}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {squares}
      </Svg>
    </View>
  );
}
