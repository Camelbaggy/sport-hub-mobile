import React from 'react';
import { Text, View } from 'react-native';

import { computeWinPercent, formatEval } from '../pgn';

export interface EvalBarProps {
  evalCp?: number | null;
  mate?: number | null;
  flipped?: boolean;
  height: number;
  width?: number;
}

const DARK_BG = '#1E293B';
const WHITE_BG = '#F1F5F9';

export function EvalBar({
  evalCp = null,
  mate = null,
  flipped = false,
  height,
  width = 24,
}: EvalBarProps) {
  const rawWp = computeWinPercent(evalCp, mate);
  const safeWp =
    rawWp !== null && Number.isFinite(rawWp) ? rawWp : 50;
  const clampedWp = Math.max(4, Math.min(96, safeWp));

  const whiteHeight = (clampedWp / 100) * height;
  const darkHeight = height - whiteHeight;

  const evalLabel = formatEval(evalCp, mate);

  const whiteAhead = clampedWp >= 50;
  // Place label at bottom when white is ahead & not flipped, OR black is ahead & flipped.
  const labelAtBottom = (!flipped && whiteAhead) || (flipped && !whiteAhead);

  // Choose text color based on which section sits at the label's end.
  const labelOnWhite =
    (labelAtBottom && !flipped) || (!labelAtBottom && flipped);
  const labelColor = labelOnWhite ? '#0F172A' : '#F8FAFC';

  return (
    <View
      style={{
        width,
        height,
        backgroundColor: DARK_BG,
        borderColor: '#334155',
      }}
      className="relative overflow-hidden rounded-md border"
      accessibilityLabel={`Évaluation ${evalLabel}`}
    >
      {flipped ? (
        <>
          <View style={{ height: whiteHeight, backgroundColor: WHITE_BG }} />
          <View style={{ height: darkHeight, backgroundColor: DARK_BG }} />
        </>
      ) : (
        <>
          <View style={{ height: darkHeight, backgroundColor: DARK_BG }} />
          <View style={{ height: whiteHeight, backgroundColor: WHITE_BG }} />
        </>
      )}

      {evalLabel ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            ...(labelAtBottom ? { bottom: 3 } : { top: 3 }),
            alignItems: 'center',
          }}
        >
          <Text
            style={{ color: labelColor, fontSize: 8, lineHeight: 10 }}
            className="font-bold"
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {evalLabel}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
