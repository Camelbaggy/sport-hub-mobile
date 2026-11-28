import React from 'react';
import { Text, View, type ViewStyle } from 'react-native';

import { COLORS, RADIUS, TABULAR_NUMS } from './theme';

export type BadgeVariant =
  | 'live'
  | 'upcoming'
  | 'finished'
  | 'spoiler'
  | 'accent'
  | 'success'
  | 'french'
  | 'neutral';

export interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
  color?: string;
  className?: string;
}

interface BadgePalette {
  bg: string;
  border: string;
  text: string;
  dot?: string;
}

const VARIANT_PALETTES: Record<BadgeVariant, BadgePalette> = {
  live: {
    bg: COLORS.liveSoft,
    border: COLORS.liveBorder,
    text: COLORS.liveText,
    dot: COLORS.live,
  },
  upcoming: {
    bg: COLORS.primarySoft,
    border: 'rgba(56, 189, 248, 0.35)',
    text: COLORS.primary,
  },
  finished: {
    bg: COLORS.surfaceElevated,
    border: COLORS.border,
    text: COLORS.textMuted,
  },
  spoiler: {
    bg: COLORS.warnSoft,
    border: 'rgba(245, 158, 11, 0.38)',
    text: COLORS.warnText,
  },
  accent: {
    bg: 'rgba(167, 139, 250, 0.16)',
    border: 'rgba(167, 139, 250, 0.38)',
    text: '#C4B5FD',
  },
  success: {
    bg: COLORS.winSoft,
    border: 'rgba(16, 185, 129, 0.38)',
    text: COLORS.winText,
  },
  french: {
    bg: COLORS.frenchSoft,
    border: 'rgba(96, 165, 250, 0.38)',
    text: COLORS.french,
  },
  neutral: {
    bg: COLORS.surfaceElevated,
    border: COLORS.border,
    text: COLORS.textSecondary,
  },
};

export function Badge({
  label,
  variant = 'neutral',
  color,
  className = '',
}: BadgeProps) {
  const palette = VARIANT_PALETTES[variant];

  const containerStyle: ViewStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    backgroundColor: color ? `${color}22` : palette.bg,
    borderColor: color ? `${color}60` : palette.border,
  };

  const textColor = color ?? palette.text;

  return (
    <View style={containerStyle} className={className}>
      {palette.dot ? (
        <View
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: palette.dot,
            marginRight: 5,
          }}
        />
      ) : null}
      <Text
        numberOfLines={1}
        style={[
          TABULAR_NUMS,
          {
            fontSize: 11,
            fontWeight: '700',
            letterSpacing: variant === 'live' ? 0.5 : 0.2,
            color: textColor,
          },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}
