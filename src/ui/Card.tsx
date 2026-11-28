import React from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { COLORS, RADIUS } from './theme';

export interface CardProps {
  children: React.ReactNode;
  className?: string;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  /** Optional 3.5px dashboard-style left accent stripe (competition, category, French, live). */
  accentColor?: string;
  /** Compact density matching web dashboard tiles (12px padding vs 14px). */
  compact?: boolean;
  /** Remove internal padding for grouped lists/tables with hairline dividers. */
  noPadding?: boolean;
  /** Subtle French highlight tint (coupes-europe .fr-card / Echecs .fra-card). */
  highlightFrench?: boolean;
}

export function Card({
  children,
  className = '',
  style,
  onPress,
  accentColor,
  compact = false,
  noPadding = false,
  highlightFrench = false,
}: CardProps) {
  const baseStyle: ViewStyle = {
    backgroundColor: highlightFrench ? '#162033' : COLORS.surface,
    borderWidth: 1,
    borderColor: highlightFrench ? COLORS.borderFrench : COLORS.border,
    borderRadius: compact ? RADIUS.tile : RADIUS.card,
    padding: noPadding ? 0 : compact ? 12 : 14,
    ...(accentColor
      ? {
          borderLeftWidth: 4,
          borderLeftColor: accentColor,
        }
      : {}),
  };

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          baseStyle,
          pressed ? { backgroundColor: COLORS.surfaceHover } : undefined,
          style,
        ]}
        className={className}
      >
        {children}
      </Pressable>
    );
  }

  return (
    <View style={[baseStyle, style]} className={className}>
      {children}
    </View>
  );
}
